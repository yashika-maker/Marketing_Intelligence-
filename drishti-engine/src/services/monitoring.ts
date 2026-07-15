import { eq, and, ne } from "drizzle-orm";
import { db } from "../db/client.js";
import { sources, scanRuns, type ScanTrigger } from "../db/schema.js";
import { ingestSource, RateLimitedError } from "./ingest.js";
import { MissingApiKeyError } from "../adapters/types.js";
import { runScoringForClient } from "./scoring.js";
import { logger } from "../lib/logger.js";

export interface ScanRunSummary {
  scanRunId: string;
  status: "success" | "partial" | "failed";
  sourcesScanned: number;
  signalsIngested: number;
  errors: { sourceId: string; message: string }[];
  recommendationsGenerated: number;
}

/**
 * Runs a full scan for one client: every non-paused source is fetched
 * independently, and one source's failure never stops the others — that's
 * the "a flaky source fails alone" principle, enforced here rather than
 * left to adapter authors to remember. Optionally re-scores the client's
 * recommendation feed afterward.
 */
export async function runScanForClient(
  clientId: string,
  trigger: ScanTrigger,
  options: { rescore?: boolean } = {}
): Promise<ScanRunSummary> {
  const { rescore = true } = options;

  const [scanRun] = await db
    .insert(scanRuns)
    .values({ clientId, trigger, status: "running" })
    .returning();
  if (!scanRun) throw new Error("Failed to create scan_run record");

  const clientSources = await db
    .select()
    .from(sources)
    .where(and(eq(sources.clientId, clientId), ne(sources.status, "paused")));

  let signalsIngested = 0;
  const errors: { sourceId: string; message: string }[] = [];

  for (const source of clientSources) {
    try {
      const result = await ingestSource(source);
      signalsIngested += result.inserted;
      await db
        .update(sources)
        .set({ lastFetchedAt: new Date(), lastError: null, status: "active" })
        .where(eq(sources.id, source.id));
    } catch (err) {
      const message = err instanceof Error ? err.message : String(err);
      errors.push({ sourceId: source.id, message });
      logger.warn({ sourceId: source.id, type: source.type, err }, "Source scan failed");

      const nextStatus =
        err instanceof MissingApiKeyError
          ? "needs_key"
          : err instanceof RateLimitedError
            ? "active" // transient, resolves tomorrow — don't mark as broken
            : "error";

      await db
        .update(sources)
        .set({ lastFetchedAt: new Date(), lastError: message, status: nextStatus })
        .where(eq(sources.id, source.id));
    }
  }

  const status: ScanRunSummary["status"] =
    errors.length === 0 ? "success" : errors.length === clientSources.length && clientSources.length > 0 ? "failed" : "partial";

  await db
    .update(scanRuns)
    .set({ status, finishedAt: new Date(), signalsIngested, errors })
    .where(eq(scanRuns.id, scanRun.id));

  let recommendationsGenerated = 0;
  if (rescore) {
    try {
      recommendationsGenerated = await runScoringForClient(clientId);
    } catch (err) {
      logger.error({ clientId, err }, "Scoring failed after scan");
    }
  }

  return {
    scanRunId: scanRun.id,
    status,
    sourcesScanned: clientSources.length,
    signalsIngested,
    errors,
    recommendationsGenerated,
  };
}

/** All clients that have at least one non-paused source — the scheduler's work list. */
export async function listScannableClientIds(): Promise<string[]> {
  const rows = await db
    .selectDistinct({ clientId: sources.clientId })
    .from(sources)
    .where(ne(sources.status, "paused"));
  return rows.map((r) => r.clientId);
}

export async function listScanRuns(clientId: string, limit = 20) {
  return db
    .select()
    .from(scanRuns)
    .where(eq(scanRuns.clientId, clientId))
    .orderBy(scanRuns.startedAt)
    .limit(limit);
}

// Re-exported so route handlers can validate a clientId exists without a
// separate import from services/profile.ts.
export async function clientExists(clientId: string): Promise<boolean> {
  const row = await db.query.clients.findFirst({ where: (c, { eq }) => eq(c.id, clientId) });
  return Boolean(row);
}
