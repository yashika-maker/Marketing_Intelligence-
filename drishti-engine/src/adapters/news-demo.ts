import Parser, { type Output, type Item } from "rss-parser";
import { createHash } from "node:crypto";
import type { SourceAdapter, NormalizedSignal, SourceRecord } from "./types.js";
import { mapFeedToSignals } from "./rss.js";
import { logger } from "../lib/logger.js";

// Keyless, free stand-in for the gated News adapter — active when
// DEMO_SOURCES=true (the default). It searches Google News' public RSS
// endpoint, which needs no API key, instead of the paid NewsAPI.org. Google
// News returns a standard RSS 2.0 feed, so we reuse the RSS adapter's own
// (already-tested) mapFeedToSignals for the live path. On failure or an
// empty result it falls back to deterministic fixtures so a demo scan never
// comes back empty — same philosophy as the mock AI provider.
//
// Swap back to the real paid newsAdapter by setting DEMO_SOURCES=false.

const GOOGLE_NEWS_RSS = "https://news.google.com/rss/search";
const FETCH_TIMEOUT_MS = 10_000;
const MAX_RESULTS = 25;

const parser = new Parser({ timeout: FETCH_TIMEOUT_MS });

function hashId(value: string): string {
  return createHash("sha256").update(value).digest("hex").slice(0, 24);
}

function buildSearchUrl(query: string): string {
  const url = new URL(GOOGLE_NEWS_RSS);
  url.searchParams.set("q", query);
  url.searchParams.set("hl", "en-US");
  url.searchParams.set("gl", "US");
  url.searchParams.set("ceid", "US:en");
  return url.toString();
}

/**
 * Deterministic offline fallback: plausible news headlines derived from the
 * query, with stable ids and a recency spread. Links point at a Google News
 * search for the query, which genuinely exists — no fabricated article URLs.
 */
export function demoFixtureSignals(query: string): NormalizedSignal[] {
  const q = query.trim() || "the topic";
  const searchUrl = buildSearchUrl(q);
  const templates = [
    { headline: `${q}: what the latest reports reveal`, outlet: "Industry Wire", ageHours: 5 },
    { headline: `New funding accelerates ${q} across the sector`, outlet: "Market Daily", ageHours: 14 },
    { headline: `Analysts weigh in on the future of ${q}`, outlet: "The Signal", ageHours: 26 },
    { headline: `How leading companies are approaching ${q}`, outlet: "Business Review", ageHours: 40 },
    { headline: `${q} in 2026: trends to watch`, outlet: "Trend Report", ageHours: 63 },
  ];

  return templates.map((t): NormalizedSignal => ({
    externalId: `news-demo-${hashId(`${q}|${t.headline}`)}`,
    title: `${t.headline} - ${t.outlet}`,
    url: searchUrl,
    excerpt: `${t.headline}. Coverage aggregated from Google News for "${q}".`,
    publishedAt: new Date(Date.now() - t.ageHours * 3_600_000),
    raw: { source: `${t.outlet} (demo-offline)`, query: q },
  }));
}

export const newsDemoAdapter: SourceAdapter = {
  type: "news",
  gated: false, // keyless in demo mode — no stored key, no metering

  async fetchSignals(source: SourceRecord): Promise<NormalizedSignal[]> {
    const query = source.value.trim();
    if (!query) return demoFixtureSignals(source.value);

    const feedUrl = buildSearchUrl(query);

    let feed: Output<Item>;
    try {
      feed = await parser.parseURL(feedUrl);
    } catch (err) {
      logger.warn(
        { query, err: (err as Error).message },
        "news-demo: Google News fetch failed — falling back to offline fixtures"
      );
      return demoFixtureSignals(query);
    }

    const signals = mapFeedToSignals(feed, feedUrl).slice(0, MAX_RESULTS);
    // Empty live result → give the demo something to show. Demo-only branch.
    return signals.length > 0 ? signals : demoFixtureSignals(query);
  },
};
