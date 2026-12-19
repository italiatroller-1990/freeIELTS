import { z } from "zod";
import { buildAssessmentPrompt } from "./assessment";
import { AIProviderError } from "./errors";
import type {
  AIProvider,
  AssessmentRequest,
  AssessmentTask,
  GenerateRequest,
} from "./types";

const responseSchema = z.object({
  choices: z
    .array(
      z.object({
        message: z.object({
          content: z.string().min(1),
        }),
      }),
    )
    .min(1),
});

const defaultModels: Record<"generate_exam" | AssessmentTask, string> = {
  generate_exam: "deepseek/deepseek-chat",
  assess_writing: "deepseek/deepseek-chat",
  assess_speaking: "deepseek/deepseek-chat",
};

export interface OpenAICompatibleConfig {
  apiKey: string;
  baseUrl?: string;
  models?: Partial<Record<"generate_exam" | AssessmentTask, string>>;
  fallbackModels?: string[];
  fetchImpl?: typeof fetch;
}

export class OpenAICompatibleProvider implements AIProvider {
  private readonly apiKey: string;
  private readonly baseUrl: string;
  private readonly models: NonNullable<OpenAICompatibleConfig["models"]>;
  private readonly fallbackModels: string[];
  private readonly fetchImpl: typeof fetch;

  constructor(config: OpenAICompatibleConfig) {
    if (!config.apiKey.trim()) {
      throw new AIProviderError("An AI provider API key is required");
    }
    this.apiKey = config.apiKey;
    this.baseUrl = (config.baseUrl || "https://tokenrouter.ai/v1").replace(
      /\/$/,
      "",
    );
    this.models = config.models ?? {};
    this.fallbackModels = config.fallbackModels?.filter(Boolean) ?? [];
    this.fetchImpl = config.fetchImpl ?? fetch;
  }

  async generate(request: GenerateRequest): Promise<string> {
    return this.complete("generate_exam", request.prompt);
  }

  async assess(request: AssessmentRequest): Promise<string> {
    return this.complete(
      request.task,
      buildAssessmentPrompt(request),
      request.model,
    );
  }

  private async complete(
    task: "generate_exam" | AssessmentTask,
    prompt: string,
    model?: string,
  ) {
    const primary = model || this.models[task] || defaultModels[task];
    const models = [...new Set([primary, ...this.fallbackModels])];
    let lastError: unknown;

    for (const candidate of models) {
      try {
        return await this.request(candidate, task, prompt);
      } catch (error) {
        lastError = error;
      }
    }

    throw new AIProviderError(`AI provider failed for ${task}`, lastError);
  }

  private async request(
    model: string,
    task: "generate_exam" | AssessmentTask,
    prompt: string,
  ) {
    const system =
      task === "generate_exam"
        ? "You create original educational examination content. Return only valid JSON matching the requested schema."
        : "You provide careful, unofficial educational assessments. Return only valid JSON.";
    const response = await this.fetchImpl(`${this.baseUrl}/chat/completions`, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${this.apiKey}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        model,
        messages: [
          { role: "system", content: system },
          { role: "user", content: prompt },
        ],
        temperature: task === "generate_exam" ? 0.7 : 0.2,
        ...(task === "generate_exam"
          ? { response_format: { type: "json_object" } }
          : {}),
      }),
    });

    if (!response.ok) {
      throw new AIProviderError(`AI provider returned HTTP ${response.status}`);
    }

    let payload: unknown;
    try {
      payload = await response.json();
    } catch (error) {
      throw new AIProviderError("AI provider returned invalid JSON", error);
    }
    const parsed = responseSchema.safeParse(payload);
    if (!parsed.success) {
      throw new AIProviderError(
        "AI provider response did not match the chat completion schema",
      );
    }
    const content = parsed.data.choices[0]?.message.content;
    if (!content) {
      throw new AIProviderError("AI provider returned an empty completion");
    }
    return content;
  }
}
