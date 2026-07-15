import type { SourceAdapter, NormalizedSignal, SourceRecord } from "./types.js";
import { AdapterError, MissingApiKeyError } from "./types.js";
import { decryptSecret } from "../lib/encryption.js";

// X (Twitter) API v2 recent search. Gated + metered — see
// src/services/ingest.ts for the quota check that runs before this is ever
// called. NOTE: this is implemented to the documented API v2 contract but
// has not been exercised against a live token in this environment (no key
// was available at build time). Verify against a real bearer token before
// relying on it in production.
const SEARCH_ENDPOINT = "https://api.twitter.com/2/tweets/search/recent";
const FETCH_TIMEOUT_MS = 10_000;

interface XApiResponse {
  data?: {
    id: string;
    text: string;
    created_at?: string;
    author_id?: string;
  }[];
  errors?: { message: string }[];
}

export const xAdapter: SourceAdapter = {
  type: "x",
  gated: true,

  async fetchSignals(source: SourceRecord): Promise<NormalizedSignal[]> {
    if (!source.encryptedApiKey) throw new MissingApiKeyError("x");
    const bearerToken = decryptSecret(source.encryptedApiKey);

    const query = source.value.trim();
    const url = new URL(SEARCH_ENDPOINT);
    url.searchParams.set("query", query);
    url.searchParams.set("max_results", "25");
    url.searchParams.set("tweet.fields", "created_at,public_metrics,author_id");

    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), FETCH_TIMEOUT_MS);

    try {
      const res = await fetch(url, {
        headers: { Authorization: `Bearer ${bearerToken}` },
        signal: controller.signal,
      });

      if (res.status === 401 || res.status === 403) {
        throw new Error("X API rejected the credentials — check the stored key.");
      }
      if (res.status === 429) {
        throw new Error("X API rate limit hit (429).");
      }
      if (!res.ok) throw new Error(`HTTP ${res.status}`);

      const data = (await res.json()) as XApiResponse;
      if (data.errors?.length) {
        throw new Error(data.errors.map((e) => e.message).join("; "));
      }

      return (data.data ?? []).map((tweet): NormalizedSignal => ({
        externalId: tweet.id,
        title: tweet.text.slice(0, 120),
        url: `https://x.com/i/web/status/${tweet.id}`,
        excerpt: tweet.text,
        publishedAt: tweet.created_at ? new Date(tweet.created_at) : null,
        raw: { authorId: tweet.author_id ?? null },
      }));
    } catch (err) {
      throw new AdapterError(`X adapter failed for query "${query}": ${(err as Error).message}`, err);
    } finally {
      clearTimeout(timeout);
    }
  },
};
