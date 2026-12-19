import type { RateLimit } from "@cloudflare/workers-types";

declare global {
  namespace App {
    interface Platform {
      env: {
        TOKENROUTER_API_KEY: string;
        TOKENROUTER_BASE_URL?: string;
        TOKENROUTER_MODEL?: string;
        TOKENROUTER_ASSESSMENT_MODEL?: string;
        TOKENROUTER_FALLBACK_MODEL?: string;
        TURNSTILE_SECRET_KEY: string;
        RATE_LIMITER: RateLimit;
      };
    }
  }
}

export {};
