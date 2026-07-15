import { logger } from "../lib/logger.js";

// Real week-over-week topic momentum, independent of the recommendation
// scoring. For a topic we ask Hacker News' public Algolia API how many posts
// mentioned it over the last 14 days, bucket those by day, and compare this
// week's volume to last week's. That's an actual "how much is this topic being
// talked about, and is it rising or falling" measure — computed from real
// post counts and dates, not from our own ingested sample.

const HN_SEARCH = "https://hn.algolia.com/api/v1/search_by_date";
const FETCH_TIMEOUT_MS = 8_000;
const WINDOW_DAYS = 14;
const CACHE_TTL_MS = 30 * 60 * 1000; // 30 min — topics don't move minute to minute

export interface WeekTrend {
  series: number[]; // 7 daily counts, oldest → today (this week only)
  thisWeek: number;
  lastWeek: number;
}

/**
 * Pure bucketing: given a list of UNIX-second timestamps, produce this-week
 * daily counts plus this-week/last-week totals over a 14-day window. Split out
 * so the week-over-week math is unit-testable without any network call.
 */
export function bucketWeekTrend(timestampsSec: number[], nowMs: number = Date.now()): WeekTrend {
  const buckets = new Array<number>(WINDOW_DAYS).fill(0);
  const nowSec = nowMs / 1000;
  for (const ts of timestampsSec) {
    if (!Number.isFinite(ts)) continue;
    const daysAgo = Math.floor((nowSec - ts) / 86_400);
    if (daysAgo >= 0 && daysAgo < WINDOW_DAYS) buckets[WINDOW_DAYS - 1 - daysAgo]!++;
  }
  const lastWeek = buckets.slice(0, 7).reduce((a, b) => a + b, 0);
  const thisWeek = buckets.slice(7).reduce((a, b) => a + b, 0);
  return { series: buckets.slice(7), thisWeek, lastWeek };
}

interface HnHit {
  created_at_i?: number | null;
}

const cache = new Map<string, { at: number; value: WeekTrend }>();

/**
 * Fetches a topic's 14-day Hacker News post volume and returns its
 * week-over-week trend. Returns null on any failure so callers can fall back.
 */
export async function fetchHackerNewsTopicTrend(topic: string): Promise<WeekTrend | null> {
  const key = topic.trim().toLowerCase();
  if (!key) return null;

  const cached = cache.get(key);
  if (cached && Date.now() - cached.at < CACHE_TTL_MS) return cached.value;

  const since = Math.floor(Date.now() / 1000) - WINDOW_DAYS * 86_400;
  const url = new URL(HN_SEARCH);
  url.searchParams.set("query", key);
  url.searchParams.set("tags", "story");
  url.searchParams.set("numericFilters", `created_at_i>=${since}`);
  url.searchParams.set("hitsPerPage", "1000");

  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), FETCH_TIMEOUT_MS);
  try {
    const res = await fetch(url, { headers: { Accept: "application/json" }, signal: controller.signal });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const data = (await res.json()) as { hits?: HnHit[] };
    const timestamps = (data.hits ?? [])
      .map((h) => h.created_at_i)
      .filter((n): n is number => typeof n === "number");
    const trend = bucketWeekTrend(timestamps);
    cache.set(key, { at: Date.now(), value: trend });
    return trend;
  } catch (err) {
    logger.warn(
      { topic: key, err: (err as Error).message },
      "topic-trend: Hacker News fetch failed — caller will fall back"
    );
    return null;
  } finally {
    clearTimeout(timeout);
  }
}
