import { describe, expect, it, vi } from "vitest";
import type { AIProvider } from "../src/lib/ai/types";
import { generateReadingExam } from "../src/lib/server/generation";
import { checkConsistency } from "../src/lib/schemas/consistency";
import { makeConfig, makeExam } from "./fixtures";

function providerWith(generate: AIProvider["generate"]): AIProvider {
  return { generate, assess: vi.fn() };
}

describe("generation pipeline", () => {
  it("rejects invalid configuration without calling the provider", async () => {
    const generate = vi.fn();
    const result = await generateReadingExam(
      { module: "listening" },
      providerWith(generate),
    );
    expect(result.success).toBe(false);
    if (!result.success) {
      expect(result.error.code).toBe("invalid_config");
      expect(result.error.attempts).toBe(0);
    }
    expect(generate).not.toHaveBeenCalled();
  });

  it("retries malformed output and returns only a validated exam", async () => {
    const generate = vi
      .fn()
      .mockResolvedValueOnce("not json")
      .mockResolvedValueOnce(JSON.stringify(makeExam()));
    const result = await generateReadingExam(
      makeConfig(),
      providerWith(generate),
    );
    expect(result.success).toBe(true);
    if (result.success) {
      expect(result.attempts).toBe(2);
      expect(result.exam.id).not.toBe("exam-fixture");
      expect(checkConsistency(result.exam).ok).toBe(true);
    }
    expect(generate).toHaveBeenCalledTimes(2);
  });

  it("rejects inconsistent answer keys and retries", async () => {
    const invalid = makeExam();
    invalid.questions[0]!.answerKey = "not-an-option";
    const generate = vi
      .fn()
      .mockResolvedValueOnce(JSON.stringify(invalid))
      .mockResolvedValueOnce(JSON.stringify(makeExam()));
    const result = await generateReadingExam(
      makeConfig(),
      providerWith(generate),
    );
    expect(result.success).toBe(true);
    expect(generate).toHaveBeenCalledTimes(2);
  });

  it("returns a structured error without exposing raw model output", async () => {
    const generate = vi.fn(async () => "secret raw model output");
    const result = await generateReadingExam(
      makeConfig(),
      providerWith(generate),
    );
    expect(result.success).toBe(false);
    if (!result.success) {
      expect(result.error.attempts).toBe(3);
      expect(result.error.code).toBe("invalid_response");
    }
    expect(JSON.stringify(result)).not.toContain("secret raw model output");
    expect(generate).toHaveBeenCalledTimes(3);
  });

  it("maps provider failures to a structured error", async () => {
    const generate = vi.fn(async () => {
      throw new Error("provider unavailable");
    });
    const result = await generateReadingExam(
      makeConfig(),
      providerWith(generate),
    );
    expect(result.success).toBe(false);
    if (!result.success) {
      expect(result.error.code).toBe("provider_error");
    }
  });
});
