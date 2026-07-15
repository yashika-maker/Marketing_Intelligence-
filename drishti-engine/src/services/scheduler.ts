import cron from "node-cron";
import { env } from "../config/env.js";
import { logger } from "../lib/logger.js";
import { listScannableClientIds, runScanForClient } from "./monitoring.js";

let task: ReturnType<typeof cron.schedule> | null = null;

async function runScheduledSweep(): Promise<void> {
  const clientIds = await listScannableClientIds();
  logger.info({ clients: clientIds.length }, "Scheduled sweep starting");

  // Sequential on purpose: keeps load predictable and per-client errors
  // fully isolated from each other, at the cost of throughput. Fine at the
  // scale of a single client's internship demo; the natural next step for
  // real scale is a small concurrency limiter (e.g. p-limit) here, not a
  // rewrite of runScanForClient itself.
  for (const clientId of clientIds) {
    try {
      const summary = await runScanForClient(clientId, "scheduled");
      logger.info({ clientId, ...summary }, "Scheduled scan complete");
    } catch (err) {
      logger.error({ clientId, err }, "Scheduled scan failed for client");
    }
  }
}

export function startScheduler(): void {
  if (!env.ENABLE_SCHEDULER) {
    logger.info("Scheduler disabled (ENABLE_SCHEDULER=false)");
    return;
  }
  if (task) return;

  task = cron.schedule(env.SCAN_CRON, () => {
    void runScheduledSweep();
  });

  logger.info({ cron: env.SCAN_CRON }, "Scheduler started");
}

export function stopScheduler(): void {
  task?.stop();
  task = null;
}

/** Exposed for the on-demand "scan all clients now" path and for tests. */
export { runScheduledSweep };
