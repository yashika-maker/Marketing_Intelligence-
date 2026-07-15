import { Rss, Globe, AtSign, Newspaper, type LucideIcon } from "lucide-react";
import type { SourceType } from "@/lib/types";

export const SOURCE_TYPES: {
  type: SourceType;
  label: string;
  description: string;
  placeholder: string;
  gated: boolean;
  icon: LucideIcon;
}[] = [
  {
    type: "rss",
    label: "RSS Feed",
    description: "Blog or newsroom feed",
    placeholder: "https://example.com/feed.xml",
    gated: false,
    icon: Rss,
  },
  {
    type: "web",
    label: "Website",
    description: "Any page Drishti should watch",
    placeholder: "https://example.com/blog",
    gated: false,
    icon: Globe,
  },
  {
    type: "x",
    label: "X (Twitter)",
    description: "Social / tech chatter via Hacker News — free, no key",
    placeholder: "keyword or topic, e.g. language learning",
    gated: false,
    icon: AtSign,
  },
  {
    type: "news",
    label: "News",
    description: "Topic search via Google News — free, no key",
    placeholder: "e.g. \"edtech funding\"",
    gated: false,
    icon: Newspaper,
  },
];

export function sourceTypeConfig(type: SourceType) {
  return SOURCE_TYPES.find((t) => t.type === type)!;
}

const INDUSTRY_SUGGESTIONS: Record<string, { type: SourceType; value: string }[]> = {
  "E-commerce & Retail": [
    { type: "rss", value: "retaildive.com/feeds/news" },
    { type: "news", value: "retail industry trends" },
  ],
  "SaaS & Technology": [
    { type: "rss", value: "techcrunch.com/feed" },
    { type: "news", value: "B2B SaaS product launches" },
  ],
  "Health & Wellness": [
    { type: "rss", value: "statnews.com/feed" },
    { type: "news", value: "wellness industry trends" },
  ],
  "Finance & Fintech": [
    { type: "rss", value: "fintechfutures.com/feed" },
    { type: "news", value: "fintech regulation" },
  ],
  Education: [
    { type: "rss", value: "edsurge.com/feed" },
    { type: "news", value: "edtech funding" },
  ],
  "Hospitality & Travel": [
    { type: "rss", value: "skift.com/feed" },
    { type: "news", value: "travel industry trends" },
  ],
  "Professional Services": [
    { type: "rss", value: "hbr.org/feed" },
    { type: "news", value: "professional services trends" },
  ],
};

export function suggestionsForIndustry(industry: string) {
  return INDUSTRY_SUGGESTIONS[industry] ?? [];
}
