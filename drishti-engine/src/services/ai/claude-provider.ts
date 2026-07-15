import Anthropic from "@anthropic-ai/sdk";
import { z } from "zod";
import { env } from "../../config/env.js";
import { logger } from "../../lib/logger.js";
import type { ScanResult } from "../scan.js";
import type {
  AIProvider,
  GeneratedProfile,
  ClientProfileForScoring,
  SignalForScoring,
  ScoredRecommendation,
} from "./types.js";
import { AIGenerationError } from "./types.js";
import { buildReasons } from "./reasons.js";

const generatedProfileSchema = z.object({
  businessName: z.string().min(1),
  tagline: z.string().min(1),
  industry: z.string().min(1),
  description: z.string().min(1),
  targetAudience: z.string().min(1),
  tone: z.array(z.string()).min(1).max(6),
  keywords: z.array(z.string()).min(1).max(10),
  confidence: z.number().min(0).max(100),
});

const scoredRecommendationSchema = z.object({
  headline: z.string().min(1),
  whyTrending: z.string().min(1),
  whyFits: z.string().min(1),
  signalIds: z.array(z.string()).min(1),
  relevance: z.number().min(0).max(100),
  virality: z.number().min(0).max(100),
  alignment: z.number().min(0).max(100),
  freshness: z.number().min(0).max(100),
  impact: z.number().min(0).max(100),
});

const scoredRecommendationsResponseSchema = z.object({
  recommendations: z.array(scoredRecommendationSchema),
});

const PROFILE_TOOL_NAME = "submit_client_profile";
const SCORING_TOOL_NAME = "submit_recommendations";

function buildClient(): Anthropic {
  if (!env.ANTHROPIC_API_KEY) {
    throw new AIGenerationError("ANTHROPIC_API_KEY is not set; ClaudeAIProvider cannot be used.");
  }
  return new Anthropic({ apiKey: env.ANTHROPIC_API_KEY });
}

function extractToolInput(message: Anthropic.Message, toolName: string): unknown {
  const block = message.content.find(
    (b): b is Anthropic.ToolUseBlock => b.type === "tool_use" && b.name === toolName
  );
  if (!block) {
    throw new AIGenerationError(`Claude did not return the expected "${toolName}" tool call.`);
  }
  return block.input;
}

export const claudeAIProvider: AIProvider = {
  name: "claude",

  async generateClientProfile(scan: ScanResult): Promise<GeneratedProfile> {
    const client = buildClient();

    let message: Anthropic.Message;
    try {
      message = await client.messages.create({
        model: env.ANTHROPIC_MODEL,
        max_tokens: 1024,
        system:
          "You are Drishti, the market-intelligence layer of MarketSutra. Given raw content " +
          "scanned from a business's website, produce a concise, accurate client profile. " +
          "Base every field strictly on the provided content — do not invent facts about the " +
          "business you weren't given evidence for. If the content is thin, say so via a lower " +
          "confidence score rather than fabricating detail.",
        messages: [
          {
            role: "user",
            content:
              `URL: ${scan.url}\n` +
              `Title: ${scan.title}\n` +
              `Meta description: ${scan.metaDescription || "(none)"}\n` +
              `Headings: ${scan.headings.join(" | ") || "(none)"}\n\n` +
              `Body text (truncated):\n${scan.bodyText}`,
          },
        ],
        tools: [
          {
            name: PROFILE_TOOL_NAME,
            description: "Submit the generated client profile.",
            input_schema: {
              type: "object",
              properties: {
                businessName: { type: "string" },
                tagline: { type: "string", description: "One short sentence." },
                industry: { type: "string" },
                description: { type: "string", description: "2-3 sentences." },
                targetAudience: { type: "string" },
                tone: { type: "array", items: { type: "string" }, maxItems: 5 },
                keywords: { type: "array", items: { type: "string" }, maxItems: 8 },
                confidence: {
                  type: "number",
                  description: "0-100, reflecting how much usable content was available.",
                },
              },
              required: [
                "businessName",
                "tagline",
                "industry",
                "description",
                "targetAudience",
                "tone",
                "keywords",
                "confidence",
              ],
            },
          },
        ],
        tool_choice: { type: "tool", name: PROFILE_TOOL_NAME },
      });
    } catch (err) {
      throw new AIGenerationError(`Claude request failed during profile generation: ${(err as Error).message}`, err);
    }

    const input = extractToolInput(message, PROFILE_TOOL_NAME);
    const parsed = generatedProfileSchema.safeParse(input);
    if (!parsed.success) {
      throw new AIGenerationError(
        `Claude's profile response didn't match the expected shape: ${parsed.error.message}`
      );
    }
    return parsed.data;
  },

  async scoreSignals(
    profile: ClientProfileForScoring,
    signals: SignalForScoring[]
  ): Promise<ScoredRecommendation[]> {
    if (signals.length === 0) return [];

    const client = buildClient();
    const validUrls = new Set(signals.map((s) => s.url));
    const validIds = new Set(signals.map((s) => s.id));

    const signalList = signals
      .map(
        (s, i) =>
          `[${i}] id=${s.id} type=${s.sourceType} published=${s.publishedAt ?? "unknown"}\n` +
          `    title: ${s.title}\n    excerpt: ${s.excerpt}\n    url: ${s.url}`
      )
      .join("\n\n");

    let message: Anthropic.Message;
    try {
      message = await client.messages.create({
        model: env.ANTHROPIC_MODEL,
        max_tokens: 4096,
        system:
          "You are Drishti's scoring engine. Score each candidate signal for this client on " +
          "relevance, virality, alignment, freshness, and impact (0-100 each). Select only the " +
          "signals worth recommending (best case ~10, fewer is fine, zero is fine if nothing fits). " +
          "CRITICAL: every recommendation's signalIds must be drawn ONLY from the ids in the " +
          "provided signal list. Never invent an id, a URL, or a fact not present in the signal's " +
          "title/excerpt. whyTrending and whyFits must each be one grounded sentence.",
        messages: [
          {
            role: "user",
            content:
              `Client profile:\n` +
              `businessName: ${profile.businessName}\nindustry: ${profile.industry}\n` +
              `description: ${profile.description}\ntargetAudience: ${profile.targetAudience}\n` +
              `tone: ${profile.tone.join(", ")}\nkeywords: ${profile.keywords.join(", ")}\n\n` +
              `Candidate signals:\n${signalList}`,
          },
        ],
        tools: [
          {
            name: SCORING_TOOL_NAME,
            description: "Submit the ranked, scored recommendations.",
            input_schema: {
              type: "object",
              properties: {
                recommendations: {
                  type: "array",
                  items: {
                    type: "object",
                    properties: {
                      headline: { type: "string" },
                      whyTrending: { type: "string" },
                      whyFits: { type: "string" },
                      signalIds: {
                        type: "array",
                        items: { type: "string" },
                        description: "Must be ids from the provided signal list only.",
                      },
                      relevance: { type: "number" },
                      virality: { type: "number" },
                      alignment: { type: "number" },
                      freshness: { type: "number" },
                      impact: { type: "number" },
                    },
                    required: [
                      "headline",
                      "whyTrending",
                      "whyFits",
                      "signalIds",
                      "relevance",
                      "virality",
                      "alignment",
                      "freshness",
                      "impact",
                    ],
                  },
                },
              },
              required: ["recommendations"],
            },
          },
        ],
        tool_choice: { type: "tool", name: SCORING_TOOL_NAME },
      });
    } catch (err) {
      throw new AIGenerationError(`Claude request failed during scoring: ${(err as Error).message}`, err);
    }

    const input = extractToolInput(message, SCORING_TOOL_NAME);
    const parsed = scoredRecommendationsResponseSchema.safeParse(input);
    if (!parsed.success) {
      throw new AIGenerationError(
        `Claude's scoring response didn't match the expected shape: ${parsed.error.message}`
      );
    }

    const signalsById = new Map(signals.map((s) => [s.id, s]));
    const verified: ScoredRecommendation[] = [];

    for (const rec of parsed.data.recommendations) {
      // Hard verifiability guard: never trust the model's word for it. Drop
      // (don't sanitize/keep-partial) any recommendation that references a
      // signal id we didn't actually give it — "always verifiable" is
      // enforced in code, not just prompted for.
      const idsValid = rec.signalIds.every((id) => validIds.has(id));
      if (!idsValid) {
        logger.warn({ rec }, "Dropping Claude recommendation with unverifiable signalIds");
        continue;
      }

      const sourceLinks = rec.signalIds
        .map((id) => signalsById.get(id)?.url)
        .filter((url): url is string => Boolean(url && validUrls.has(url)));

      if (sourceLinks.length === 0) {
        logger.warn({ rec }, "Dropping Claude recommendation with no verifiable sourceLinks");
        continue;
      }

      const overallScore =
        rec.relevance * 0.3 + rec.virality * 0.15 + rec.alignment * 0.25 + rec.freshness * 0.15 + rec.impact * 0.15;

      // Reasons are derived in code from the primary signal + client profile,
      // not taken from the model's prose — so the evidence checklist stays
      // grounded and verifiable regardless of what Claude wrote.
      const primarySignal = signalsById.get(rec.signalIds[0]!);
      const reasons = primarySignal
        ? buildReasons({ profile, signal: primarySignal, freshness: rec.freshness })
        : [];

      verified.push({
        headline: rec.headline,
        whyTrending: rec.whyTrending,
        whyFits: rec.whyFits,
        reasons,
        sourceLinks,
        signalIds: rec.signalIds,
        relevance: rec.relevance,
        virality: rec.virality,
        alignment: rec.alignment,
        freshness: rec.freshness,
        impact: rec.impact,
        overallScore: Math.round(overallScore * 10) / 10,
      });
    }

    return verified.sort((a, b) => b.overallScore - a.overallScore);
  },
};
