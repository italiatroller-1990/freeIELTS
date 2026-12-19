import { afterEach, describe, expect, it, vi } from "vitest";
import { POST } from "../src/routes/api/generate/+server";
import { makeConfig, makeExam } from "./fixtures";

function jsonResponse(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "Content-Type": "application/json" },
  });
}

function makeEnv(rateLimitSucceeds = true) {
  return {
    RATE_LIMITER: {
      limit: vi.fn(async () => ({ success: rateLimitSucceeds })),
    },
    TURNSTILE_SECRET_KEY: "turnstile-secret",
    TOKENROUTER_API_KEY: "tokenrouter-secret",
    TOKENROUTER_MODEL: "test-model",
  };
}

function makeEvent(
  body: string,
  env: unknown = makeEnv(),
  contentType = "application/json",
): Parameters<typeof POST>[0] {
  return {
    request: new Request("https://example.test/api/generate", {
      method: "POST",
      headers: { "Content-Type": contentType },
      body,
    }),
    platform: { env },
    getClientAddress: () => "127.0.0.1",
  } as unknown as Parameters<typeof POST>[0];
}

function validBody(token = "token"): string {
  return JSON.stringify({ config: makeConfig(), turnstileToken: token });
}

function errorCode(payload: unknown): string {
  return (payload as { error: { code: string } }).error.code;
}

function cachedValue(payload: unknown): boolean {
  return (payload as { cached: boolean }).cached;
}

afterEach(() => {
  vi.unstubAllGlobals();
});

describe("POST /api/generate", () => {
  it("requires JSON and valid JSON input", async () => {
    const wrongType = await POST(makeEvent("{}", makeEnv(), "text/plain"));
    expect(wrongType.status).toBe(415);
    const malformed = await POST(makeEvent("{"));
    expect(malformed.status).toBe(400);
    expect(errorCode(await malformed.json())).toBe("invalid_json");
  });

  it("fails closed when Cloudflare bindings are missing", async () => {
    const response = await POST(makeEvent(validBody(), {}));
    expect(response.status).toBe(503);
    expect(errorCode(await response.json())).toBe("server_not_configured");
  });

  it("applies the rate-limit binding before verification", async () => {
    const fetchMock = vi.fn();
    vi.stubGlobal("fetch", fetchMock);
    const response = await POST(makeEvent(validBody(), makeEnv(false)));
    expect(response.status).toBe(429);
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("rejects a failed Turnstile verification", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(async () => jsonResponse({ success: false })),
    );
    const response = await POST(makeEvent(validBody()));
    expect(response.status).toBe(403);
    expect(errorCode(await response.json())).toBe("turnstile_failed");
  });

  it("returns a validated exam and reuses the configuration cache", async () => {
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce(jsonResponse({ success: true }))
      .mockResolvedValueOnce(
        jsonResponse({
          choices: [{ message: { content: JSON.stringify(makeExam()) } }],
        }),
      )
      .mockResolvedValueOnce(jsonResponse({ success: true }));
    vi.stubGlobal("fetch", fetchMock);
    const env = makeEnv();

    const first = await POST(makeEvent(validBody("first-token"), env));
    expect(first.status).toBe(200);
    expect(cachedValue(await first.json())).toBe(false);

    const second = await POST(makeEvent(validBody("second-token"), env));
    expect(second.status).toBe(200);
    expect(cachedValue(await second.json())).toBe(true);
    expect(
      fetchMock.mock.calls.filter((call) =>
        String(call[0]).includes("chat/completions"),
      ),
    ).toHaveLength(1);
  });
});
