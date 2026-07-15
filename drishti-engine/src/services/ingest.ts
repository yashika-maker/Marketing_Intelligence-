import { eq } from "drizzle-orm";
import { db } from "../db/client.js";
import { signals, usageCounters } from "../db/schema.js";
import { getAdapter } from "../adapters/registry.js";
import { MissingApiKeyError } from "../adapters/types.js";
import type { SourceRecord } from "../adapters/types.js";
import { env } from "../config/env.js";

export class RateLimitedError extends Error {
  constructor(sourceId: string, limit: number) {
    super(`Daily quota (${limit}) exceeded for gated source ${sourceId}`);
    this.name = "RateLimitedError";
  }
}

function todayBucket(): string {
  return new Date().toISOString().slice(0, 10);
}

/**
 * Enforces the per-source daily quota for gated (metered) sources. Must run
 * BEFORE the adapter makes its network call — quota is spent on attempted
 * calls, not just successful ones, matching how the real provider APIs
 * meter usage.
 */
async function checkAndIncrementGatedUsage(sourceId: string): Promise<void> {
  const day = todayBucket();

  const existing = await db.query.usageCounters.findFirst({
    where: (uc, { and, eq }) => and(eq(uc.sourceId, sourceId), eq(uc.day, day)),
  });

  const currentCount = existing?.count ?? 0;
  if (currentCount >= env.GATED_SOURCE_DAILY_LIMIT) {
    throw new RateLimitedError(sourceId, env.GATED_SOURCE_DAILY_LIMIT);
  }

  if (existing) {
    await db
      .update(usageCounters)
      .set({ count: currentCount + 1 })
      .where(eq(usageCounters.id, existing.id));
  } else {
    await db.insert(usageCounters).values({ sourceId, day, count: 1 });
  }
}

export interface IngestResult {
  fetched: number;
  inserted: number;
}

/**
 * Runs one source's adapter, normalizes the results, and stores new signals
 * (deduped by sourceId+externalId). Throws on any failure — callers (the
 * monitoring service) are responsible for isolating one source's failure
 * from the rest of a client's scan.
 */
export async function ingestSource(source: SourceRecord): Promise<IngestResult> {
  const adapter = getAdapter(source.type);

  if (adapter.gated) {
    if (!source.encryptedApiKey) throw new MissingApiKeyError(source.type);
    await checkAndIncrementGatedUsage(source.id);
  }

  const fetched = await adapter.fetchSignals(source);
  if (fetched.length === 0) {
    return { fetched: 0, inserted: 0 };
  }

  const rows = fetched.map((signal) => ({
    clientId: source.clientId,
    sourceId: source.id,
    externalId: signal.externalId,
    title: signal.title,
    url: signal.url,
    excerpt: signal.excerpt,
    publishedAt: signal.publishedAt,
    raw: signal.raw,
  }));

  const insertedRows = await db
    .insert(signals)
    .values(rows)
    .onConflictDoNothing({ target: [signals.sourceId, signals.externalId] })
    .returning({ id: signals.id });

  return { fetched: fetched.length, inserted: insertedRows.length };
}
