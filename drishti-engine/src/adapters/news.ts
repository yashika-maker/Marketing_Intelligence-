import { createHash } from "node:crypto";
import type { SourceAdapter, NormalizedSignal, SourceRecord } from "./types.js";
import { AdapterError, MissingApiKeyError } from "./types.js";
import { decryptSecret } from "../lib/encryption.js";

// NewsAPI.org "everything" search. Gated + metered — see
// src/services/ingest.ts for the quota check that runs before this is ever
// called. NOTE: implemented to the documented API contract but not
// exercised against a live key in this environment. Verify before
// production use, and swap the endpoint if the team picks a different
// news provider — this is one adapter behind the same registry, so that's
// a contained change.
const NEWS_ENDPOINT = "https://newsapi.org/v2/everything";
const FETCH_TIMEOUT_MS = 10_000;

interface NewsApiResponse {
  status: string;
  message?: string;
  articles?: {
    url: string;
    title: string;
    description?: string | null;
    publishedAt?: string;
    source?: { name?: string };
    author?: string | null;
  }[];
}

function hashId(value: string): string {
  return createHash("sha256").update(value).digest("hex").slice(0, 24);
}

export const newsAdapter: SourceAdapter = {
  type: "news",
  gated: true,

  async fetchSignals(source: SourceRecord): Promise<NormalizedSignal[]> {
    if (!source.encryptedApiKey) throw new MissingApiKeyError("news");
    const apiKey = decryptSecret(source.encryptedApiKey);

    const query = source.value.trim();
    const url = new URL(NEWS_ENDPOINT);
    url.searchParams.set("q", query);
    url.searchParams.set("sortBy", "publishedAt");
    url.searchParams.set("pageSize", "25");
    url.searchParams.set("language", "en");

    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), FETCH_TIMEOUT_MS);

    try {
      const res = await fetch(url, {
        headers: { "X-Api-Key": apiKey },
        signal: controller.signal,
      });

      if (res.status === 401) throw new Error("News API rejected the credentials — check the stored key.");
      if (res.status === 429) throw new Error("News API rate limit hit (429).");
      if (!res.ok) throw new Error(`HTTP ${res.status}`);

      const data = (await res.json()) as NewsApiResponse;
      if (data.status !== "ok") {
        throw new Error(data.message ?? "News API returned a non-ok status");
      }

      return (data.articles ?? []).map((article): NormalizedSignal => ({
        externalId: hashId(article.url),
        title: article.title.trim(),
        url: article.url,
        excerpt: (article.description ?? "").trim().slice(0, 500),
        publishedAt: article.publishedAt ? new Date(article.publishedAt) : null,
        raw: { source: article.source?.name ?? null, author: article.author ?? null },
      }));
    } catch (err) {
      throw new AdapterError(`News adapter failed for query "${query}": ${(err as Error).message}`, err);
    } finally {
      clearTimeout(timeout);
    }
  },
};
