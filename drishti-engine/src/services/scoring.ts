import { and, desc, eq, gte } from "drizzle-orm";
import { db } from "../db/client.js";
import { recommendations, signals, sources } from "../db/schema.js";
import { aiProvider } from "./ai/index.js";
import type { SignalForScoring, ClientProfileForScoring } from "./ai/types.js";
import { fetchHackerNewsTopicTrend, bucketWeekTrend } from "./trends.js";
import { logger } from "../lib/logger.js";

const LOOKBACK_DAYS = 14;
const DEDUPE_WINDOW_HOURS = 24;

export class ClientNotFoundError extends Error {
  constructor(clientId: string) {
    super(`Client ${clientId} not found`);
    this.name = "ClientNotFoundError";
  }
}

/**
 * Scores recently-ingested signals for a client against its profile and
 * persists new ranked recommendations. Verifiability (sourceLinks/signalIds
 * tracing back to real signals) is already enforced inside each AIProvider —
 * this layer additionally guarantees every signalId it hands the provider
 * actually belongs to this client, and dedupes against recently-generated
 * recommendations so re-running scoring doesn't spam duplicates.
 */
export async function runScoringForClient(clientId: string): Promise<number> {
  const client = await db.query.clients.findFirst({ where: (c, { eq }) => eq(c.id, clientId) });
  if (!client) throw new ClientNotFoundError(clientId);

  const lookbackStart = new Date(Date.now() - LOOKBACK_DAYS * 86_400_000);

  const recentSignals = await db
    .select({
      id: signals.id,
      title: signals.title,
      url: signals.url,
      excerpt: signals.excerpt,
      publishedAt: signals.publishedAt,
      sourceType: sources.type,
      raw: signals.raw,
    })
    .from(signals)
    .innerJoin(sources, eq(signals.sourceId, sources.id))
    .where(and(eq(signals.clientId, clientId), gte(signals.fetchedAt, lookbackStart)))
    .orderBy(desc(signals.fetchedAt))
    .limit(200);

  if (recentSignals.length === 0) {
    logger.info({ clientId }, "No recent signals to score");
    return 0;
  }

  const signalsForScoring: SignalForScoring[] = recentSignals.map((s) => {
    const raw = (s.raw ?? {}) as Record<string, unknown>;
    const points = typeof raw.points === "number" ? raw.points : undefined;
    const comments = typeof raw.num_comments === "number" ? raw.num_comments : undefined;
    return {
      id: s.id,
      title: s.title,
      url: s.url,
      excerpt: s.excerpt,
      publishedAt: s.publishedAt ? s.publishedAt.toISOString() : null,
      sourceType: s.sourceType,
      metrics: points !== undefined || comments !== undefined ? { points, comments } : null,
    };
  });

  const profileForScoring: ClientProfileForScoring = {
    businessName: client.businessName,
    industry: client.industry,
    description: client.description,
    targetAudience: client.targetAudience,
    tone: client.tone,
    keywords: client.keywords,
  };

  const scored = await aiProvider.scoreSignals(profileForScoring, signalsForScoring);
  if (scored.length === 0) return 0;

  // Defense in depth: even though providers are expected to only return
  // signalIds we gave them, re-verify against this client's actual signal
  // set before anything touches the database.
  const validSignalIds = new Set(recentSignals.map((s) => s.id));
  const trustworthy = scored.filter((rec) => rec.signalIds.every((id) => validSignalIds.has(id)));
  if (trustworthy.length !== scored.length) {
    logger.warn(
      { clientId, dropped: scored.length - trustworthy.length },
      "Dropped recommendations referencing signals outside this client's set"
    );
  }

  const recentHeadlines = new Set(
    (
      await db
        .select({ headline: recommendations.headline })
        .from(recommendations)
        .where(
          and(
            eq(recommendations.clientId, clientId),
            gte(recommendations.generatedAt, new Date(Date.now() - DEDUPE_WINDOW_HOURS * 3_600_000))
          )
        )
    ).map((r) => r.headline)
  );

  const toInsert = trustworthy
    .filter((rec) => !recentHeadlines.has(rec.headline))
    .map((rec) => ({
      clientId,
      headline: rec.headline,
      whyTrending: rec.whyTrending,
      whyFits: rec.whyFits,
      reasons: rec.reasons,
      sourceLinks: rec.sourceLinks,
      signalIds: rec.signalIds,
      relevance: rec.relevance,
      virality: rec.virality,
      alignment: rec.alignment,
      freshness: rec.freshness,
      impact: rec.impact,
      overallScore: rec.overallScore,
    }));

  if (toInsert.length === 0) return 0;

  await db.insert(recommendations).values(toInsert);
  logger.info({ clientId, count: toInsert.length }, "Inserted new recommendations");
  return toInsert.length;
}

export interface ListRecommendationsOptions {
  status?: "new" | "saved" | "dismissed";
  limit?: number;
}

export interface RecommendationTrend {
  label: string;
  direction: "up" | "down" | "flat" | "new";
  // Real percent change (recent half vs prior half). Null when there's no
  // prior-period activity to compare against — the UI shows "New" rather than
  // a misleading fabricated number.
  changePct: number | null;
  series: number[]; // 7 daily buckets, oldest → newest (today)
}

const TREND_DAYS = 7;

function titleCase(value: string): string {
  return value
    .split(/\s+/)
    .filter(Boolean)
    .map((w) => w[0]!.toUpperCase() + w.slice(1))
    .join(" ");
}

function trendFromWeekly(
  label: string,
  weekly: { series: number[]; thisWeek: number; lastWeek: number }
): RecommendationTrend {
  const { series, thisWeek, lastWeek } = weekly;
  // Only claim a percentage when there's a real prior week to compare against.
  let changePct: number | null;
  let direction: RecommendationTrend["direction"];
  if (lastWeek === 0 && thisWeek === 0) {
    changePct = null;
    direction = "flat";
  } else if (lastWeek === 0) {
    changePct = null;
    direction = "new";
  } else {
    changePct = Math.round(((thisWeek - lastWeek) / lastWeek) * 100);
    direction = changePct > 5 ? "up" : changePct < -5 ? "down" : "flat";
  }
  return { label, direction, changePct, series };
}

/**
 * Builds a real week-over-week momentum trend per recommendation. Each rec's
 * topic (the client keyword in its headline) is looked up on Hacker News,
 * where we count how many posts mentioned it last week vs this week — actual
 * topic popularity, independent of our scoring. If HN can't be reached, we
 * fall back to the volume of the client's own ingested signals on that topic.
 */
async function computeTopicTrends(
  clientId: string,
  recs: { id: string; headline: string }[]
): Promise<Map<string, RecommendationTrend>> {
  const trends = new Map<string, RecommendationTrend>();
  if (recs.length === 0) return trends;

  const client = await db.query.clients.findFirst({ where: (c, { eq }) => eq(c.id, clientId) });
  const keywords = (client?.keywords ?? []).map((k) => k.toLowerCase()).filter(Boolean);

  // Ingested-signal timestamps (last 14 days) — used only as an offline
  // fallback if the live Hacker News lookup fails.
  const since = new Date(Date.now() - 2 * TREND_DAYS * 86_400_000);
  const recent = await db
    .select({ title: signals.title, excerpt: signals.excerpt, publishedAt: signals.publishedAt })
    .from(signals)
    .where(and(eq(signals.clientId, clientId), gte(signals.publishedAt, since)));
  const localItems = recent
    .filter((s): s is typeof s & { publishedAt: Date } => s.publishedAt !== null)
    .map((s) => ({ text: `${s.title} ${s.excerpt}`.toLowerCase(), ts: s.publishedAt.getTime() / 1000 }));

  // Resolve each rec's topic, then fetch each UNIQUE topic's HN trend once.
  const recTopic = new Map<string, string | null>();
  const uniqueTopics = new Set<string>();
  for (const rec of recs) {
    const headline = rec.headline.toLowerCase();
    const topic = keywords.find((k) => headline.includes(k)) ?? null;
    recTopic.set(rec.id, topic);
    if (topic) uniqueTopics.add(topic);
  }

  const hnByTopic = new Map<string, Awaited<ReturnType<typeof fetchHackerNewsTopicTrend>>>();
  await Promise.all(
    [...uniqueTopics].map(async (topic) => {
      hnByTopic.set(topic, await fetchHackerNewsTopicTrend(topic));
    })
  );

  for (const rec of recs) {
    const topic = recTopic.get(rec.id) ?? null;
    const label = topic ? titleCase(topic) : "Overall activity";

    const hn = topic ? hnByTopic.get(topic) : null;
    if (hn) {
      trends.set(rec.id, trendFromWeekly(label, hn));
      continue;
    }

    // Fallback: week-over-week from our own ingested signals on this topic.
    const timestamps = localItems
      .filter((i) => topic === null || i.text.includes(topic))
      .map((i) => i.ts);
    trends.set(rec.id, trendFromWeekly(label, bucketWeekTrend(timestamps)));
  }

  return trends;
}

export async function listRecommendations(clientId: string, options: ListRecommendationsOptions = {}) {
  const { status, limit = 50 } = options;
  const rows = await db
    .select()
    .from(recommendations)
    .where(
      status
        ? and(eq(recommendations.clientId, clientId), eq(recommendations.status, status))
        : eq(recommendations.clientId, clientId)
    )
    .orderBy(desc(recommendations.overallScore))
    .limit(limit);

  const trends = await computeTopicTrends(clientId, rows);
  return rows.map((row) => ({ ...row, trend: trends.get(row.id) ?? null }));
}

export async function updateRecommendationStatus(
  clientId: string,
  recommendationId: string,
  status: "new" | "saved" | "dismissed"
) {
  const [row] = await db
    .update(recommendations)
    .set({ status })
    .where(and(eq(recommendations.id, recommendationId), eq(recommendations.clientId, clientId)))
    .returning();
  return row;
}
