import { z } from "zod";
import { difficultyLevels, questionTypeIds, trainingTypes } from "./exam";

export const generationRequestSchema = z
  .object({
    module: z.literal("reading").default("reading"),
    training: z.enum(trainingTypes).default("academic"),
    difficulty: z.enum(difficultyLevels).default("medium"),
    durationMinutes: z.number().int().min(10).max(60).default(40),
    questionTypes: z
      .array(z.enum(questionTypeIds))
      .min(1)
      .max(questionTypeIds.length)
      .default(["mcq"]),
    passageCount: z.number().int().min(1).max(2).default(1),
    questionCount: z.number().int().min(4).max(20).default(8),
  })
  .strict()
  .superRefine((request, context) => {
    if (new Set(request.questionTypes).size !== request.questionTypes.length) {
      context.addIssue({
        code: "custom",
        path: ["questionTypes"],
        message: "Question types must be unique",
      });
    }
    if (request.questionCount < request.questionTypes.length) {
      context.addIssue({
        code: "custom",
        path: ["questionCount"],
        message:
          "Question count must be at least the number of selected question types",
      });
    }
  });

export type GenerationRequest = z.infer<typeof generationRequestSchema>;
