import { describe, it, expect } from "vitest";
import { mapHnHitsToSignals, demoFixtureSignals } from "./x-demo.js";

const HITS = [
  {
    objectID: "111",
    title: "Show HN: a tool for language learning",
    url: "https://example.test/tool",
    author: "alice",
    points: 240,
    num_comments: 61,
    created_at: "2026-07-14T09:00:00.000Z",
  },
  {
    // No url -> should fall back to the HN item permalink.
    objectID: "222",
    title: "Ask HN: best way to learn a language?",
    url: null,
    author: "bob",
    points: 88,
    num_comments: 140,
    created_at: "2026-07-13T09:00:00.000Z",
  },
  {
    // No title -> should be filtered out (comments, not stories).
    objectID: "333",
    title: null,
    url: "https://example.test/comment",
  },
];

describe("mapHnHitsToSignals", () => {
  it("maps hits to normalized signals and drops title-less hits", () => {
    const signals = mapHnHitsToSignals(HITS, "language learning");
    expect(signals).toHaveLength(2);
    expect(signals[0]).toMatchObject({
      externalId: "hn-111",
      title: "Show HN: a tool for language learning",
      url: "https://example.test/tool",
    });
    expect(signals[0]!.publishedAt).toBeInstanceOf(Date);
  });

  it("falls back to the HN permalink when a hit has no url", () => {
    const signals = mapHnHitsToSignals(HITS, "language learning");
    expect(signals[1]!.url).toBe("https://news.ycombinator.com/item?id=222");
  });
});

describe("demoFixtureSignals (x-demo)", () => {
  it("produces deterministic fixtures for a query", () => {
    const a = demoFixtureSignals("language learning");
    const b = demoFixtureSignals("language learning");
    expect(a).toHaveLength(5);
    expect(a.map((s) => s.externalId)).toEqual(b.map((s) => s.externalId));
    expect(a[0]!.externalId).toMatch(/^hn-demo-[0-9a-f]{24}$/);
  });

  it("varies fixtures by query", () => {
    const a = demoFixtureSignals("fintech");
    const b = demoFixtureSignals("travel");
    expect(a[0]!.externalId).not.toBe(b[0]!.externalId);
  });
});
