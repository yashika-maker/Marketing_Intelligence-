import { defineConfig } from "drizzle-kit";

// drizzle-kit only needs the schema to *generate* SQL migrations — it doesn't
// need a live DB connection for `db:generate`, so this stays simple and
// doesn't depend on env.ts / PGlite vs Postgres driver selection.
export default defineConfig({
  schema: "./src/db/schema.ts",
  out: "./src/db/migrations",
  dialect: "postgresql",
  dbCredentials: {
    url: process.env.DATABASE_URL?.startsWith("postgres")
      ? process.env.DATABASE_URL
      : "postgres://placeholder/placeholder",
  },
});
