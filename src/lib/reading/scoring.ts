import type { ReadingExam } from "../schemas/types";

export type ReadingAnswers = Record<string, string>;

export interface QuestionReview {
  questionId: string;
  givenAnswer: string | null;
  correctAnswer: string;
  isCorrect: boolean;
  explanation: string;
}

export interface ReadingScore {
  correct: number;
  total: number;
  percentage: number;
  estimatedBand: number;
  bandLabel: string;
  reviews: QuestionReview[];
}

const unofficialBandThresholds: ReadonlyArray<readonly [number, number]> = [
  [90, 9],
  [80, 8.5],
  [70, 8],
  [60, 7],
  [50, 6],
  [40, 5],
  [30, 4],
  [20, 3],
  [10, 2],
  [0, 1],
];

export function estimatedBandFromPercentage(percentage: number): number {
  const normalized = Math.max(0, Math.min(100, percentage));
  const threshold = unofficialBandThresholds.find(
    ([minimum]) => normalized >= minimum,
  );
  return threshold?.[1] ?? 1;
}

export function scoreReadingExam(
  exam: ReadingExam,
  answers: ReadingAnswers,
): ReadingScore {
  const reviews = exam.questions.map((question) => {
    const givenAnswer = answers[question.id] ?? null;
    return {
      questionId: question.id,
      givenAnswer,
      correctAnswer: question.answerKey,
      isCorrect: givenAnswer === question.answerKey,
      explanation: question.explanation,
    };
  });
  const correct = reviews.filter((review) => review.isCorrect).length;
  const total = reviews.length;
  const percentage = total === 0 ? 0 : Math.round((correct / total) * 100);
  return {
    correct,
    total,
    percentage,
    estimatedBand: estimatedBandFromPercentage(percentage),
    bandLabel: "Unofficial estimate",
    reviews,
  };
}
