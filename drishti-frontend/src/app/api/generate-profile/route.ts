import { NextRequest, NextResponse } from "next/server";
import type { ClientProfile } from "@/lib/types";

// SUPERSEDED — no longer called by the app. The onboarding page
// (src/app/page.tsx) now calls the real drishti-engine backend via
// src/lib/api.ts's scanWebsite(). Left in place as a reference for the
// response shape and as an offline fallback if you want one; safe to
// delete once you're confident you won't need it.

function hashString(input: string) {
  let hash = 0;
  for (let i = 0; i < input.length; i++) {
    hash = (hash << 5) - hash + input.charCodeAt(i);
    hash |= 0;
  }
  return Math.abs(hash);
}

function pick<T>(list: T[], seed: number, offset = 0) {
  return list[(seed + offset) % list.length];
}

const INDUSTRIES = [
  "E-commerce & Retail",
  "SaaS & Technology",
  "Health & Wellness",
  "Finance & Fintech",
  "Education",
  "Hospitality & Travel",
  "Professional Services",
];

const TONE_POOL = [
  "Professional",
  "Bold",
  "Friendly",
  "Authoritative",
  "Playful",
  "Minimal",
  "Warm",
  "Data-driven",
];

const AUDIENCE_POOL = [
  "Small business owners looking to scale",
  "Mid-market operations & marketing leads",
  "Enterprise decision-makers evaluating vendors",
  "Consumers researching before purchase",
  "Early-career professionals building skills",
];

const KEYWORD_POOL = [
  "growth",
  "automation",
  "customer retention",
  "brand awareness",
  "conversion",
  "onboarding",
  "workflow",
  "personalization",
  "analytics",
  "trust",
  "community",
  "efficiency",
];

function domainToName(hostname: string) {
  const core = hostname.replace(/^www\./, "").split(".")[0];
  return core
    .split(/[-_]/)
    .filter(Boolean)
    .map((w) => w.charAt(0).toUpperCase() + w.slice(1))
    .join(" ");
}

export async function POST(req: NextRequest) {
  const body = await req.json().catch(() => null);
  const rawUrl = typeof body?.url === "string" ? body.url.trim() : "";

  if (!rawUrl) {
    return NextResponse.json({ error: "A URL is required." }, { status: 400 });
  }

  let hostname: string;
  try {
    const withProtocol = /^https?:\/\//i.test(rawUrl) ? rawUrl : `https://${rawUrl}`;
    hostname = new URL(withProtocol).hostname;
  } catch {
    return NextResponse.json({ error: "That doesn't look like a valid URL." }, { status: 400 });
  }

  // Simulate scan/generation latency.
  await new Promise((r) => setTimeout(r, 1400));

  const seed = hashString(hostname);
  const businessName = domainToName(hostname);
  const industry = pick(INDUSTRIES, seed);

  const tone = [
    pick(TONE_POOL, seed, 0),
    pick(TONE_POOL, seed, 3),
    pick(TONE_POOL, seed, 5),
  ].filter((t, i, arr) => arr.indexOf(t) === i);

  const keywords = [0, 1, 2, 3, 4, 5].map((i) => pick(KEYWORD_POOL, seed, i * 2));
  const uniqueKeywords = Array.from(new Set(keywords)).slice(0, 6);

  const profile: ClientProfile = {
    url: hostname,
    businessName: businessName || hostname,
    tagline: `${pick(["Modern", "Trusted", "Fast-growing", "Category-leading"], seed)} ${industry.toLowerCase()} brand.`,
    industry,
    description: `${businessName || hostname} operates in ${industry.toLowerCase()}, serving customers with a focus on ${uniqueKeywords.slice(0, 2).join(" and ")}. This summary was generated from the site's public content and can be edited before it's used to power recommendations.`,
    targetAudience: pick(AUDIENCE_POOL, seed, 1),
    tone,
    keywords: uniqueKeywords,
    sourcesScanned: 8 + (seed % 14),
    confidence: 72 + (seed % 23),
  };

  return NextResponse.json(profile);
}
