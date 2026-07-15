/**
 * End-to-end smoke test of the Drishti engine, runnable with ZERO API keys.
 *
 *   npm run smoke
 *
 * It spins up a throwaway embedded Postgres (PGlite), creates a demo client,
 * attaches one source of every type, runs a full scan (ingest -> profile-based
 * scoring -> recommendations), and prints the resulting feed. The gated types
 * (x, news) use the free keyless demo adapters (Hacker News / Google News),
 * and AI scoring uses the deterministic mock provider — so this proves the
 * whole pipeline works offline and unpaid. Live fetches are attempted first;
 * if the network is unavailable the demo adapters fall back to fixtures, so
 * this script always completes.
 */

// Env must be set BEFORE importing anything that reads it (config/env.ts
// parses process.env at module load). A unique DB dir keeps runs isolated.
const smokeDir = `./.data/smoke-${Date.now()}`;
process.env.NODE_ENV ??= "development";
process.env.DATABASE_URL = `pglite://${smokeDir}`;
process.env.ENABLE_SCHEDULER = "false";
process.env.DEMO_SOURCES ??= "true";
process.env.LOG_LEVEL ??= "warn";

const { rm } = await import("node:fs/promises");
const { runMigrations } = await import("../src/db/run-migrations.js");
const { db, closeDb } = await import("../src/db/client.js");
const { sources } = await import("../src/db/schema.js");
const { createClient } = await import("../src/services/profile.js");
const { runScanForClient } = await import("../src/services/monitoring.js");
const { listRecommendations } = await import("../src/services/scoring.js");

const line = (c = "-") => console.log(c.repeat(64));

async function main() {
  line("=");
  console.log("Drishti engine — end-to-end smoke test (no API keys)");
  line("=");

  await runMigrations();

  const client = await createClient({
    domain: "duolingo.com",
    businessName: "Duolingo",
    tagline: "Free language education for the world",
    industry: "Education",
    description:
      "Duolingo is a language-learning platform offering gamified courses, " +
      "daily streaks, and bite-sized lessons across dozens of languages.",
    targetAudience: "Learners studying a new language online",
    tone: ["Encouraging", "Playful"],
    keywords: ["language", "learning", "courses", "lessons", "streak", "edtech"],
    confidence: 82,
    sourcesScanned: 1,
  });
  console.log(`\n✓ Client created: ${client.businessName} (${client.id})`);

  const seeded = await db
    .insert(sources)
    .values([
      { clientId: client.id, type: "x", value: "language learning", gated: false, status: "active" },
      { clientId: client.id, type: "news", value: "edtech funding", gated: false, status: "active" },
      { clientId: client.id, type: "rss", value: "https://hnrss.org/frontpage", gated: false, status: "active" },
    ])
    .returning({ id: sources.id, type: sources.type, value: sources.value });
  console.log(`✓ Sources attached: ${seeded.map((s) => s.type).join(", ")}`);

  console.log("\nRunning scan (ingest → score → recommend)…");
  const summary = await runScanForClient(client.id, "on_demand");

  line();
  console.log("SCAN SUMMARY");
  line();
  console.log(`status:                 ${summary.status}`);
  console.log(`sources scanned:        ${summary.sourcesScanned}`);
  console.log(`signals ingested:       ${summary.signalsIngested}`);
  console.log(`recommendations made:   ${summary.recommendationsGenerated}`);
  if (summary.errors.length) {
    console.log(`per-source errors:      ${summary.errors.length}`);
    for (const e of summary.errors) console.log(`   • ${e.message}`);
  }

  const recs = await listRecommendations(client.id);
  line();
  console.log(`RECOMMENDATION FEED (${recs.length})`);
  line();
  for (const [i, r] of recs.slice(0, 8).entries()) {
    console.log(`\n${i + 1}. ${r.headline}`);
    console.log(`   score ${r.overallScore}  · rel ${r.relevance} · vir ${r.virality} · align ${r.alignment} · fresh ${r.freshness} · impact ${r.impact}`);
    console.log(`   why trending: ${r.whyTrending}`);
    console.log(`   why it fits:  ${r.whyFits}`);
    console.log(`   source:       ${r.sourceLinks[0] ?? "(none)"}`);
  }

  line("=");
  const ok = summary.sourcesScanned > 0 && summary.signalsIngested > 0 && recs.length > 0;
  console.log(ok ? "✓ SMOKE TEST PASSED — full pipeline produced a feed." : "✗ SMOKE TEST FAILED — no feed produced.");
  line("=");

  await closeDb();
  await rm(smokeDir, { recursive: true, force: true });
  process.exit(ok ? 0 : 1);
}

main().catch(async (err) => {
  console.error("\n✗ Smoke test crashed:", err);
  try {
    await closeDb();
    await rm(smokeDir, { recursive: true, force: true });
  } catch {
    /* best effort */
  }
  process.exit(1);
});
