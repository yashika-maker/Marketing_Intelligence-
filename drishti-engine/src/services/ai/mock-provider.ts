import type { ScanResult } from "../scan.js";
import type {
  AIProvider,
  GeneratedProfile,
  ClientProfileForScoring,
  SignalForScoring,
  ScoredRecommendation,
} from "./types.js";
import { buildReasons } from "./reasons.js";

// Deterministic, content-derived AI stand-in — no network calls, no API key.
// It doesn't call a model, but it doesn't fabricate from nothing either:
// profile fields come from actually parsing the scanned page, and
// recommendation scores come from actual keyword/recency overlap against
// the ingested signals. This keeps the pipeline (scan -> profile -> score ->
// recommend) fully exercisable and demoable before ANTHROPIC_API_KEY exists,
// and gives ClaudeAIProvider something honest to be compared against.

const STOPWORDS = new Set([
  "the", "and", "for", "are", "but", "not", "you", "your", "with", "this",
  "that", "from", "have", "will", "our", "their", "they", "them", "who",
  "what", "when", "where", "why", "how", "can", "all", "more", "into",
  "about", "than", "then", "over", "also", "just", "was", "were", "has",
  "had", "its", "it's", "get", "out", "use", "using", "we're", "we'll",
]);

const INDUSTRY_KEYWORDS: Record<string, string[]> = {
  "E-commerce & Retail": ["shop", "cart", "checkout", "shipping", "product", "store", "retail"],
  "SaaS & Technology": ["software", "platform", "api", "cloud", "subscription", "dashboard", "integration"],
  "Health & Wellness": ["health", "wellness", "medical", "clinic", "therapy", "fitness", "care"],
  "Finance & Fintech": ["finance", "banking", "payment", "invest", "loan", "insurance", "fintech"],
  Education: ["course", "learn", "student", "school", "university", "curriculum", "education"],
  "Hospitality & Travel": ["hotel", "travel", "booking", "flight", "vacation", "trip", "stay"],
  "Professional Services": ["consulting", "agency", "services", "clients", "solutions", "advisory"],
};

const INDUSTRY_AUDIENCE: Record<string, string> = {
  "E-commerce & Retail": "Online shoppers comparing products before purchase",
  "SaaS & Technology": "Product and engineering teams evaluating new tools",
  "Health & Wellness": "Individuals researching care or wellness options",
  "Finance & Fintech": "Consumers and businesses managing money digitally",
  Education: "Learners and institutions evaluating educational resources",
  "Hospitality & Travel": "Travelers planning trips and comparing stays",
  "Professional Services": "Business decision-makers sourcing external expertise",
  "General Business": "Prospective customers researching before they buy",
};

const INDUSTRY_TONE: Record<string, string[]> = {
  "E-commerce & Retail": ["Friendly", "Bold"],
  "SaaS & Technology": ["Professional", "Data-driven"],
  "Health & Wellness": ["Warm", "Trustworthy"],
  "Finance & Fintech": ["Authoritative", "Professional"],
  Education: ["Encouraging", "Clear"],
  "Hospitality & Travel": ["Warm", "Inviting"],
  "Professional Services": ["Authoritative", "Polished"],
  "General Business": ["Professional", "Clear"],
};

function tokenize(text: string): string[] {
  return text
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, " ")
    .split(/\s+/)
    .filter((w) => w.length >= 4 && !STOPWORDS.has(w));
}

function detectIndustry(text: string): string {
  const lower = text.toLowerCase();
  let best = "General Business";
  let bestScore = 0;
  for (const [industry, keywords] of Object.entries(INDUSTRY_KEYWORDS)) {
    const score = keywords.reduce((sum, kw) => sum + (lower.includes(kw) ? 1 : 0), 0);
    if (score > bestScore) {
      bestScore = score;
      best = industry;
    }
  }
  return best;
}

function topKeywords(text: string, count: number): string[] {
  const freq = new Map<string, number>();
  for (const word of tokenize(text)) {
    freq.set(word, (freq.get(word) ?? 0) + 1);
  }
  return [...freq.entries()]
    .sort((a, b) => b[1] - a[1])
    .slice(0, count)
    .map(([word]) => word);
}

function toTitleCase(value: string): string {
  return value
    .split(" ")
    .filter(Boolean)
    .map((w) => w[0]?.toUpperCase() + w.slice(1))
    .join(" ");
}

export const mockAIProvider: AIProvider = {
  name: "mock",

  async generateClientProfile(scan: ScanResult): Promise<GeneratedProfile> {
    const combinedText = [scan.title, scan.metaDescription, ...scan.headings, scan.bodyText].join(" ");
    const industry = detectIndustry(combinedText);
    const keywords = topKeywords(combinedText, 6);
    const tone = INDUSTRY_TONE[industry] ?? INDUSTRY_TONE["General Business"]!;
    const targetAudience = INDUSTRY_AUDIENCE[industry] ?? INDUSTRY_AUDIENCE["General Business"]!;

    const businessName = toTitleCase(
      scan.title.split(/[-|:]/)[0]?.trim() || new URL(scan.url).hostname.replace(/^www\./, "")
    );

    const description =
      scan.metaDescription ||
      `${businessName} operates in ${industry.toLowerCase()}${
        keywords.length ? `, with a focus on ${keywords.slice(0, 2).join(" and ")}` : ""
      }. This summary was generated from the site's public content and can be edited before it drives recommendations.`;

    // Confidence is grounded in how much usable content the scan actually
    // found, not a random number — more headings/meta/body -> higher.
    const confidence = Math.min(
      95,
      40 +
        Math.min(scan.headings.length * 5, 25) +
        (scan.bodyText.length > 1000 ? 20 : scan.bodyText.length > 200 ? 10 : 0) +
        (scan.metaDescription ? 10 : 0)
    );

    return {
      businessName,
      tagline: scan.headings[0] || `${businessName} — ${industry}`,
      industry,
      description: description.slice(0, 600),
      targetAudience,
      tone,
      keywords: keywords.length ? keywords : ["growth", "customers"],
      confidence,
    };
  },

  async scoreSignals(
    profile: ClientProfileForScoring,
    signals: SignalForScoring[]
  ): Promise<ScoredRecommendation[]> {
    const profileText = [profile.industry, profile.description, ...profile.keywords, ...profile.tone]
      .join(" ")
      .toLowerCase();
    const profileKeywords = profile.keywords.map((k) => k.toLowerCase());

    const scored = signals.map((signal) => {
      const signalText = `${signal.title} ${signal.excerpt}`.toLowerCase();

      const keywordHits = profileKeywords.filter((kw) => signalText.includes(kw)).length;
      const relevance = profileKeywords.length
        ? Math.round((keywordHits / profileKeywords.length) * 100)
        : 30;

      const alignmentHits = tokenize(profileText).filter((w) => signalText.includes(w)).length;
      const alignment = Math.min(100, 20 + alignmentHits * 8);

      const ageDays = signal.publishedAt
        ? (Date.now() - new Date(signal.publishedAt).getTime()) / 86_400_000
        : 7;
      const freshness = Math.max(10, Math.round(100 - Math.min(100, ageDays * 6)));

      const virality = Math.min(
        100,
        30 +
          (signal.excerpt.length > 200 ? 15 : 0) +
          (/\b(launch|raises|record|breaking|first|report)\b/i.test(signalText) ? 25 : 0) +
          keywordHits * 5
      );

      const impact = Math.round((relevance + alignment) / 2);

      const overallScore =
        relevance * 0.3 + virality * 0.15 + alignment * 0.25 + freshness * 0.15 + impact * 0.15;

      return { signal, relevance, virality, alignment, freshness, impact, overallScore };
    });

    scored.sort((a, b) => b.overallScore - a.overallScore);

    return scored.slice(0, 10).map(
      ({ signal, relevance, virality, alignment, freshness, impact, overallScore }): ScoredRecommendation => {
        const signalText = `${signal.title} ${signal.excerpt}`.toLowerCase();
        const matchedKeywords = profile.keywords.filter(
          (k) => k.trim().length > 0 && signalText.includes(k.toLowerCase())
        );

        // whyFits now names the actual overlap instead of a generic phrase.
        const whyFits = matchedKeywords.length
          ? `Directly matches your tracked ${matchedKeywords.length > 1 ? "keywords" : "keyword"} ` +
            `${matchedKeywords.slice(0, 2).map((k) => `“${k}”`).join(" and ")} in ${profile.industry}.`
          : `Related to your ${profile.industry} focus through overlapping topics in the signal.`;

        return {
          headline: signal.title,
          whyTrending:
            freshness > 70
              ? `Published recently and gaining traction — freshness score ${freshness}/100.`
              : `Still relevant based on content signals, though not brand new — freshness score ${freshness}/100.`,
          whyFits,
          reasons: buildReasons({ profile, signal, freshness }),
          sourceLinks: [signal.url],
          signalIds: [signal.id],
          relevance,
          virality,
          alignment,
          freshness,
          impact,
          overallScore: Math.round(overallScore * 10) / 10,
        };
      }
    );
  },
};
