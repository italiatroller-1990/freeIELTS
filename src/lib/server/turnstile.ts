import { z } from "zod";

const siteverifySchema = z.object({
  success: z.boolean(),
});

export async function verifyTurnstileToken(
  token: string,
  secret: string,
  remoteAddress?: string,
  fetchImpl: typeof fetch = fetch,
): Promise<boolean> {
  if (!token.trim() || !secret.trim() || token.length > 2048) {
    return false;
  }
  try {
    const response = await fetchImpl(
      "https://challenges.cloudflare.com/turnstile/v0/siteverify",
      {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          secret,
          response: token,
          ...(remoteAddress ? { remoteip: remoteAddress } : {}),
        }),
      },
    );
    if (!response.ok) {
      return false;
    }
    const result = siteverifySchema.safeParse(await response.json());
    return result.success && result.data.success;
  } catch {
    return false;
  }
}
