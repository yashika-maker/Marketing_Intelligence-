import type { ScanResult } from "../scan.js";

export interface GeneratedProfile {
  businessName: string;
  tagline: string;
  industry: string;
  description: string;
  targetAudience: string;
  tone: string[];
  keywords: string[];
  confidence: number; // 0-100
}

export interface SignalForScoring {
  id: string;
  title: string;
  url: string;
  excerpt: string;
  publishedAt: string | null; // ISO string
  sourceType: string;
  // Real engagement metrics carried through from the ingested signal's `raw`
  // (e.g. Hacker News points/comments). Optional — not every source has them.
  metrics?: { points?: number; comments?: number } | null;
}

export interface ClientProfileForScoring {
  businessName: string;
  industry: string;
  description: string;
  targetAudience: string;
  tone: string[];
  keywords: string[];
}

export interface ScoredRecommendation {
  headline: string;
  whyTrending: string;
  whyFits: string;
  // Concrete, per-signal evidence checklist — every item derived from real
  // ingested data (keyword hits, engagement metrics, freshness, provenance),
  // never fabricated. Rendered as the "why we recommended this" checklist.
  reasons: string[];
  sourceLinks: string[];
  signalIds: string[];
  relevance: number;
  virality: number;
  alignment: number;
  freshness: number;
  impact: number;
  overallScore: number;
}

export interface AIProvider {
  readonly name: string;
  generateClientProfile(scan: ScanResult): Promise<GeneratedProfile>;
  scoreSignals(
    profile: ClientProfileForScoring,
    signals: SignalForScoring[]
  ): Promise<ScoredRecommendation[]>;
}

export class AIGenerationError extends Error {
  constructor(
    message: string,
    readonly cause?: unknown
  ) {
    super(message);
    this.name = "AIGenerationError";
  }
}
