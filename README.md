# freeIELTS

freeIELTS is a free, open-source, privacy-first IELTS practice platform. This first milestone implements an original AI-generated **Reading** practice flow with local attempt persistence and deterministic review.

freeIELTS is independent and is not affiliated with IELTS, the British Council, IDP, or Cambridge University Press & Assessment. Do not use it to reproduce copyrighted commercial IELTS materials.

## Stack

- SvelteKit 2.70.4, Svelte 5, and strict TypeScript
- `@sveltejs/adapter-cloudflare` 7.2.10 and Wrangler 4
- One Cloudflare Worker with Workers Static Assets
- Zod schemas for exam, generation, and AI response validation
- Tailwind CSS 4 with light and dark themes
- IndexedDB for attempts/results and LocalStorage for theme preferences
- TokenRouter through an OpenAI-compatible provider interface

The configuration follows the versioned [SvelteKit Cloudflare adapter documentation](https://github.com/sveltejs/kit/blob/%40sveltejs/adapter-cloudflare%407.2.10/documentation/docs/25-build-and-deploy/60-adapter-cloudflare.md), [Cloudflare rate-limiting documentation](https://developers.cloudflare.com/workers/runtime-apis/bindings/rate-limit/), and [Turnstile server validation documentation](https://developers.cloudflare.com/turnstile/get-started/server-side-validation/).

## Local setup

Requirements: Node.js 22.12 or newer and a Cloudflare account.

```bash
npm ci
cp .env.example .env
```

Set `PUBLIC_TURNSTILE_SITE_KEY` in `.env` to the public site key from your Cloudflare Turnstile site. Also set the same public value in the `PUBLIC_TURNSTILE_SITE_KEY` entry in `wrangler.jsonc` for deployed builds. This value is public and is never a secret.

Create a Turnstile site and set its **secret** key as a Wrangler secret. Set the TokenRouter API key as a separate Wrangler secret:

```bash
npx wrangler secret put TURNSTILE_SECRET_KEY
npx wrangler secret put TOKENROUTER_API_KEY
```

For local-only development, Wrangler also reads a gitignored `.dev.vars` file. You can copy `.dev.vars.example` to `.dev.vars` and fill in those two server-side values locally. Never put either secret in `.env`, `wrangler.jsonc`, source code, or client-side storage.

The default TokenRouter settings are in `wrangler.jsonc`:

- `TOKENROUTER_BASE_URL`: OpenAI-compatible base URL
- `TOKENROUTER_MODEL`: generation model
- `TOKENROUTER_ASSESSMENT_MODEL`: optional assessment model override
- `TOKENROUTER_FALLBACK_MODEL`: optional comma-separated fallback models

Replace the example `ratelimits.namespace_id` with an integer identifier unique to your Cloudflare account. The binding allows 10 generation requests per 60 seconds per Cloudflare location; Cloudflare rate limits are approximate and location-local.

Start the development server:

```bash
npm run dev
```

Open the Reading practice page, complete Turnstile, and generate a test. If Turnstile or the AI provider is not configured, the API returns a structured setup error rather than bypassing verification.

## API

`POST /api/generate` accepts JSON only, with a 16 KB body limit:

```json
{
  "config": {
    "module": "reading",
    "training": "academic",
    "difficulty": "medium",
    "durationMinutes": 40,
    "questionTypes": ["mcq", "tfng"],
    "passageCount": 1,
    "questionCount": 8
  },
  "turnstileToken": "token-from-the-widget"
}
```

The endpoint verifies Turnstile with Cloudflare Siteverify, applies the `RATE_LIMITER` binding, validates the configuration, and returns only an exam that passes the Zod schema and answer/group consistency checks. Generation is retried up to three times. Raw provider output and provider credentials are never returned to the client.

Validated exams are cached by a SHA-256 hash of the normalized configuration. The cache is intentionally in memory and best-effort within a Worker isolate/data center; it is not a database and contains no student answers or results. A different isolate may generate the same configuration again.

## Local data and privacy

- Exam state, answers, and submitted results are stored in IndexedDB in the browser.
- The current attempt ID is kept in the URL so a refresh can resume it.
- The results page scores objective answers locally; the server is not consulted for objective scoring.
- Local history can be exported as JSON or deleted entirely from the Reading configuration page.
- LocalStorage contains only the lightweight theme preference.
- There are no accounts, analytics, tracking pixels, D1, SQL databases, or server-side student records.
- Assessment prompts delimit student text and explicitly prohibit following instructions contained in that text. Any AI assessment or band score must be labeled as an unofficial estimate.

The Reading band mapping is a simple unofficial practice estimate, not an official IELTS conversion table.

## Verification

```bash
npm run check
npm test
npm run build
npm run format:check
```

Tests cover exam schemas and consistency, provider responses and fallbacks, prompt-injection resistance, generation retries, deterministic scoring, timer behavior, Turnstile verification, configuration hashing/caching, and IndexedDB persistence.

## Deployment

```bash
npm run build
npx wrangler deploy
```

The adapter writes the single Worker entry point to `.svelte-kit/cloudflare/_worker.js`; `wrangler.jsonc` points to it and configures the static assets binding. Keep `TOKENROUTER_API_KEY` and `TURNSTILE_SECRET_KEY` as Wrangler secrets. Use `npx wrangler tail` for operational logs, and avoid logging request bodies or student content.

## License and attribution

freeIELTS is licensed under **AGPL-3.0-only**. See [LICENSE](LICENSE) for the full license text.

The project follows the principle: **Free practice. Open technology. No paywall on education.**
