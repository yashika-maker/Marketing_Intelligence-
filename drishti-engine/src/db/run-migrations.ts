import { fileURLToPath } from "node:url";
import { db, dbKind } from "./client.js";
import { logger } from "../lib/logger.js";

// Migration SQL files live under src/db/migrations and are read as plain
// files at runtime — they're never compiled. This module sits at
// <root>/src/db/run-migrations.ts in dev (via tsx) and at
// <root>/dist/db/run-migrations.js after `tsc` builds it; both are exactly
// one directory below their respective root (src/ or dist/), so going up
// two levels from this file and back into src/db/migrations resolves
// correctly from either location without a build step that copies files.
const MIGRATIONS_FOLDER = new URL("../../src/db/migrations", import.meta.url).pathname;

export async function runMigrations(): Promise<void> {
  if (dbKind === "pglite") {
    const { migrate } = await import("drizzle-orm/pglite/migrator");
    await migrate(db as Parameters<typeof migrate>[0], { migrationsFolder: MIGRATIONS_FOLDER });
  } else {
    const { migrate } = await import("drizzle-orm/node-postgres/migrator");
    await migrate(db as Parameters<typeof migrate>[0], { migrationsFolder: MIGRATIONS_FOLDER });
  }
  logger.info({ dbKind }, "Database migrations applied");
}

// Allow running directly: `npm run db:migrate`
const isMain = process.argv[1] === fileURLToPath(import.meta.url);
if (isMain) {
  runMigrations()
    .then(() => process.exit(0))
    .catch((err) => {
      logger.error({ err }, "Migration failed");
      process.exit(1);
    });
}
