import type { GenerationRequest } from "../schemas/generation";
import type { ReadingExam } from "../schemas/types";

interface CacheEntry {
  exam: ReadingExam;
  expiresAt: number;
}

const cache = new Map<string, CacheEntry>();
const cacheTtlMs = 10 * 60 * 1000;
const maximumEntries = 20;

export async function hashExamConfig(
  config: GenerationRequest,
): Promise<string> {
  const normalized = {
    ...config,
    questionTypes: [...config.questionTypes].sort(),
  };
  const digest = await crypto.subtle.digest(
    "SHA-256",
    new TextEncoder().encode(JSON.stringify(normalized)),
  );
  return Array.from(new Uint8Array(digest), (byte) =>
    byte.toString(16).padStart(2, "0"),
  ).join("");
}

export function getCachedExam(key: string): ReadingExam | undefined {
  const entry = cache.get(key);
  if (!entry) {
    return undefined;
  }
  if (entry.expiresAt <= Date.now()) {
    cache.delete(key);
    return undefined;
  }
  return entry.exam;
}

export function setCachedExam(key: string, exam: ReadingExam): void {
  if (cache.size >= maximumEntries) {
    const oldestKey = cache.keys().next().value;
    if (oldestKey) {
      cache.delete(oldestKey);
    }
  }
  cache.set(key, { exam, expiresAt: Date.now() + cacheTtlMs });
}
