# Drishti — Frontend

UI for Drishti, the intelligence layer of MarketSutra (LayerForge internship, 5-week sprint).
Owned by the Frontend track: Yashika, Aditi.

## Stack

Next.js (App Router, TypeScript) + Tailwind CSS v4 + hand-rolled shadcn-style primitives
(`src/components/ui`) using `class-variance-authority` + `tailwind-merge`. No external UI
registry dependency, so it installs and builds anywhere.

## Running it — needs the backend running too

This app now talks to the real `drishti-engine` backend (see that project's README), not a mock.
Run both, in two terminals:

```bash
# terminal 1
cd ../drishti-engine
npm install
npm run dev          # http://localhost:4000

# terminal 2
cd drishti-frontend
npm install
npm run dev           # http://localhost:3000
```

Open **http://localhost:3000**. If the backend isn't running, the UI will show a clear
"Can't reach the Drishti engine" error rather than failing silently — start it and retry.

Backend URL is `http://localhost:4000/api` by default (`src/lib/api.ts`); override with
`NEXT_PUBLIC_API_BASE_URL` in `.env.local` if you run the backend elsewhere.

## What's built so far

**Page 1 — Onboarding (`src/app/page.tsx`)**
Paste a client URL → real website scan + AI profile generation via `POST /api/clients/scan` on
the backend → editable client profile (business name, tagline, industry, description, target
audience, brand tone, keywords). "Continue" persists it via `POST /api/clients`, stores the
returned client (with its real id) in `localStorage`, and routes to `/sources`.

`src/app/api/generate-profile/route.ts` (the original mock) is superseded and no longer called —
left in place as a reference/offline fallback.

**Page 2 — Source management (`src/app/sources/page.tsx`)**
Add/remove sources for the onboarded client against the real backend: RSS, Website (ungated), X
and News (gated — require an API key, encrypted at rest server-side). Sources are fetched live
from the backend on every visit (not cached), with optimistic remove + rollback on failure.
Includes industry-based source suggestions and an empty state if you land here with no client
saved. "Continue to feed" routes to `/feed`, which doesn't exist yet — that's the next page.

`src/lib/api.ts` is the one place that talks to the backend — typed wrappers around
scan/create/list/add/remove, with `ApiError` surfaced in the UI instead of swallowed.
`src/lib/storage.ts` only remembers *which* client id the browser is working with across a
refresh; it's not a data cache anymore now that the backend is real.

## Coming next (per the 5-week plan)

- Daily recommendation feed — ranked cards showing `headline`, `whyTrending`, `whyFits`, `sourceLinks`
- Save / dismiss / prioritize interactions on feed cards

## Notes

- `npm run build` may throw an `EPERM: rmdir` error in some sandboxed/networked filesystem
  setups (seen during dev) — this is an environment file-permission quirk in the `.next`
  export cleanup step, not an app bug. `npm run dev` and the production `next start` path
  both run cleanly. If you hit it locally, delete `.next` and rebuild on a local disk.
