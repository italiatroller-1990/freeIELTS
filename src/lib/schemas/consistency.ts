import type { ReadingExam, ReadingQuestion } from "./types";

export interface ConsistencyResult {
  ok: boolean;
  errors: string[];
}

function hasExactOptions(
  question: ReadingQuestion,
  expected: readonly string[],
): boolean {
  const actual = question.options.map((option) => option.id).sort();
  const sortedExpected = [...expected].sort();
  return (
    actual.length === sortedExpected.length &&
    actual.every((id, index) => id === sortedExpected[index])
  );
}

export function checkConsistency(exam: ReadingExam): ConsistencyResult {
  const errors: string[] = [];
  const passageIds = new Set(exam.passages.map((passage) => passage.id));
  const groupIds = new Set(exam.questionGroups.map((group) => group.id));
  const questionIds = new Set(exam.questions.map((question) => question.id));

  if (passageIds.size !== exam.passages.length) {
    errors.push("Passage IDs must be unique");
  }
  for (const passage of exam.passages) {
    if (!exam.questionGroups.some((group) => group.passageId === passage.id)) {
      errors.push(`Passage ${passage.id} is not used by a question group`);
    }
  }
  if (groupIds.size !== exam.questionGroups.length) {
    errors.push("Question group IDs must be unique");
  }
  if (questionIds.size !== exam.questions.length) {
    errors.push("Question IDs must be unique");
  }

  const groupedIds: string[] = [];
  for (const group of exam.questionGroups) {
    if (!passageIds.has(group.passageId)) {
      errors.push(`Group ${group.id} references an unknown passage`);
    }
    if (new Set(group.questionIds).size !== group.questionIds.length) {
      errors.push(`Group ${group.id} contains duplicate question IDs`);
    }
    for (const questionId of group.questionIds) {
      groupedIds.push(questionId);
      const question = exam.questions.find(
        (candidate) => candidate.id === questionId,
      );
      if (!question) {
        errors.push(`Group ${group.id} references an unknown question`);
      } else if (question.groupId !== group.id) {
        errors.push(`Question ${question.id} has a mismatched group ID`);
      }
    }
  }

  if (
    groupedIds.length !== exam.questions.length ||
    new Set(groupedIds).size !== questionIds.size
  ) {
    errors.push("Every question must belong to exactly one question group");
  }
  for (const questionId of questionIds) {
    if (!groupedIds.includes(questionId)) {
      errors.push(`Question ${questionId} is missing from a question group`);
    }
  }

  for (const question of exam.questions) {
    if (!groupIds.has(question.groupId)) {
      errors.push(`Question ${question.id} references an unknown group`);
    }
    if (!question.options.some((option) => option.id === question.answerKey)) {
      errors.push(
        `Question ${question.id} has an answer key outside its options`,
      );
    }
    if (
      question.type === "tfng" &&
      !hasExactOptions(question, ["true", "false", "not_given"])
    ) {
      errors.push(
        `Question ${question.id} has invalid true/false/not-given options`,
      );
    }
    if (
      question.type === "yes_no_not_given" &&
      !hasExactOptions(question, ["yes", "no", "not_given"])
    ) {
      errors.push(
        `Question ${question.id} has invalid yes/no/not-given options`,
      );
    }
  }

  return { ok: errors.length === 0, errors };
}
