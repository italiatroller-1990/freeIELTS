import { describe, expect, it } from "vitest";
import {
  estimatedBandFromPercentage,
  scoreReadingExam,
} from "../src/lib/reading/scoring";
import {
  formatDuration,
  isExpired,
  remainingSeconds,
} from "../src/lib/reading/timer";
import { makeExam } from "./fixtures";

describe("objective scoring", () => {
  it("scores answers locally and includes review explanations", () => {
    const exam = makeExam();
    const answers = Object.fromEntries(
      exam.questions.map((question) => [question.id, question.answerKey]),
    );
    answers[exam.questions[1]!.id] = "wrong";
    const score = scoreReadingExam(exam, answers);
    expect(score.correct).toBe(7);
    expect(score.total).toBe(8);
    expect(score.percentage).toBe(88);
    expect(score.bandLabel).toBe("Unofficial estimate");
    expect(score.reviews[1]?.isCorrect).toBe(false);
    expect(score.reviews[1]?.explanation).toContain("passage supports");
  });

  it("keeps band estimates deterministic and bounded", () => {
    expect(estimatedBandFromPercentage(100)).toBe(9);
    expect(estimatedBandFromPercentage(0)).toBe(1);
    expect(estimatedBandFromPercentage(88)).toBe(8.5);
  });
});

describe("timer", () => {
  it("formats durations and calculates a persistent deadline", () => {
    expect(formatDuration(65)).toBe("01:05");
    expect(formatDuration(3661)).toBe("1:01:01");
    expect(remainingSeconds(10_000, 4_000)).toBe(6);
    expect(remainingSeconds(10_000, 12_000)).toBe(0);
    expect(isExpired(10_000, 10_000)).toBe(true);
  });
});
