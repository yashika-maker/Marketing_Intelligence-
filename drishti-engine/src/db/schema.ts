import {
  pgTable,
  uuid,
  text,
  integer,
  real,
  boolean,
  timestamp,
  jsonb,
  date,
  uniqueIndex,
  index,
} from "drizzle-orm/pg-core";
import { relations, sql } from "drizzle-orm";

// ---------------------------------------------------------------------------
// clients — one row per business Drishti watches. Every other table scopes
// to clientId. Real per-user auth (owner_id + session check on every route)
// is the backend/auth track's item — see src/middleware/client-scope.ts for
// where that hooks in. Until then, clientId is the scoping boundary.
// ---------------------------------------------------------------------------
export const clients = pgTable("clients", {
  id: uuid("id").primaryKey().defaultRandom(),
  domain: text("domain").notNull(),
  businessName: text("business_name").notNull(),
  tagline: text("tagline").notNull().default(""),
  industry: text("industry").notNull().default(""),
  description: text("description").notNull().default(""),
  targetAudience: text("target_audience").notNull().default(""),
  tone: jsonb("tone").$type<string[]>().notNull().default(sql`'[]'::jsonb`),
  keywords: jsonb("keywords").$type<string[]>().notNull().default(sql`'[]'::jsonb`),
  confidence: integer("confidence").notNull().default(0),
  sourcesScanned: integer("sources_scanned").notNull().default(0),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
});

export const sourceTypeValues = ["rss", "web", "x", "news"] as const;
export type SourceType = (typeof sourceTypeValues)[number];

export const sourceStatusValues = ["active", "needs_key", "paused", "error"] as const;
export type SourceStatus = (typeof sourceStatusValues)[number];

// ---------------------------------------------------------------------------
// sources — one row per adapter target for a client. Gated sources (x, news)
// carry an AES-256-GCM-encrypted API key (never plaintext, never selected
// back to a client verbatim — see src/lib/encryption.ts).
// ---------------------------------------------------------------------------
export const sources = pgTable(
  "sources",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    clientId: uuid("client_id")
      .notNull()
      .references(() => clients.id, { onDelete: "cascade" }),
    type: text("type").$type<SourceType>().notNull(),
    value: text("value").notNull(),
    gated: boolean("gated").notNull().default(false),
    encryptedApiKey: text("encrypted_api_key"),
    status: text("status").$type<SourceStatus>().notNull().default("active"),
    lastFetchedAt: timestamp("last_fetched_at", { withTimezone: true }),
    lastError: text("last_error"),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [index("sources_client_id_idx").on(table.clientId)]
);

// ---------------------------------------------------------------------------
// signals — normalized, source-agnostic ingest items. Every adapter, no
// matter the upstream shape, produces rows in this one shape. Dedupe is per
// (sourceId, externalId).
// ---------------------------------------------------------------------------
export const signals = pgTable(
  "signals",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    clientId: uuid("client_id")
      .notNull()
      .references(() => clients.id, { onDelete: "cascade" }),
    sourceId: uuid("source_id")
      .notNull()
      .references(() => sources.id, { onDelete: "cascade" }),
    externalId: text("external_id").notNull(),
    title: text("title").notNull(),
    url: text("url").notNull(),
    excerpt: text("excerpt").notNull().default(""),
    publishedAt: timestamp("published_at", { withTimezone: true }),
    fetchedAt: timestamp("fetched_at", { withTimezone: true }).notNull().defaultNow(),
    raw: jsonb("raw").$type<Record<string, unknown>>(),
  },
  (table) => [
    uniqueIndex("signals_source_external_id_idx").on(table.sourceId, table.externalId),
    index("signals_client_id_idx").on(table.clientId),
    index("signals_published_at_idx").on(table.publishedAt),
  ]
);

export const recommendationStatusValues = ["new", "saved", "dismissed"] as const;
export type RecommendationStatus = (typeof recommendationStatusValues)[number];

// ---------------------------------------------------------------------------
// recommendations — the handoff contract downstream of Drishti: headline,
// whyTrending, whyFits, sourceLinks (slide 4). sourceLinks and signalIds
// must always trace back to real ingested signals — enforced in
// src/services/scoring.ts, not just by convention.
// ---------------------------------------------------------------------------
export const recommendations = pgTable(
  "recommendations",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    clientId: uuid("client_id")
      .notNull()
      .references(() => clients.id, { onDelete: "cascade" }),
    headline: text("headline").notNull(),
    whyTrending: text("why_trending").notNull(),
    whyFits: text("why_fits").notNull(),
    // Grounded evidence checklist shown on the feed card — see services/ai/reasons.ts.
    reasons: jsonb("reasons").$type<string[]>().notNull().default(sql`'[]'::jsonb`),
    sourceLinks: jsonb("source_links").$type<string[]>().notNull().default(sql`'[]'::jsonb`),
    signalIds: jsonb("signal_ids").$type<string[]>().notNull().default(sql`'[]'::jsonb`),
    relevance: integer("relevance").notNull(),
    virality: integer("virality").notNull(),
    alignment: integer("alignment").notNull(),
    freshness: integer("freshness").notNull(),
    impact: integer("impact").notNull(),
    overallScore: real("overall_score").notNull(),
    status: text("status").$type<RecommendationStatus>().notNull().default("new"),
    generatedAt: timestamp("generated_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    index("recommendations_client_id_idx").on(table.clientId),
    index("recommendations_overall_score_idx").on(table.overallScore),
  ]
);

export const scanTriggerValues = ["scheduled", "on_demand"] as const;
export type ScanTrigger = (typeof scanTriggerValues)[number];

export const scanStatusValues = ["running", "success", "partial", "failed"] as const;
export type ScanRunStatus = (typeof scanStatusValues)[number];

// ---------------------------------------------------------------------------
// scan_runs — audit log for every scan (scheduled or on-demand). Per-source
// errors are captured individually so one flaky source never hides the rest.
// ---------------------------------------------------------------------------
export const scanRuns = pgTable(
  "scan_runs",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    clientId: uuid("client_id")
      .notNull()
      .references(() => clients.id, { onDelete: "cascade" }),
    trigger: text("trigger").$type<ScanTrigger>().notNull(),
    status: text("status").$type<ScanRunStatus>().notNull().default("running"),
    startedAt: timestamp("started_at", { withTimezone: true }).notNull().defaultNow(),
    finishedAt: timestamp("finished_at", { withTimezone: true }),
    signalsIngested: integer("signals_ingested").notNull().default(0),
    errors: jsonb("errors").$type<{ sourceId: string; message: string }[]>().notNull().default(sql`'[]'::jsonb`),
  },
  (table) => [index("scan_runs_client_id_idx").on(table.clientId)]
);

// ---------------------------------------------------------------------------
// usage_counters — per-source, per-day call counts for gated (metered)
// sources: X and News. Enforced before every gated adapter call.
// ---------------------------------------------------------------------------
export const usageCounters = pgTable(
  "usage_counters",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    sourceId: uuid("source_id")
      .notNull()
      .references(() => sources.id, { onDelete: "cascade" }),
    day: date("day").notNull(),
    count: integer("count").notNull().default(0),
  },
  (table) => [uniqueIndex("usage_counters_source_day_idx").on(table.sourceId, table.day)]
);

// ---------------------------------------------------------------------------
// Relations (for query ergonomics via db.query.*)
// ---------------------------------------------------------------------------
export const clientsRelations = relations(clients, ({ many }) => ({
  sources: many(sources),
  signals: many(signals),
  recommendations: many(recommendations),
  scanRuns: many(scanRuns),
}));

export const sourcesRelations = relations(sources, ({ one, many }) => ({
  client: one(clients, { fields: [sources.clientId], references: [clients.id] }),
  signals: many(signals),
}));

export const signalsRelations = relations(signals, ({ one }) => ({
  client: one(clients, { fields: [signals.clientId], references: [clients.id] }),
  source: one(sources, { fields: [signals.sourceId], references: [sources.id] }),
}));

export const recommendationsRelations = relations(recommendations, ({ one }) => ({
  client: one(clients, { fields: [recommendations.clientId], references: [clients.id] }),
}));

export const scanRunsRelations = relations(scanRuns, ({ one }) => ({
  client: one(clients, { fields: [scanRuns.clientId], references: [clients.id] }),
}));
