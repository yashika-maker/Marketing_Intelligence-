import type { SourceAdapter } from "./types.js";
import type { SourceType } from "../db/schema.js";
import { usingDemoSources } from "../config/env.js";
import { rssAdapter } from "./rss.js";
import { webAdapter } from "./web.js";
import { xAdapter } from "./x.js";
import { newsAdapter } from "./news.js";
import { xDemoAdapter } from "./x-demo.js";
import { newsDemoAdapter } from "./news-demo.js";

// One adapter, one registry entry — per the "source-agnostic" principle.
// Adding a new provider means writing a SourceAdapter and adding one line
// here; nothing else in the ingest pipeline needs to know it exists.
//
// The gated source types (x, news) have two implementations each: the real
// paid-provider adapter, and a free keyless "demo" adapter (Hacker News /
// Google News RSS). DEMO_SOURCES (default true) picks which one is live, so
// the entire pipeline runs with zero API keys out of the box. Flip
// DEMO_SOURCES=false to use the metered providers with stored keys.
const registry: Record<SourceType, SourceAdapter> = {
  rss: rssAdapter,
  web: webAdapter,
  x: usingDemoSources ? xDemoAdapter : xAdapter,
  news: usingDemoSources ? newsDemoAdapter : newsAdapter,
};

export function getAdapter(type: SourceType): SourceAdapter {
  const adapter = registry[type];
  if (!adapter) {
    throw new Error(`No adapter registered for source type "${type}"`);
  }
  return adapter;
}

export function listAdapters(): SourceAdapter[] {
  return Object.values(registry);
}
