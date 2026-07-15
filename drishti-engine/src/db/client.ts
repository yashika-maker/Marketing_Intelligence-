import { mkdirSync } from "node:fs";
import { PGlite } from "@electric-sql/pglite";
import { drizzle as drizzlePglite } from "drizzle-orm/pglite";
import { Pool } from "pg";
import { drizzle as drizzleNodePg, type NodePgDatabase } from "drizzle-orm/node-postgres";
import { env } from "../config/env.js";
import { logger } from "../lib/logger.js";
import * as schema from "./schema.js";

// Exported as a single NodePgDatabase-shaped type rather than a union of the
// two drivers' real types. Both PgliteDatabase and NodePgDatabase implement
// the same pg-core query-builder API (select/insert/update/delete, with the
// same chaining surface); the underlying driver types just differ in their
// QueryResult generic in a way that makes a real union type fall over on
// chained calls like `.insert().onConflictDoNothing().returning()`. The cast
// below is scoped to this one file — every other module only ever imports
// `db` and gets full, correct type-checking against this shape.
export type Db = NodePgDatabase<typeof schema>;

// DATABASE_URL decides the driver:
//   - "pglite://<path>" (or unset)  -> embedded Postgres, zero setup, great
//     for local dev and the automated smoke test in this repo.
//   - "postgres://..." / "postgresql://..." -> real Postgres, e.g. Neon.
// The schema and every query above this file are driver-agnostic, so
// switching envs is the only change needed when Neon credentials land.
function createDb(): { db: Db; kind: "pglite" | "postgres"; close: () => Promise<void> } {
  if (env.DATABASE_URL.startsWith("pglite://")) {
    const dataDir = env.DATABASE_URL.replace("pglite://", "") || "./.data/pglite";
    mkdirSync(dataDir, { recursive: true });
    logger.info({ dataDir }, "Using embedded PGlite database");
    const client = new PGlite(dataDir);
    const db = drizzlePglite(client, { schema }) as unknown as Db;
    return { db, kind: "pglite", close: () => client.close() };
  }

  if (env.DATABASE_URL.startsWith("postgres://") || env.DATABASE_URL.startsWith("postgresql://")) {
    logger.info("Using Postgres database");
    const pool = new Pool({
      connectionString: env.DATABASE_URL,
      ssl: env.DATABASE_URL.includes("sslmode=require") ? { rejectUnauthorized: true } : undefined,
    });
    const db = drizzleNodePg(pool, { schema });
    return { db, kind: "postgres", close: () => pool.end() };
  }

  throw new Error(
    `Unrecognized DATABASE_URL scheme. Expected "pglite://..." or "postgres(ql)://...", got: ${env.DATABASE_URL}`
  );
}

export const { db, kind: dbKind, close: closeDb } = createDb();
