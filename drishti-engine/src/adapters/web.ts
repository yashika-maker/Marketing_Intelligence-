import * as cheerio from "cheerio";
import { createHash } from "node:crypto";
import type { SourceAdapter, NormalizedSignal, SourceRecord } from "./types.js";
import { AdapterError } from "./types.js";

const USER_AGENT = "DrishtiBot/1.0 (+https://layerforge.example/bot; MarketSutra intelligence layer)";
const FETCH_TIMEOUT_MS = 10_000;
const MAX_BYTES = 2_000_000;

function normalizeUrl(value: string): string {
  const trimmed = value.trim();
  return /^https?:\/\//i.test(trimmed) ? trimmed : `https://${trimmed}`;
}

/**
 * v1: single-page snapshot. Fetches one page and emits one signal
 * representing its current content, deduped by a hash of title+excerpt so a
 * scheduled re-scan only produces a new signal when the page actually
 * changes. Multi-post crawling (following a blog's article links) is a
 * documented extension point, not implemented here — see registry.ts.
 */
export const webAdapter: SourceAdapter = {
  type: "web",
  gated: false,

  async fetchSignals(source: SourceRecord): Promise<NormalizedSignal[]> {
    const pageUrl = normalizeUrl(source.value);
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), FETCH_TIMEOUT_MS);

    try {
      const res = await fetch(pageUrl, {
        headers: { "User-Agent": USER_AGENT, Accept: "text/html" },
        signal: controller.signal,
        redirect: "follow",
      });
      if (!res.ok) {
        throw new Error(`HTTP ${res.status}`);
      }

      const buffer = await res.arrayBuffer();
      if (buffer.byteLength > MAX_BYTES) {
        throw new Error(`Response too large (${buffer.byteLength} bytes, limit ${MAX_BYTES})`);
      }

      const html = Buffer.from(buffer).toString("utf8");
      const $ = cheerio.load(html);
      $("script, style, noscript, nav, footer").remove();

      const title = $("title").first().text().trim() || pageUrl;
      const metaDescription = $('meta[name="description"]').attr("content")?.trim() ?? "";
      const bodyText = $("body").text().replace(/\s+/g, " ").trim();
      const excerpt = (metaDescription || bodyText).slice(0, 500);
      const contentHash = createHash("sha256").update(`${title}|${excerpt}`).digest("hex").slice(0, 24);

      return [
        {
          externalId: contentHash,
          title,
          url: pageUrl,
          excerpt,
          publishedAt: new Date(),
          raw: { metaDescription },
        },
      ];
    } catch (err) {
      throw new AdapterError(
        `Failed to fetch/parse page at ${pageUrl}: ${(err as Error).message}`,
        err
      );
    } finally {
      clearTimeout(timeout);
    }
  },
};
