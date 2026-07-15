import Parser, { type Output, type Item } from "rss-parser";
import { createHash } from "node:crypto";
import type { SourceAdapter, NormalizedSignal, SourceRecord } from "./types.js";
import { AdapterError } from "./types.js";

const parser = new Parser({ timeout: 10_000 });

function hashId(value: string): string {
  return createHash("sha256").update(value).digest("hex").slice(0, 24);
}

function normalizeUrl(value: string): string {
  const trimmed = value.trim();
  return /^https?:\/\//i.test(trimmed) ? trimmed : `https://${trimmed}`;
}

/** Pure mapping from a parsed feed to normalized signals — split out from
 * fetchSignals so it's testable without a real network call. */
export function mapFeedToSignals(feed: Output<Item>, feedUrl: string): NormalizedSignal[] {
  return (feed.items ?? []).slice(0, 50).map((item): NormalizedSignal => {
    const url = item.link ?? feedUrl;
    const externalId = item.guid?.trim() || hashId(url + (item.title ?? ""));
    const published = item.isoDate ?? item.pubDate;

    return {
      externalId,
      title: item.title?.trim() || "(untitled)",
      url,
      excerpt: (item.contentSnippet ?? item.content ?? "").trim().slice(0, 500),
      publishedAt: published ? new Date(published) : null,
      raw: {
        creator: item.creator ?? null,
        categories: item.categories ?? [],
      },
    };
  });
}

export const rssAdapter: SourceAdapter = {
  type: "rss",
  gated: false,

  async fetchSignals(source: SourceRecord): Promise<NormalizedSignal[]> {
    const feedUrl = normalizeUrl(source.value);

    let feed: Output<Item>;
    try {
      feed = await parser.parseURL(feedUrl);
    } catch (err) {
      throw new AdapterError(
        `Failed to fetch/parse RSS feed at ${feedUrl}: ${(err as Error).message}`,
        err
      );
    }

    return mapFeedToSignals(feed, feedUrl);
  },
};
