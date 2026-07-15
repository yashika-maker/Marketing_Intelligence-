import { describe, it, expect } from "vitest";
import { mockAIProvider } from "./mock-provider.js";
import type { ScanResult } from "../scan.js";
import type { ClientProfileForScoring, SignalForScoring } from "./types.js";

const SAAS_SCAN: ScanResult = {
  url: "https://northwind.test",
  title: "Northwind Analytics - SaaS Dashboards",
  metaDescription: "Northwind Analytics helps SaaS teams build subscription dashboards.",
  headings: ["Real-time SaaS dashboards for subscription businesses"],
  bodyText:
    "Northwind Analytics is a cloud software platform that connects to your billing API and " +
    "gives your team a live dashboard of subscription revenue, churn, and growth.",
};

describe("mockAIProvider.generateClientProfile", () => {
  it("derives industry and keywords from actual scanned content", async () => {
    const profile = await mockAIProvider.generateClientProfile(SAAS_SCAN);
    expect(profile.industry).toBe("SaaS & Technology");
    expect(profile.keywords.length).toBeGreaterThan(0);
    expect(profile.confidence).toBeGreaterThan(0);
    expect(profile.confidence).toBeLessThanOrEqual(100);
  });

  it("is deterministic for the same scan input", async () => {
    const a = await mockAIProvider.generateClientProfile(SAAS_SCAN);
    const b = await mockAIProvider.generateClientProfile(SAAS_SCAN);
    expect(a).toEqual(b);
  });

  it("prefers the real meta description over a generated one when present", async () => {
    const profile = await mockAIProvider.generateClientProfile(SAAS_SCAN);
    expect(profile.description).toContain(SAAS_SCAN.metaDescription);
  });
});

describe("mockAIProvider.scoreSignals", () => {
  const profile: ClientProfileForScoring = {
    businessName: "Northwind Analytics",
    industry: "SaaS & Technology",
    description: "Northwind Analytics helps SaaS teams build subscription dashboards.",
    targetAudience: "Product and engineering teams evaluating new tools",
    tone: ["Professional", "Data-driven"],
    keywords: ["saas", "subscription", "dashboard", "analytics"],
  };

  const relevantSignal: SignalForScoring = {
    id: "sig-relevant",
    title: "Subscription analytics startup raises funding to expand dashboard platform",
    url: "https://news.test/articles/relevant",
    excerpt: "A SaaS subscription analytics and dashboard company announced new funding.",
    publishedAt: new Date().toISOString(),
    sourceType: "rss",
  };

  const irrelevantSignal: SignalForScoring = {
    id: "sig-irrelevant",
    title: "Local bakery wins regional pastry award",
    url: "https://news.test/articles/irrelevant",
    excerpt: "A neighborhood bakery took first place in a pastry competition.",
    publishedAt: new Date().toISOString(),
    sourceType: "rss",
  };

  it("ranks a relevant signal above an irrelevant one", async () => {
    const results = await mockAIProvider.scoreSignals(profile, [irrelevantSignal, relevantSignal]);
    expect(results[0]!.headline).toBe(relevantSignal.title);
    expect(results[0]!.overallScore).toBeGreaterThan(results[1]!.overallScore);
  });

  it("never returns a sourceLink that wasn't in the input signals (verifiability)", async () => {
    const results = await mockAIProvider.scoreSignals(profile, [relevantSignal, irrelevantSignal]);
    const validUrls = new Set([relevantSignal.url, irrelevantSignal.url]);
    for (const rec of results) {
      for (const link of rec.sourceLinks) {
        expect(validUrls.has(link)).toBe(true);
      }
      for (const id of rec.signalIds) {
        expect([relevantSignal.id, irrelevantSignal.id]).toContain(id);
      }
    }
  });

  it("returns nothing for an empty signal list", async () => {
    const results = await mockAIProvider.scoreSignals(profile, []);
    expect(results).toEqual([]);
  });
});
