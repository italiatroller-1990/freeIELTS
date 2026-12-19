import { describe, expect, it, vi } from "vitest";
import {
  getCachedExam,
  hashExamConfig,
  setCachedExam,
} from "../src/lib/server/cache";
import { verifyTurnstileToken } from "../src/lib/server/turnstile";
import { makeConfig, makeExam } from "./fixtures";

describe("server security helpers", () => {
  it("verifies Turnstile tokens with Siteverify", async () => {
    const fetchMock = vi.fn(
      async () =>
        new Response(JSON.stringify({ success: true }), {
          status: 200,
          headers: { "Content-Type": "application/json" },
        }),
    );
    await expect(
      verifyTurnstileToken(
        "token",
        "secret",
        undefined,
        fetchMock as typeof fetch,
      ),
    ).resolves.toBe(true);
    expect(fetchMock).toHaveBeenCalledWith(
      "https://challenges.cloudflare.com/turnstile/v0/siteverify",
      expect.objectContaining({ method: "POST" }),
    );
  });

  it("rejects failed Turnstile verification", async () => {
    const fetchMock = vi.fn(
      async () =>
        new Response(JSON.stringify({ success: false }), { status: 200 }),
    );
    await expect(
      verifyTurnstileToken(
        "token",
        "secret",
        undefined,
        fetchMock as typeof fetch,
      ),
    ).resolves.toBe(false);
  });

  it("hashes equivalent configurations consistently and caches validated exams", async () => {
    const config = makeConfig();
    const reordered = {
      ...config,
      questionTypes: [...config.questionTypes].reverse(),
    };
    const firstHash = await hashExamConfig(config);
    expect(await hashExamConfig(reordered)).toBe(firstHash);
    setCachedExam(firstHash, makeExam());
    expect(getCachedExam(firstHash)?.id).toBe("exam-fixture");
  });
});
