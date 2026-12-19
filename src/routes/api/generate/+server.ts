import { json } from "@sveltejs/kit";
import { z } from "zod";
import type { RequestHandler } from "./$types";
import { generationRequestSchema } from "$lib/schemas/generation";
import { generateReadingExam } from "$lib/server/generation";
import { createProviderFromEnv } from "$lib/server/provider";
import {
  getCachedExam,
  hashExamConfig,
  setCachedExam,
} from "$lib/server/cache";
import { verifyTurnstileToken } from "$lib/server/turnstile";
import { readLimitedText } from "$lib/server/body";

const maximumBodyBytes = 16 * 1024;

const apiRequestSchema = z
  .object({
    config: generationRequestSchema,
    turnstileToken: z.string().min(1).max(2048),
  })
  .strict();

function errorResponse(status: number, code: string, message: string) {
  return json(
    { error: { code, message } },
    { status, headers: { "Cache-Control": "no-store" } },
  );
}

function clientAddress(
  getClientAddress: () => string,
  request: Request,
): string {
  try {
    return getClientAddress();
  } catch {
    return request.headers.get("cf-connecting-ip") ?? "unknown";
  }
}

export const POST: RequestHandler = async ({
  request,
  platform,
  getClientAddress,
}) => {
  const contentType = request.headers.get("content-type") ?? "";
  if (!/^application\/json(?:\s*;|\s*$)/i.test(contentType)) {
    return errorResponse(
      415,
      "unsupported_media_type",
      "Content-Type must be application/json",
    );
  }
  const contentLength = Number(request.headers.get("content-length"));
  if (Number.isFinite(contentLength) && contentLength > maximumBodyBytes) {
    return errorResponse(
      413,
      "payload_too_large",
      "Request body exceeds 16 KB",
    );
  }
  const body = await readLimitedText(request, maximumBodyBytes);
  if (body === null) {
    return errorResponse(
      413,
      "payload_too_large",
      "Request body exceeds 16 KB",
    );
  }

  let input: unknown;
  try {
    input = JSON.parse(body);
  } catch {
    return errorResponse(
      400,
      "invalid_json",
      "Request body must be valid JSON",
    );
  }
  const parsedRequest = apiRequestSchema.safeParse(input);
  if (!parsedRequest.success) {
    return errorResponse(
      400,
      "invalid_request",
      "Request must contain a valid config and Turnstile token",
    );
  }

  const env = platform?.env;
  if (!env?.RATE_LIMITER || !env.TURNSTILE_SECRET_KEY) {
    return errorResponse(
      503,
      "server_not_configured",
      "Cloudflare bindings are not configured",
    );
  }

  const address = clientAddress(getClientAddress, request);
  let rateLimited: boolean;
  try {
    const result = await env.RATE_LIMITER.limit({ key: `generate:${address}` });
    rateLimited = !result.success;
  } catch {
    return errorResponse(
      503,
      "rate_limit_unavailable",
      "Rate limiting is temporarily unavailable",
    );
  }
  if (rateLimited) {
    return errorResponse(429, "rate_limited", "Too many generation requests");
  }

  const verified = await verifyTurnstileToken(
    parsedRequest.data.turnstileToken,
    env.TURNSTILE_SECRET_KEY,
    address === "unknown" ? undefined : address,
  );
  if (!verified) {
    return errorResponse(
      403,
      "turnstile_failed",
      "Turnstile verification failed",
    );
  }

  const config = parsedRequest.data.config;
  const cacheKey = await hashExamConfig(config);
  const cachedExam = getCachedExam(cacheKey);
  if (cachedExam) {
    return json(
      { exam: cachedExam, cached: true },
      { headers: { "Cache-Control": "no-store" } },
    );
  }

  let provider;
  try {
    provider = createProviderFromEnv(env);
  } catch {
    return errorResponse(
      503,
      "ai_not_configured",
      "The AI provider is not configured",
    );
  }
  const result = await generateReadingExam(config, provider);
  if (!result.success) {
    const status = result.error.code === "invalid_config" ? 400 : 502;
    return errorResponse(status, result.error.code, result.error.message);
  }

  setCachedExam(cacheKey, result.exam);
  return json(
    { exam: result.exam, cached: false, attempts: result.attempts },
    { headers: { "Cache-Control": "no-store" } },
  );
};
