import { describe, it, expect } from "vitest";
import { bucketWeekTrend } from "./trends.js";

const NOW = new Date("2026-07-15T12:00:00.000Z").getTime();
const daysAgo = (n: number) => Math.floor(NOW / 1000) - n * 86_400;

describe("bucketWeekTrend", () => {
  it("splits a 14-day window into this-week vs last-week totals", () => {
    const ts = [
      daysAgo(1), daysAgo(2), daysAgo(3), // this week (3)
      daysAgo(9), daysAgo(12),            // last week (2)
      daysAgo(20),                        // outside the window (ignored)
    ];
    const t = bucketWeekTrend(ts, NOW);
    expect(t.thisWeek).toBe(3);
    expect(t.lastWeek).toBe(2);
    expect(t.series).toHaveLength(7);
    expect(t.series.reduce((a, b) => a + b, 0)).toBe(t.thisWeek);
  });

  it("places today's posts in the most recent bucket", () => {
    const t = bucketWeekTrend([daysAgo(0), daysAgo(0)], NOW);
    expect(t.series[6]).toBe(2);
    expect(t.thisWeek).toBe(2);
    expect(t.lastWeek).toBe(0);
  });

  it("ignores non-finite timestamps", () => {
    const t = bucketWeekTrend([NaN, Infinity, daysAgo(1)], NOW);
    expect(t.thisWeek).toBe(1);
  });
});
