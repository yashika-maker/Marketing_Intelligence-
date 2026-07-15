import { describe, it, expect } from "vitest";
import Parser from "rss-parser";
import { mapFeedToSignals } from "./rss.js";

const FIXTURE_XML = `<?xml version="1.0" encoding="UTF-8"?>
<rss version="2.0">
  <channel>
    <title>Test Feed</title>
    <link>https://example.test/feed.xml</link>
    <description>A test feed</description>
    <item>
      <title>First article</title>
      <link>https://example.test/articles/first</link>
      <guid>guid-1</guid>
      <pubDate>Mon, 13 Jul 2026 09:00:00 GMT</pubDate>
      <description>An excerpt for the first article.</description>
    </item>
    <item>
      <title>Second article, no guid</title>
      <link>https://example.test/articles/second</link>
      <pubDate>Sun, 12 Jul 2026 09:00:00 GMT</pubDate>
      <description>An excerpt for the second article.</description>
    </item>
  </channel>
</rss>`;

describe("mapFeedToSignals", () => {
  it("maps feed items to normalized signals", async () => {
    const feed = await new Parser().parseString(FIXTURE_XML);
    const signals = mapFeedToSignals(feed, "https://example.test/feed.xml");

    expect(signals).toHaveLength(2);
    expect(signals[0]).toMatchObject({
      externalId: "guid-1",
      title: "First article",
      url: "https://example.test/articles/first",
    });
    expect(signals[0]!.publishedAt).toBeInstanceOf(Date);
  });

  it("falls back to a content hash when guid is missing", async () => {
    const feed = await new Parser().parseString(FIXTURE_XML);
    const signals = mapFeedToSignals(feed, "https://example.test/feed.xml");

    const second = signals[1]!;
    expect(second.externalId).not.toBe("");
    expect(second.externalId).toMatch(/^[0-9a-f]{24}$/);
  });

  it("is deterministic — same item always produces the same fallback id", async () => {
    const feed1 = await new Parser().parseString(FIXTURE_XML);
    const feed2 = await new Parser().parseString(FIXTURE_XML);
    const a = mapFeedToSignals(feed1, "https://example.test/feed.xml");
    const b = mapFeedToSignals(feed2, "https://example.test/feed.xml");
    expect(a[1]!.externalId).toBe(b[1]!.externalId);
  });
});
