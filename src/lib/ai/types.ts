export const assessmentTasks = ["assess_writing", "assess_speaking"] as const;

export type AssessmentTask = (typeof assessmentTasks)[number];

export interface GenerateRequest {
  prompt: string;
}

export interface AssessmentRequest {
  task: AssessmentTask;
  studentText: string;
  rubric: string;
  model?: string;
}

export interface AIProvider {
  generate(request: GenerateRequest): Promise<string>;
  assess(request: AssessmentRequest): Promise<string>;
}
