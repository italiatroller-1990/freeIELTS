import { questionTypeIds, type QuestionType } from "../src/lib/schemas/exam";
import type { GenerationRequest } from "../src/lib/schemas/generation";
import type { ReadingExam, ReadingQuestion } from "../src/lib/schemas/types";

export function makeQuestion(type: QuestionType, id: string): ReadingQuestion {
  const options: ReadingQuestion["options"] =
    type === "tfng"
      ? [
          { id: "true", label: "True" },
          { id: "false", label: "False" },
          { id: "not_given", label: "Not Given" },
        ]
      : type === "yes_no_not_given"
        ? [
            { id: "yes", label: "Yes" },
            { id: "no", label: "No" },
            { id: "not_given", label: "Not Given" },
          ]
        : [
            { id: "a", label: "First option" },
            { id: "b", label: "Second option" },
            { id: "c", label: "Third option" },
          ];
  const answerKey =
    type === "tfng" ? "true" : type === "yes_no_not_given" ? "yes" : "a";
  return {
    id,
    groupId: "group-1",
    type,
    prompt: `Original prompt for ${id}`,
    options,
    answerKey,
    explanation: `The passage supports the answer for ${id}.`,
  };
}

export function makeExam(): ReadingExam {
  const questions = questionTypeIds.map((type, index) =>
    makeQuestion(type, `question-${index + 1}`),
  );
  return {
    schemaVersion: 1,
    id: "exam-fixture",
    version: "1.0",
    module: "reading",
    training: "academic",
    difficulty: "medium",
    durationMinutes: 40,
    title: "Original community garden reading",
    passages: [
      {
        id: "passage-1",
        title: "A community garden",
        content:
          "The community garden began with a small group of neighbours. They converted an empty lot into a shared growing space. The project now provides vegetables and a place to meet.",
        order: 0,
      },
    ],
    questionGroups: [
      {
        id: "group-1",
        passageId: "passage-1",
        instruction: "Choose the answer that best matches the passage.",
        questionIds: questions.map((question) => question.id),
      },
    ],
    questions,
  };
}

export function makeConfig(): GenerationRequest {
  return {
    module: "reading",
    training: "academic",
    difficulty: "medium",
    durationMinutes: 40,
    questionTypes: [...questionTypeIds],
    passageCount: 1,
    questionCount: 8,
  };
}
