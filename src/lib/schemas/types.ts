import type { z } from "zod";
import type {
  readingExamSchema,
  readingPassageSchema,
  readingQuestionGroupSchema,
  readingQuestionSchema,
} from "./exam";

export type ReadingExam = z.infer<typeof readingExamSchema>;
export type ReadingPassage = z.infer<typeof readingPassageSchema>;
export type ReadingQuestionGroup = z.infer<typeof readingQuestionGroupSchema>;
export type ReadingQuestion = z.infer<typeof readingQuestionSchema>;
