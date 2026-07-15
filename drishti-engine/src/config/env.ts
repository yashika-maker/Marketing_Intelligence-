import "dotenv/config";
import { z } from "zod";

const envSchema = z.object({
  NODE_ENV: z.enum(["development", "test", "production"]).default("development"),
  PORT: z.coerce.number().int().positive().default(4000),
  LOG_LEVEL: z.enum(["fatal", "error", "warn", "info", "debug", "trace"]).default("info"),

  DATABASE_URL: z.string().default("pglite://./.data/pglite"),

  ENCRYPTION_KEY: z
    .string()
    .regex(/^[0-9a-fA-F]{64}$/, "ENCRYPTION_KEY must be a 64-char hex string (32 bytes)")
    .optional(),

  ANTHROPIC_API_KEY: z.string().optional(),
  ANTHROPIC_MODEL: z.string().default("claude-sonnet-4-5"),

  // Demo mode for gated sources. When true (the default), the X and News
  // source types are served by keyless, free adapters — Hacker News (Algolia)
  // and Google News RSS — instead of the paid X API v2 / NewsAPI.org. This
  // makes the whole pipeline runnable with zero API keys. Set to "false" to
  // use the real metered providers (which then require a stored API key).
  DEMO_SOURCES: z
    .enum(["true", "false"])
    .default("true")
    .transform((v) => v === "true"),

  ENABLE_SCHEDULER: z.coerce.boolean().default(true),
  SCAN_CRON: z.string().default("0 */6 * * *"),

  GATED_SOURCE_DAILY_LIMIT: z.coerce.number().int().positive().default(50),
});

const parsed = envSchema.safeParse(process.env);

if (!parsed.success) {
  console.error("Invalid environment configuration:");
  console.error(parsed.error.flatten().fieldErrors);
  process.exit(1);
}

export const env = parsed.data;

export const isProduction = env.NODE_ENV === "production";
export const isTest = env.NODE_ENV === "test";
export const usingMockAI = !env.ANTHROPIC_API_KEY;

// When true, gated source types (x, news) use free keyless demo adapters
// instead of the paid providers. See DEMO_SOURCES above.
export const usingDemoSources = env.DEMO_SOURCES;
