import type { AIProvider } from "../ai/types";
import { checkConsistency } from "../schemas/consistency";
import { generationRequestSchema } from "../schemas/generation";
import type { GenerationRequest } from "../schemas/generation";
import { readingExamSchema } from "../schemas/exam";
import type { ReadingExam } from "../schemas/types";

const maximumAttempts = 3;

export type GenerationErrorCode =
  | "invalid_config"
  | "provider_error"
  | "invalid_response"
  | "consistency_error"
  | "generation_failed";

export interface GenerationError {
  code: GenerationErrorCode;
  message: string;
  attempts: number;
}

export type GenerationResult =
  | { success: true; exam: ReadingExam; attempts: number }
  | { success: false; error: GenerationError };

export function buildGenerationPrompt(config: GenerationRequest): string {
  return `Create one original IELTS Reading practice examination. Do not reproduce or paraphrase copyrighted commercial IELTS material.

Return only one valid JSON object, with no markdown or commentary, using exactly this structure:
{
  "schemaVersion": 1,
  "id": "a unique exam id",
  "version": "1.0",
  "module": "reading",
  "training": "academic",
  "difficulty": "medium",
  "durationMinutes": 40,
  "title": "Original reading practice",
  "passages": [
    {
      "id": "passage-1",
      "title": "A short original title",
      "content": "Original educational reading passage text",
      "order": 0
    }
  ],
  "questionGroups": [
    {
      "id": "group-1",
      "passageId": "passage-1",
      "instruction": "Choose the correct answer.",
      "questionIds": ["question-1"]
    }
  ],
  "questions": [
    {
      "id": "question-1",
      "groupId": "group-1",
      "type": "mcq",
      "prompt": "What is the main idea?",
      "options": [{ "id": "a", "label": "First option" }, { "id": "a2", "label": "Second option" }],
      "answerKey": "a",
      "explanation": "Explain why this answer is correct using the passage."
    }
  ]
}

Configuration:
${JSON.stringify(config)}

Requirements:
- Use schemaVersion 1 and module reading.
- Match the requested training, difficulty, durationMinutes, passageCount, and questionCount exactly.
- Use only the requested questionTypes. Every requested type should appear at least once when questionCount permits it.
- Create exactly passageCount passages and questionCount questions.
- Each question must belong to one group, and each group must reference an existing passage.
- Every question ID must occur in exactly one group's questionIds array.
- Every question needs at least two options and an answerKey equal to one option ID.
- tfng questions must have exactly the option IDs true, false, and not_given.
- yes_no_not_given questions must have exactly the option IDs yes, no, and not_given.
- Other question types may use their own unique option IDs.
- Each explanation must teach the answer using the passage.
- All passages and questions must be original educational content.`;
}

function parseModelJson(raw: string): unknown {
  const trimmed = raw.trim();
  const fenced = trimmed.match(/```(?:json)?\s*([\s\S]*?)```/i);
  const candidate = fenced?.[1] ?? trimmed;
  const start = candidate.indexOf("{");
  const end = candidate.lastIndexOf("}");
  if (start < 0 || end < start) {
    throw new Error("No JSON object found");
  }
  return JSON.parse(candidate.slice(start, end + 1)) as unknown;
}

function configConsistencyErrors(
  exam: ReadingExam,
  config: GenerationRequest,
): string[] {
  const errors: string[] = [];
  if (
    exam.training !== config.training ||
    exam.difficulty !== config.difficulty ||
    exam.durationMinutes !== config.durationMinutes
  ) {
    errors.push("Exam metadata does not match the requested configuration");
  }
  if (exam.passages.length !== config.passageCount) {
    errors.push(
      "Exam passage count does not match the requested configuration",
    );
  }
  if (exam.questions.length !== config.questionCount) {
    errors.push(
      "Exam question count does not match the requested configuration",
    );
    return errors;
  }
  const allowedTypes = new Set(config.questionTypes);
  if (
    exam.questions.some(
      (question) => question.type && !allowedTypes.has(question.type),
    )
  ) {
    errors.push("Exam contains an unrequested question type");
  }
  for (const type of config.questionTypes) {
    if (!exam.questions.some((question) => question.type === type)) {
      errors.push(`Exam does not include requested question type ${type}`);
    }
  }
  return errors;
}

export async function generateReadingExam(
  request: unknown,
  provider: AIProvider,
): Promise<GenerationResult> {
  const configResult = generationRequestSchema.safeParse(request);
  if (!configResult.success) {
    return {
      success: false,
      error: {
        code: "invalid_config",
        message: "The exam configuration is invalid",
        attempts: 0,
      },
    };
  }

  const config = configResult.data;
  let lastFailure: GenerationErrorCode = "generation_failed";

  for (let attempt = 1; attempt <= maximumAttempts; attempt += 1) {
    try {
      const raw = await provider.generate({
        prompt: buildGenerationPrompt(config),
      });
      let parsed: unknown;
      try {
        parsed = parseModelJson(raw);
      } catch {
        lastFailure = "invalid_response";
        continue;
      }
      if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) {
        lastFailure = "invalid_response";
        continue;
      }
      const candidate = { ...parsed, id: crypto.randomUUID() };
      const examResult = readingExamSchema.safeParse(candidate);
      if (!examResult.success) {
        lastFailure = "invalid_response";
        continue;
      }
      const consistency = checkConsistency(examResult.data);
      const configErrors = configConsistencyErrors(examResult.data, config);
      if (!consistency.ok || configErrors.length > 0) {
        lastFailure = "consistency_error";
        continue;
      }
      return { success: true, exam: examResult.data, attempts: attempt };
    } catch {
      lastFailure = "provider_error";
    }
  }

  return {
    success: false,
    error: {
      code: lastFailure,
      message: "The exam could not be generated after three attempts",
      attempts: maximumAttempts,
    },
  };
}
