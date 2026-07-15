import type { SourceType } from "../db/schema.js";

/** What every adapter produces, regardless of upstream shape. */
export interface NormalizedSignal {
  externalId: string;
  title: string;
  url: string;
  excerpt: string;
  publishedAt: Date | null;
  raw: Record<string, unknown>;
}

/** The subset of a `sources` row an adapter needs. Structurally compatible
 * with the Drizzle-inferred row type — pass DB rows straight in. */
export interface SourceRecord {
  id: string;
  clientId: string;
  type: SourceType;
  value: string;
  gated: boolean;
  encryptedApiKey: string | null;
}

export interface SourceAdapter {
  type: SourceType;
  gated: boolean;
  fetchSignals(source: SourceRecord): Promise<NormalizedSignal[]>;
}

export class AdapterError extends Error {
  constructor(
    message: string,
    readonly cause?: unknown
  ) {
    super(message);
    this.name = "AdapterError";
  }
}

export class MissingApiKeyError extends AdapterError {
  constructor(sourceType: SourceType) {
    super(`Source type "${sourceType}" is gated and requires an API key.`);
    this.name = "MissingApiKeyError";
  }
}
