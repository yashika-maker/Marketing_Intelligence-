import { describe, it, expect } from "vitest";
import { demoFixtureSignals } from "./news-demo.js";

describe("demoFixtureSignals (news-demo)", () => {
  it("produces deterministic fixtures for a query", () => {
    const a = demoFixtureSignals("edtech funding");
    const b = demoFixtureSignals("edtech funding");
    expect(a).toHaveLength(5);
    expect(a.map((s) => s.externalId)).toEqual(b.map((s) => s.externalId));
    expect(a[0]!.externalId).toMatch(/^news-demo-[0-9a-f]{24}$/);
  });

  it("points every fixture at a real Google News search for the query", () => {
    const signals = demoFixtureSignals("edtech funding");
    for (const s of signals) {
      expect(s.url).toContain("news.google.com/rss/search");
      expect(s.url).toContain(encodeURIComponent("edtech funding"));
    }
  });

  it("varies fixtures by query", () => {
    const a = demoFixtureSignals("fintech regulation");
    const b = demoFixtureSignals("travel trends");
    expect(a[0]!.externalId).not.toBe(b[0]!.externalId);
  });
});
