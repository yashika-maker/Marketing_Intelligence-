import { createHash } from "node:crypto";
import type { SourceAdapter, NormalizedSignal, SourceRecord } from "./types.js";
import { logger } from "../lib/logger.js";

// Keyless, free stand-in for the gated X (Twitter) adapter — active when
// DEMO_SOURCES=true (the default). It fetches "social/tech chatter" from the
// Hacker News Algolia Search API, which needs no API key and no auth, so the
// whole pipeline runs with zero paid credentials. Same NormalizedSignal
// contract as every other adapter, so nothing downstream knows the
// difference. If the live call fails or returns nothing (offline demo, odd
// query), it falls back to deterministic fixtures so a demo scan never comes
// back empty — the same philosophy as the mock AI provider.
//
// Swap back to the real paid xAdapter by setting DEMO_SOURCES=false.

const HN_SEARCH_ENDPOINT = "https://hn.algolia.com/api/v1/search_by_date";
const FETCH_TIMEOUT_MS = 10_000;
const MAX_RESULTS = 25;

interface HnHit {
  objectID: string;
  title?: string | null;
  url?: string | null;
  author?: string | null;
  points?: number | null;
  num_comments?: number | null;
  created_at?: string | null;
  created_at_i?: number | null;
  story_text?: string | null;
}

interface HnResponse {
  hits?: HnHit[];
}

function hashId(value: string): string {
  return createHash("sha256").update(value).digest("hex").slice(0, 24);
}

function stripHtml(value: string): string {
  return value
    .replace(/<[^>]*>/g, " ")
    .replace(/&#x27;/g, "'")
    .replace(/&quot;/g, '"')
    .replace(/&amp;/g, "&")
    .replace(/&gt;/g, ">")
    .replace(/&lt;/g, "<")
    .replace(/\s+/g, " ")
    .trim();
}

/** Normalize the search term: a leading "@" (X-handle habit) isn't
 * meaningful to a keyword search, so drop it. */
function normalizeQuery(value: string): string {
  return value.trim().replace(/^@+/, "").trim();
}

/**
 * Pure mapping from Hacker News hits to normalized signals — split out from
 * fetchSignals so it's unit-testable without a network call.
 */
export function mapHnHitsToSignals(hits: HnHit[], query: string): NormalizedSignal[] {
  return hits
    .filter((hit) => Boolean(hit.objectID) && Boolean(hit.title?.trim()))
    .slice(0, MAX_RESULTS)
    .map((hit): NormalizedSignal => {
      const points = hit.points ?? 0;
      const comments = hit.num_comments ?? 0;
      const storyText = hit.story_text ? stripHtml(hit.story_text) : "";
      const excerpt = (
        storyText || `${points} points and ${comments} comments on Hacker News for "${query}".`
      ).slice(0, 500);

      const publishedAt = hit.created_at
        ? new Date(hit.created_at)
        : hit.created_at_i
          ? new Date(hit.created_at_i * 1000)
          : null;

      return {
        externalId: `hn-${hit.objectID}`,
        title: hit.title!.trim().slice(0, 200),
        url: hit.url?.trim() || `https://news.ycombinator.com/item?id=${hit.objectID}`,
        excerpt,
        publishedAt,
        raw: {
          source: "hackernews",
          author: hit.author ?? null,
          points,
          num_comments: comments,
          query,
        },
      };
    });
}

/**
 * Deterministic offline fallback: realistic-looking chatter derived from the
 * query, with stable ids and a recency spread so scoring's freshness signal
 * has something to work with. Never fabricates a real external URL — every
 * link points at a Hacker News search for the query, which genuinely exists.
 */
export function demoFixtureSignals(query: string): NormalizedSignal[] {
  const q = normalizeQuery(query) || "the topic";
  const templates = [
    { angle: `Show HN: an open-source tool for ${q}`, points: 214, comments: 68, ageHours: 6 },
    { angle: `Ask HN: how are teams handling ${q} in 2026?`, points: 132, comments: 154, ageHours: 20 },
    { angle: `${q} is quietly reshaping how startups operate`, points: 401, comments: 96, ageHours: 33 },
    { angle: `A deep dive into ${q}: what actually works`, points: 178, comments: 41, ageHours: 54 },
    { angle: `Why we bet the company on ${q}`, points: 89, comments: 37, ageHours: 78 },
  ];

  return templates.map((t): NormalizedSignal => {
    const externalId = `hn-demo-${hashId(`${q}|${t.angle}`)}`;
    return {
      externalId,
      title: t.angle,
      url: `https://hn.algolia.com/?query=${encodeURIComponent(q)}&type=story`,
      excerpt: `${t.points} points and ${t.comments} comments on Hacker News for "${q}".`,
      publishedAt: new Date(Date.now() - t.ageHours * 3_600_000),
      raw: {
        source: "hackernews-demo-offline",
        points: t.points,
        num_comments: t.comments,
        query: q,
      },
    };
  });
}

export const xDemoAdapter: SourceAdapter = {
  type: "x",
  gated: false, // keyless in demo mode — no stored key, no metering

  async fetchSignals(source: SourceRecord): Promise<NormalizedSignal[]> {
    const query = normalizeQuery(source.value);
    if (!query) return demoFixtureSignals(source.value);

    const url = new URL(HN_SEARCH_ENDPOINT);
    url.searchParams.set("query", query);
    url.searchParams.set("tags", "story");
    url.searchParams.set("hitsPerPage", String(MAX_RESULTS));

    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), FETCH_TIMEOUT_MS);

    try {
      const res = await fetch(url, {
        headers: { Accept: "application/json" },
        signal: controller.signal,
      });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);

      const data = (await res.json()) as HnResponse;
      const signals = mapHnHitsToSignals(data.hits ?? [], query);

      // Empty live result → give the demo something to show rather than an
      // empty feed. This branch is demo-only behaviour by design.
      return signals.length > 0 ? signals : demoFixtureSignals(query);
    } catch (err) {
      logger.warn(
        { query, err: (err as Error).message },
        "x-demo: Hacker News fetch failed — falling back to offline fixtures"
      );
      return demoFixtureSignals(query);
    } finally {
      clearTimeout(timeout);
    }
  },
};
