import { env } from "./config/env.js";
import { logger } from "./lib/logger.js";
import { runMigrations } from "./db/run-migrations.js";
import { closeDb } from "./db/client.js";
import { createApp } from "./app.js";
import { startScheduler, stopScheduler } from "./services/scheduler.js";

async function main() {
  // Auto-migrate on boot. Convenient for local/dev and for the embedded
  // PGlite path used in this repo's tests. For a real production deploy
  // against Neon, most teams prefer running `npm run db:migrate` as an
  // explicit deploy step instead of on every boot — swap this out when
  // that pipeline exists.
  await runMigrations();

  const app = createApp();
  const server = app.listen(env.PORT, () => {
    logger.info({ port: env.PORT, env: env.NODE_ENV }, "Drishti engine listening");
  });

  startScheduler();

  const shutdown = async (signal: string) => {
    logger.info({ signal }, "Shutting down");
    stopScheduler();
    server.close(async () => {
      await closeDb();
      process.exit(0);
    });
  };

  process.on("SIGINT", () => void shutdown("SIGINT"));
  process.on("SIGTERM", () => void shutdown("SIGTERM"));
}

main().catch((err) => {
  logger.error({ err }, "Fatal error during startup");
  process.exit(1);
});
