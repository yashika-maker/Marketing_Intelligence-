# Drishti Engine

Backend for Drishti, MarketSutra's intelligence layer: source adapters, website scanning,
AI profile generation, AI scoring, and scheduled monitoring. LayerForge internship, 5-week sprint.

> Note: the original team split has Frontend (Yashika, Aditi) and Backend/AI (Yatish, Anushika,
> Divyansh) as separate tracks. If you're now covering backend, worth double-checking with the
> team whether this duplicates or should merge with what they're building — this scaffold doesn't
> assume either way.

## Stack

Node 22, TypeScript (strict, ESM/NodeNext), Express 4, Drizzle ORM, Zod, Pino, node-cron.

**Database:** Drizzle runs on embedded [PGlite](https://pglite.dev) by default — real Postgres
compiled to WASM, zero setup, no Docker or Neon account needed. Point `DATABASE_URL` at a real
Postgres/Neon connection string later and nothing else in the code changes (see `src/db/client.ts`).

**AI:** Every AI call goes through the `AIProvider` interface (`src/services/ai/types.ts`) with
two implementations:
- `MockAIProvider` — no API key, no network call. Profile fields and recommendation scores are
  derived from the *actually scanned/ingested content* (keyword frequency, industry-keyword
  matching, recency, keyword overlap) — not random. This is real enough to demo and test against.
- `ClaudeAIProvider` — real Anthropic calls via tool-use for structured output, zod-validated.
  Selected automatically when `ANTHROPIC_API_KEY` is set. **Not exercised against a live key in
  this environment** (none was available at build time) — verify it before relying on it.

## Running it

```bash
npm install
npm run dev        # tsx watch, embedded PGlite, mock AI — zero config
```

Migrations run automatically on boot. Health check: `curl http://localhost:4000/health`.

```bash
npm run build && npm start   # compiled production build
npm run typecheck
npm test                     # vitest — 14 unit tests, no network required
```

### Going to real Postgres / Neon

Set in `.env` (copy from `.env.example`):
```
DATABASE_URL=postgres://user:password@host/dbname?sslmode=require
```
That's the only change — schema, queries, and migrations are driver-agnostic.

### Going to real Claude

```
ANTHROPIC_API_KEY=sk-ant-...
```
`ClaudeAIProvider` takes over automatically; `MockAIProvider` is unused once this is set.

### Encryption key (for gated source API keys)

Without `ENCRYPTION_KEY` set, a random ephemeral key is generated at boot (fine for local dev,
**breaks decryption of anything stored across a restart**). Generate a real one:
```bash
node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"
```

## What's built

**Source adapters + ingest** (`src/adapters/`, `src/services/ingest.ts`) — one adapter per source
type behind a registry (`rss`, `web`, `x`, `news`); adding a provider means one new file + one
registry line. RSS and Web are fully real (tested against a live local RSS feed and a real page
crawl in verification). X and News are implemented to their documented APIs (Twitter API v2 search,
NewsAPI.org) but **untested against live credentials** — no key was available. Gated sources (`x`,
`news`) require an AES-256-GCM-encrypted API key and are metered per-source-per-day
(`GATED_SOURCE_DAILY_LIMIT`, default 50/day) before every call.

**Website scan** (`src/services/scan.ts`) — onboarding-time crawl of a business's homepage: title,
meta description, headings, body text, with a timeout, response-size cap, and a basic robots.txt
check. Separate from the `web` source adapter, which watches a page as an ongoing monitored source
rather than doing a one-shot onboarding read.

**AI profile generation** (`src/services/profile.ts`, `src/services/ai/`) — `POST /api/clients/scan`
scans + generates a profile without persisting (mirrors the frontend's existing mock
`/api/generate-profile`); `POST /api/clients` persists the reviewed/edited version.

**AI scoring / recommendation engine** (`src/services/scoring.ts`) — scores recently-ingested
signals against a client's profile and persists ranked `{headline, whyTrending, whyFits,
sourceLinks}` objects. **Verifiability is enforced in code, not just prompted for**: every
recommendation's `sourceLinks`/`signalIds` are checked against the actual ingested signal set at
two layers (inside `ClaudeAIProvider` and again in `scoring.ts`) — anything referencing a
signal that wasn't actually given to the model gets dropped, logged, and never persisted.

**Scheduled + on-demand monitoring** (`src/services/monitoring.ts`, `src/services/scheduler.ts`) —
`POST /api/clients/:clientId/scan-runs` for on-demand, a `node-cron` job (`SCAN_CRON`, default
every 6 hours) for scheduled sweeps. One source failing never stops the others — verified with a
live test (see below) that a broken source drops that source alone into `error` status with
`lastError` set while the scan run still reports its outcome (`success` / `partial` / `failed`)
instead of throwing.

## API surface

```
GET    /health
POST   /api/clients/scan                                 { url } -> preview profile, unsaved
POST   /api/clients                                       persist a client
GET    /api/clients/:clientId
PATCH  /api/clients/:clientId
GET    /api/clients/:clientId/sources
POST   /api/clients/:clientId/sources                     { type, value, apiKey? }
DELETE /api/clients/:clientId/sources/:sourceId
POST   /api/clients/:clientId/scan-runs?rescore=true|false
GET    /api/clients/:clientId/scan-runs
GET    /api/clients/:clientId/recommendations?status=new|saved|dismissed
PATCH  /api/clients/:clientId/recommendations/:id          { status }
POST   /api/admin/scan-all                                 dev/ops: trigger the scheduled sweep now
```

## What's NOT here — read before treating this as done

- **Auth.** There is no login, no session, no `owner_id`. `src/middleware/client-scope.ts`
  validates a `clientId` is real and well-formed — that's it. Every route comment marks exactly
  where real per-user scoping plugs in once auth exists. Right now anyone with a client id can
  read/write it.
- **X and News adapters are unverified against live APIs.** No key was available in this
  environment. Get a real bearer token / API key and test before depending on either.
- **`web` adapter is a single-page snapshot**, not a crawler that follows links to find new posts.
  Documented as a v1 limitation in `src/adapters/web.ts`.
- **Sequential scheduler**, not concurrent. Fine at small scale; add a concurrency limiter
  (e.g. `p-limit`) in `src/services/scheduler.ts` before this needs to scan many clients at once.
- Known dev-only vulnerability: `drizzle-kit`'s bundled `esbuild` (moderate, dev-server-only,
  no fix without an unstable 1.0 RC as of writing) — doesn't ship to production, `npm audit` will
  flag it.

## Verification performed

Full pipeline exercised live against a local fixture site + RSS feed (external network is
sandboxed in this environment): scan → profile generation → client creation → source add →
on-demand scan → ingest → scoring → recommendations → save. Confirmed the scorer actually
discriminates (an on-topic article outranked an off-topic one, 79.6 vs 26.2). Also verified: 400 on
an invalid scan URL, 400 on a gated source added without a key, 404 on an unknown/malformed
clientId, no API key leakage in source list responses, and that a broken source fails in isolation
without taking down the scan run. 14 unit tests pass (`npm test`) covering encryption round-trip/
tamper detection, RSS parsing, and the mock provider's determinism + verifiability guarantee.
`tsc --noEmit`, `npm run build`, and the compiled `node dist/server.js` all run clean.
