import { z } from "zod";

export const questionTypeIds = [
  "mcq",
  "tfng",
  "yes_no_not_given",
  "matching_headings",
  "matching_information",
  "matching_sentence_endings",
  "sentence_completion",
  "summary_completion",
] as const;

export const trainingTypes = ["academic", "general_training"] as const;
export const difficultyLevels = ["easy", "medium", "hard"] as const;

export const optionSchema = z
  .object({
    id: z.string().trim().min(1).max(100),
    label: z.string().trim().min(1).max(1000),
  })
  .strict();

const expectedOptions: Record<string, readonly string[]> = {
  tfng: ["true", "false", "not_given"],
  yes_no_not_given: ["yes", "no", "not_given"],
};

export const readingQuestionSchema = z
  .object({
    id: z.string().trim().min(1).max(100),
    groupId: z.string().trim().min(1).max(100),
    type: z.enum(questionTypeIds),
    prompt: z.string().trim().min(1).max(2000),
    options: z.array(optionSchema).min(2).max(10),
    answerKey: z.string().trim().min(1).max(100),
    explanation: z.string().trim().min(1).max(2000),
  })
  .strict()
  .superRefine((question, context) => {
    const optionIds = question.options.map((option) => option.id);
    if (new Set(optionIds).size !== optionIds.length) {
      context.addIssue({
        code: "custom",
        path: ["options"],
        message: "Option IDs must be unique",
      });
    }
    if (!optionIds.includes(question.answerKey)) {
      context.addIssue({
        code: "custom",
        path: ["answerKey"],
        message: "Answer key must match an option ID",
      });
    }
    const required = expectedOptions[question.type];
    if (required) {
      const actual = [...optionIds].sort();
      const expected = [...required].sort();
      if (
        actual.length !== expected.length ||
        actual.some((id, index) => id !== expected[index])
      ) {
        context.addIssue({
          code: "custom",
          path: ["options"],
          message: `${question.type} requires options: ${required.join(", ")}`,
        });
      }
    }
  });

export const readingPassageSchema = z
  .object({
    id: z.string().trim().min(1).max(100),
    title: z.string().trim().min(1).max(200),
    content: z.string().trim().min(1).max(20000),
    order: z.number().int().nonnegative().max(10),
  })
  .strict();

export const readingQuestionGroupSchema = z
  .object({
    id: z.string().trim().min(1).max(100),
    passageId: z.string().trim().min(1).max(100),
    instruction: z.string().trim().min(1).max(1000),
    questionIds: z.array(z.string().trim().min(1).max(100)).min(1).max(40),
  })
  .strict();

export const readingExamSchema = z
  .object({
    schemaVersion: z.literal(1),
    id: z.string().trim().min(1).max(100),
    version: z.string().trim().min(1).max(50),
    module: z.literal("reading"),
    training: z.enum(trainingTypes),
    difficulty: z.enum(difficultyLevels),
    durationMinutes: z.number().int().min(5).max(180),
    title: z.string().trim().min(1).max(200),
    passages: z.array(readingPassageSchema).min(1).max(3),
    questionGroups: z.array(readingQuestionGroupSchema).min(1).max(10),
    questions: z.array(readingQuestionSchema).min(1).max(40),
  })
  .strict();

export type QuestionType = (typeof questionTypeIds)[number];
export type TrainingType = (typeof trainingTypes)[number];
export type Difficulty = (typeof difficultyLevels)[number];
