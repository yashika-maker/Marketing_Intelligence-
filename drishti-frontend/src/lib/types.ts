export interface ClientProfile {
  url: string;
  businessName: string;
  tagline: string;
  industry: string;
  description: string;
  targetAudience: string;
  tone: string[];
  keywords: string[];
  sourcesScanned: number;
  confidence: number;
}

// A client once persisted by drishti-engine — same fields as ClientProfile
// plus the server-assigned id every other API call needs.
export interface PersistedClient extends ClientProfile {
  id: string;
  domain: string;
  createdAt: string;
  updatedAt: string;
}

export type SourceType = "rss" | "web" | "x" | "news";

export interface SourceTypeConfig {
  type: SourceType;
  label: string;
  description: string;
  placeholder: string;
  gated: boolean;
}

// Summary returned by POST /clients/:id/scan-runs — the on-demand
// scan+rescore pipeline in drishti-engine's monitoring service.
export interface ScanRunSummary {
  scanRunId: string;
  status: "success" | "partial" | "failed";
  sourcesScanned: number;
  signalsIngested: number;
  errors: { sourceId: string; message: string }[];
  recommendationsGenerated: number;
}

export type RecommendationStatus = "new" | "saved" | "dismissed";

// Grounded 7-day topic-activity trend attached by the engine at read time —
// series is real signal volume by publish date, not a fabricated number.
export interface RecommendationTrend {
  label: string;
  direction: "up" | "down" | "flat" | "new";
  changePct: number | null;
  series: number[];
}

// One ranked feed card, exactly as drishti-engine persists it — headline,
// whyTrending, whyFits, sourceLinks plus the 5 sub-scores behind overallScore.
export interface Recommendation {
  id: string;
  clientId: string;
  headline: string;
  whyTrending: string;
  whyFits: string;
  // Grounded evidence checklist — each item traces to real ingested data.
  reasons: string[];
  sourceLinks: string[];
  signalIds: string[];
  relevance: number;
  virality: number;
  alignment: number;
  freshness: number;
  impact: number;
  overallScore: number;
  status: RecommendationStatus;
  generatedAt: string;
  trend?: RecommendationTrend | null;
}

// Shape returned by drishti-engine's GET/POST /clients/:id/sources — the
// encrypted key never comes back, only whether one is set.
export interface Source {
  id: string;
  clientId: string;
  type: SourceType;
  value: string;
  gated: boolean;
  hasKey: boolean;
  status: "active" | "needs_key" | "paused" | "error";
  lastFetchedAt: string | null;
  lastError: string | null;
  createdAt: string;
}
