import { describe, expect, it } from "vitest";
import { checkConsistency } from "../src/lib/schemas/consistency";
import { generationRequestSchema } from "../src/lib/schemas/generation";
import { readingExamSchema } from "../src/lib/schemas/exam";
import { makeConfig, makeExam } from "./fixtures";

describe("exam schemas", () => {
  it("accepts a valid versioned Reading exam", () => {
    const exam = makeExam();
    expect(readingExamSchema.safeParse(exam).success).toBe(true);
    expect(checkConsistency(exam).ok).toBe(true);
  });

  it("rejects an answer key outside the question options", () => {
    const exam = makeExam();
    exam.questions[0]!.answerKey = "missing";
    expect(readingExamSchema.safeParse(exam).success).toBe(false);
  });

  it("requires the stable options for true/false/not-given questions", () => {
    const exam = makeExam();
    const question = exam.questions.find(
      (candidate) => candidate.type === "tfng",
    )!;
    question.options = question.options.slice(0, 2);
    expect(readingExamSchema.safeParse(exam).success).toBe(false);
  });

  it("detects broken passage and group references", () => {
    const exam = makeExam();
    exam.questionGroups[0]!.passageId = "unknown";
    expect(checkConsistency(exam).ok).toBe(false);
  });

  it("rejects an unused passage", () => {
    const exam = makeExam();
    exam.passages.push({
      id: "passage-2",
      title: "Unused passage",
      content: "This passage is not referenced.",
      order: 1,
    });
    expect(checkConsistency(exam).ok).toBe(false);
  });

  it("applies generation defaults and rejects duplicate question types", () => {
    const parsed = generationRequestSchema.safeParse({
      questionTypes: ["mcq"],
    });
    expect(parsed.success).toBe(true);
    if (parsed.success) {
      expect(parsed.data.durationMinutes).toBe(40);
      expect(parsed.data.questionCount).toBe(8);
    }
    expect(
      generationRequestSchema.safeParse({ questionTypes: ["mcq", "mcq"] })
        .success,
    ).toBe(false);
    expect(
      generationRequestSchema.safeParse({
        questionTypes: [
          "mcq",
          "tfng",
          "yes_no_not_given",
          "matching_headings",
          "matching_information",
        ],
        questionCount: 4,
      }).success,
    ).toBe(false);
    expect(generationRequestSchema.safeParse(makeConfig()).success).toBe(true);
  });
});
