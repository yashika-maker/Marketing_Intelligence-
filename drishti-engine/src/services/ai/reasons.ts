import type { ClientProfileForScoring, SignalForScoring } from "./types.js";

// Builds the per-recommendation evidence checklist — the "why we recommended
// this" bullets shown on each feed card. CRITICAL: every reason here is
// derived from data we actually ingested or from the client's own profile.
// Nothing is invented. If we can't back a claim with data, we don't make it.
// This is the same "verifiable, enforced in code" principle the scoring layer
// uses for sourceLinks/signalIds, applied to the human-readable rationale.

const SOURCE_LABEL: Record<string, string> = {
  x: "Hacker News (social / tech chatter)",
  news: "Google News",
  rss: "an RSS feed",
  web: "a watched web page",
};

function ageString(publishedAt: string | null): string | null {
  if (!publishedAt) return null;
  const ms = Date.now() - new Date(publishedAt).getTime();
  if (Number.isNaN(ms) || ms < 0) return null;
  const hours = Math.round(ms / 3_600_000);
  if (hours < 1) return "under an hour ago";
  if (hours < 24) return `${hours}h ago`;
  const days = Math.round(hours / 24);
  return `${days}d ago`;
}

export interface ReasonInputs {
  profile: ClientProfileForScoring;
  signal: SignalForScoring;
  freshness: number;
}

/**
 * Returns an ordered list of grounded evidence strings (strongest first),
 * capped at 5. Always returns at least provenance, so it's never empty.
 */
export function buildReasons({ profile, signal, freshness }: ReasonInputs): string[] {
  const text = `${signal.title} ${signal.excerpt}`.toLowerCase();
  const reasons: string[] = [];

  // 1. Exact matches against the client's tracked keywords — the strongest,
  //    most literal evidence of fit.
  const matchedKeywords = profile.keywords.filter(
    (k) => k.trim().length > 0 && text.includes(k.toLowerCase())
  );
  if (matchedKeywords.length) {
    const shown = matchedKeywords
      .slice(0, 3)
      .map((k) => `“${k}”`)
      .join(", ");
    reasons.push(`Matches your ${matchedKeywords.length > 1 ? "keywords" : "keyword"} ${shown}`);
  }

  // 2. Real engagement metrics we ingested (e.g. Hacker News points/comments).
  const points = typeof signal.metrics?.points === "number" ? signal.metrics.points : 0;
  const comments = typeof signal.metrics?.comments === "number" ? signal.metrics.comments : 0;
  if (points > 0 || comments > 0) {
    const parts: string[] = [];
    if (points > 0) parts.push(`${points} points`);
    if (comments > 0) parts.push(`${comments} comments`);
    reasons.push(`High engagement — ${parts.join(", ")}`);
  }

  // 3. Freshness, grounded in the signal's own publish time.
  const age = ageString(signal.publishedAt);
  if (age) {
    reasons.push(freshness >= 70 ? `Fresh — published ${age}` : `Published ${age}`);
  }

  // 4. Industry fit — only when an industry term literally appears in the text.
  const industryWords = profile.industry
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, " ")
    .split(/\s+/)
    .filter((w) => w.length >= 4);
  if (industryWords.some((w) => text.includes(w))) {
    reasons.push(`Fits your ${profile.industry} focus`);
  }

  // 5. Provenance — where the signal came from is itself verifiable evidence.
  reasons.push(`Surfaced from ${SOURCE_LABEL[signal.sourceType] ?? signal.sourceType}`);

  return reasons.slice(0, 5);
}
