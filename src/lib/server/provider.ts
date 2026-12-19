import { OpenAICompatibleProvider } from "../ai/openai-compatible";
import { AIProviderError } from "../ai/errors";
import type { AIProvider } from "../ai/types";

export interface ProviderEnvironment {
  TOKENROUTER_API_KEY?: string;
  TOKENROUTER_BASE_URL?: string;
  TOKENROUTER_MODEL?: string;
  TOKENROUTER_ASSESSMENT_MODEL?: string;
  TOKENROUTER_FALLBACK_MODEL?: string;
}

export function createProviderFromEnv(env: ProviderEnvironment): AIProvider {
  if (!env.TOKENROUTER_API_KEY?.trim()) {
    throw new AIProviderError("TOKENROUTER_API_KEY is not configured");
  }
  const fallbackModels =
    env.TOKENROUTER_FALLBACK_MODEL?.split(",")
      .map((model) => model.trim())
      .filter(Boolean) ?? [];
  return new OpenAICompatibleProvider({
    apiKey: env.TOKENROUTER_API_KEY,
    baseUrl: env.TOKENROUTER_BASE_URL,
    models: {
      generate_exam: env.TOKENROUTER_MODEL,
      assess_writing: env.TOKENROUTER_ASSESSMENT_MODEL || env.TOKENROUTER_MODEL,
      assess_speaking:
        env.TOKENROUTER_ASSESSMENT_MODEL || env.TOKENROUTER_MODEL,
    },
    fallbackModels,
  });
}
