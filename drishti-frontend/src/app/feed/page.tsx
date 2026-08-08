"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import {
  Eye,
  ArrowLeft,
  ArrowRight,
  AlertCircle,
  Bookmark,
  BookmarkCheck,
  X,
  Undo2,
  ExternalLink,
  TrendingUp,
  TrendingDown,
  Minus,
  Target,
  Check,
  Clock,
  FileText,
  Sparkles,
  PenLine,
  Share2,
  Copy,
  Loader2,
} from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Textarea } from "@/components/ui/textarea";
import { cn } from "@/lib/utils";
import { getStoredClient } from "@/lib/storage";
import { listRecommendations, updateRecommendation, ApiError } from "@/lib/api";
import type {
  PersistedClient,
  Recommendation,
  RecommendationStatus,
  RecommendationTrend,
} from "@/lib/types";

type Filter = "new" | "saved" | "dismissed";

const FILTERS: { key: Filter; label: string }[] = [
  { key: "new", label: "New" },
  { key: "saved", label: "Saved" },
  { key: "dismissed", label: "Dismissed" },
];

export default function FeedPage() {
  const [client, setClient] = useState<PersistedClient | null | undefined>(undefined);
  const [recs, setRecs] = useState<Recommendation[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [filter, setFilter] = useState<Filter>("new");

  useEffect(() => {
    const stored = getStoredClient();
    setClient(stored);
    if (!stored) {
      setLoading(false);
      return;
    }
    listRecommendations(stored.id)
      .then(setRecs)
      .catch((err) =>
        setError(err instanceof ApiError ? err.message : "Couldn't load the feed.")
      )
      .finally(() => setLoading(false));
  }, []);

  async function setStatus(rec: Recommendation, status: RecommendationStatus) {
    if (!client) return;
    const previous = recs;
    setRecs((prev) => prev.map((r) => (r.id === rec.id ? { ...r, status } : r))); // optimistic
    try {
      await updateRecommendation(client.id, rec.id, status);
    } catch (err) {
      setRecs(previous); // roll back on failure
      setError(err instanceof ApiError ? err.message : "Couldn't update that card.");
    }
  }

  // Loading gate — avoids a flash of the empty state before localStorage is read.
  if (client === undefined) return null;

  if (client === null) {
    return (
      <div className="flex min-h-screen flex-col items-center justify-center px-4 text-center">
        <span className="mb-4 flex size-10 items-center justify-center rounded-lg bg-primary text-primary-foreground">
          <Eye className="size-5" />
        </span>
        <h1 className="text-xl font-semibold">No client profile yet</h1>
        <p className="mt-2 max-w-sm text-[15px] text-muted">
          The feed needs an onboarded client with scanned sources. Start with onboarding first.
        </p>
        <Link href="/" className="mt-5">
          <Button>
            Go to onboarding
            <ArrowRight className="size-4" />
          </Button>
        </Link>
      </div>
    );
  }

  const visible = recs.filter((r) => r.status === filter);
  const counts = {
    new: recs.filter((r) => r.status === "new").length,
    saved: recs.filter((r) => r.status === "saved").length,
    dismissed: recs.filter((r) => r.status === "dismissed").length,
  };

  return (
    <div className="flex min-h-screen flex-col">
      <header className="flex items-center justify-between px-6 py-5 sm:px-10">
        <div className="flex items-center gap-2.5">
          <span className="flex size-8 items-center justify-center rounded-lg bg-primary text-primary-foreground">
            <Eye className="size-4" />
          </span>
          <div className="leading-tight">
            <p className="text-sm font-semibold">Drishti</p>
            <p className="text-[11px] text-muted -mt-0.5">MarketSutra intelligence layer</p>
          </div>
        </div>
        <Badge variant="outline">Step 4 of 4 · Feed</Badge>
      </header>

      <main className="flex flex-1 flex-col items-center px-4 py-10 sm:py-16">
        <div className="w-full max-w-4xl">
          <div className="mb-6 flex flex-wrap items-center justify-between gap-2">
            <div>
              <p className="text-[12px] text-muted">Client</p>
              <p className="text-lg font-semibold">{client.businessName}</p>
            </div>
            <Link
              href="/verify"
              className="inline-flex items-center gap-1 text-[13px] text-muted hover:text-foreground"
            >
              <ArrowLeft className="size-3.5" />
              Run another scan
            </Link>
          </div>

          <div className="mb-6">
            <h1 className="text-2xl font-semibold tracking-tight sm:text-[28px]">
              Today&apos;s recommendations
            </h1>
            <p className="mt-2 text-[15px] text-muted">
              Ranked by fit — every card traces back to real ingested signals.
            </p>
          </div>

          {error && (
            <div className="mb-5 flex items-center gap-2 rounded-lg bg-danger-soft px-3 py-2.5 text-[13px] font-medium text-danger ring-1 ring-inset ring-danger/10">
              <AlertCircle className="size-4 shrink-0" />
              {error}
            </div>
          )}

          {!loading && recs.length > 0 && (
            <TodaysBrief recs={recs} businessName={client.businessName} />
          )}

          <div className="mb-5 flex gap-1 rounded-xl border border-border p-1">
            {FILTERS.map((f) => (
              <button
                key={f.key}
                type="button"
                onClick={() => setFilter(f.key)}
                className={cn(
                  "flex-1 rounded-lg px-3 py-1.5 text-[13px] font-medium transition-colors",
                  filter === f.key
                    ? "bg-primary text-primary-foreground"
                    : "text-muted hover:text-foreground"
                )}
              >
                {f.label}
                <span className="ml-1.5 text-[11px] opacity-70">{counts[f.key]}</span>
              </button>
            ))}
          </div>

          {loading ? (
            <div className="flex flex-col items-center gap-3 py-16 text-center">
              <Loader2 className="size-6 animate-spin text-primary" />
              <p className="text-sm text-muted">Loading the feed…</p>
            </div>
          ) : visible.length === 0 ? (
            <div className="flex flex-col items-center justify-center rounded-2xl border border-dashed border-border px-6 py-14 text-center">
              <p className="text-sm font-medium">
                {recs.length === 0 ? "No recommendations yet" : `Nothing ${filter} right now`}
              </p>
              <p className="mt-1 max-w-xs text-[13px] text-muted">
                {recs.length === 0
                  ? "Run a scan so Drishti has signals to score against the profile."
                  : "Switch tabs or run another scan to refresh the feed."}
              </p>
              {recs.length === 0 && (
                <Link href="/verify" className="mt-4">
                  <Button size="sm">
                    Run a scan
                    <ArrowRight className="size-3.5" />
                  </Button>
                </Link>
              )}
            </div>
          ) : (
            <div className="space-y-3">
              {visible.map((rec, i) => (
                <RecommendationCard
                  key={rec.id}
                  rec={rec}
                  rank={i + 1}
                  onSave={() => setStatus(rec, "saved")}
                  onDismiss={() => setStatus(rec, "dismissed")}
                  onRestore={() => setStatus(rec, "new")}
                />
              ))}
            </div>
          )}
        </div>
      </main>
    </div>
  );
}

function RecommendationCard({
  rec,
  rank,
  onSave,
  onDismiss,
  onRestore,
}: {
  rec: Recommendation;
  rank: number;
  onSave: () => void;
  onDismiss: () => void;
  onRestore: () => void;
}) {
  const [composing, setComposing] = useState(false);
  const [draft, setDraft] = useState("");
  const [copied, setCopied] = useState(false);

  function openComposer() {
    setDraft(buildPostDraft(rec));
    setComposing(true);
  }

  function copyDraft() {
    navigator.clipboard?.writeText(draft).then(() => {
      setCopied(true);
      setTimeout(() => setCopied(false), 1500);
    });
  }

  function shareOnX() {
    // Opens X's composer pre-filled with the draft — the user reviews and
    // posts. Nothing is published automatically (no API, no cost).
    const url = `https://twitter.com/intent/tweet?text=${encodeURIComponent(draft)}`;
    window.open(url, "_blank", "noopener,noreferrer");
  }

  function shareOnLinkedIn() {
    // LinkedIn no longer allows pre-filled text, so copy the draft for pasting
    // and open its share dialog with the source link.
    navigator.clipboard?.writeText(draft).catch(() => {});
    const link = rec.sourceLinks[0] ?? "";
    const url = link
      ? `https://www.linkedin.com/sharing/share-offsite/?url=${encodeURIComponent(link)}`
      : "https://www.linkedin.com/feed/";
    window.open(url, "_blank", "noopener,noreferrer");
  }

  const overLimit = draft.length > 280;

  return (
    <Card className="animate-fade-up">
      <CardContent className="p-5">
        <div className="flex items-start gap-3">
          <span className="mt-0.5 flex size-7 shrink-0 items-center justify-center rounded-lg bg-primary-soft text-[12px] font-semibold text-primary">
            {rank}
          </span>
          <div className="min-w-0 flex-1">
            <div className="flex items-start justify-between gap-3">
              <h2 className="text-[15px] font-semibold leading-snug">{rec.headline}</h2>
              <div className="flex shrink-0 flex-col items-end gap-2">
                <Badge className="tabular-nums">Score {Math.round(rec.overallScore)}/100</Badge>
                {rec.trend && <TrendSparkline trend={rec.trend} />}
              </div>
            </div>

            <div className="mt-3 space-y-2 text-[13.5px] leading-relaxed">
              <p className="flex gap-2 text-muted">
                <TrendingUp className="mt-0.5 size-3.5 shrink-0 text-teal" />
                <span>
                  <span className="font-medium text-foreground/80">Why trending: </span>
                  {rec.whyTrending}
                </span>
              </p>
              <p className="flex gap-2 text-muted">
                <Target className="mt-0.5 size-3.5 shrink-0 text-accent" />
                <span>
                  <span className="font-medium text-foreground/80">Why it fits: </span>
                  {rec.whyFits}
                </span>
              </p>
            </div>

            {rec.reasons?.length > 0 && (
              <ul className="mt-3 space-y-1.5 rounded-xl bg-success-soft/40 p-3 ring-1 ring-inset ring-success/10">
                {rec.reasons.map((reason) => (
                  <li key={reason} className="flex items-start gap-2 text-[13px] text-foreground/80">
                    <Check className="mt-0.5 size-3.5 shrink-0 text-success" />
                    <span>{reason}</span>
                  </li>
                ))}
              </ul>
            )}

            {rec.sourceLinks.length > 0 && (
              <div className="mt-3 flex flex-wrap gap-1.5">
                {rec.sourceLinks.map((link) => (
                  <a
                    key={link}
                    href={link}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex max-w-full items-center gap-1 rounded-full border border-border px-2.5 py-1 text-[11.5px] text-muted transition-colors hover:border-primary/40 hover:text-primary"
                  >
                    <ExternalLink className="size-3 shrink-0" />
                    <span className="truncate">{shortenUrl(link)}</span>
                  </a>
                ))}
              </div>
            )}

            <div className="mt-4 flex items-center justify-between gap-2 border-t border-border pt-3">
              <p className="text-[11px] text-muted">
                Relevance {rec.relevance} · Virality {rec.virality} · Alignment {rec.alignment} ·
                Freshness {rec.freshness} · Impact {rec.impact}
              </p>
              <div className="flex shrink-0 gap-1.5">
                {rec.status === "new" && (
                  <>
                    <Button size="sm" variant="secondary" onClick={onSave}>
                      <Bookmark className="size-3.5" />
                      Save
                    </Button>
                    <Button size="sm" variant="ghost" onClick={onDismiss}>
                      <X className="size-3.5" />
                      Dismiss
                    </Button>
                  </>
                )}
                {rec.status === "saved" && (
                  <>
                    <Button size="sm" onClick={openComposer}>
                      <PenLine className="size-3.5" />
                      Create post
                    </Button>
                    <Button size="sm" variant="ghost" onClick={onRestore}>
                      <BookmarkCheck className="size-3.5" />
                      Saved
                    </Button>
                  </>
                )}
                {rec.status === "dismissed" && (
                  <Button size="sm" variant="outline" onClick={onRestore}>
                    <Undo2 className="size-3.5" />
                    Restore
                  </Button>
                )}
              </div>
            </div>

            {composing && rec.status === "saved" && (
              <div className="mt-4 rounded-xl border border-border bg-primary-soft/30 p-4">
                <div className="mb-2 flex items-center justify-between">
                  <p className="flex items-center gap-1.5 text-[13px] font-semibold">
                    <Sparkles className="size-3.5 text-primary" />
                    Draft post
                  </p>
                  <button
                    type="button"
                    onClick={() => setComposing(false)}
                    className="text-muted transition-colors hover:text-foreground"
                    aria-label="Close composer"
                  >
                    <X className="size-4" />
                  </button>
                </div>

                <Textarea
                  value={draft}
                  onChange={(e) => setDraft(e.target.value)}
                  rows={7}
                  className="text-[13px]"
                />
                <div className="mt-1.5 text-[11px]">
                  <span className={cn("text-muted", overLimit && "font-medium text-danger")}>
                    {draft.length} characters{overLimit ? " · over X's 280 limit" : ""}
                  </span>
                </div>

                <div className="mt-3 flex flex-wrap gap-2">
                  <Button size="sm" onClick={shareOnX}>
                    <Share2 className="size-3.5" />
                    Share on X
                  </Button>
                  <Button size="sm" variant="secondary" onClick={shareOnLinkedIn}>
                    <Share2 className="size-3.5" />
                    Share on LinkedIn
                  </Button>
                  <Button size="sm" variant="outline" onClick={copyDraft}>
                    {copied ? <Check className="size-3.5" /> : <Copy className="size-3.5" />}
                    {copied ? "Copied" : "Copy"}
                  </Button>
                </div>

                <p className="mt-2.5 text-[11px] leading-relaxed text-muted">
                  Opens the platform with your draft ready to review — nothing is posted
                  automatically. LinkedIn can&apos;t pre-fill text, so your draft is copied for you to
                  paste in.
                </p>
              </div>
            )}
          </div>
        </div>
      </CardContent>
    </Card>
  );
}

// Builds a public-facing draft post from the recommendation. Grounded in real
// fields — the headline, the topic's real momentum, and the source link — with
// no internal jargon. The user edits and reviews before anything is shared.
function buildPostDraft(rec: Recommendation): string {
  const link = rec.sourceLinks[0] ?? "";
  const t = rec.trend;
  const topic = t && t.label !== "Overall activity" ? t.label : null;

  const momentum =
    t?.direction === "up" && t.changePct !== null
      ? `Chatter around ${topic ?? "this space"} is up ${t.changePct}% week over week.`
      : t?.direction === "new"
        ? `${topic ?? "This space"} is picking up fresh momentum this week.`
        : `${topic ?? "This topic"} is one to watch right now.`;

  const tag = topic ? ` #${topic.replace(/[^a-zA-Z0-9]/g, "")}` : "";
  const lines = [`📈 On our radar: ${rec.headline}`, "", momentum];
  if (link) lines.push("", `More 👉 ${link}`);
  lines.push("", `#MarketIntelligence${tag}`);
  return lines.join("\n");
}

function shortenUrl(url: string) {
  try {
    const u = new URL(url);
    const path = u.pathname.length > 24 ? `${u.pathname.slice(0, 24)}…` : u.pathname;
    return `${u.hostname.replace(/^www\./, "")}${path === "/" ? "" : path}`;
  } catch {
    return url;
  }
}

// Compact sparkline of the topic's real 7-day signal activity, shown beside
// the score. Data (series/direction/%) comes from the engine, computed from
// actual signal publish dates — nothing here is invented.
function TrendSparkline({ trend }: { trend: RecommendationTrend }) {
  const { series, direction, changePct, label } = trend;
  const w = 76;
  const h = 26;
  const n = series.length;
  const max = Math.max(1, ...series);
  const points = series
    .map((v, i) => {
      const x = n > 1 ? (i / (n - 1)) * (w - 2) + 1 : w / 2;
      const y = h - 2 - (v / max) * (h - 4);
      return `${x.toFixed(1)},${y.toFixed(1)}`;
    })
    .join(" ");

  const dirClass =
    direction === "up"
      ? "text-success"
      : direction === "down"
        ? "text-danger"
        : direction === "new"
          ? "text-primary"
          : "text-muted";
  const Arrow =
    direction === "up" ? TrendingUp : direction === "down" ? TrendingDown : Minus;

  // Only show a percentage when the engine computed one against a real prior
  // period; otherwise label it "New" (fresh topic, no baseline yet).
  const readout =
    changePct === null
      ? direction === "new"
        ? "New"
        : "No change"
      : `${changePct > 0 ? "+" : ""}${changePct}%`;

  return (
    <div className="flex w-[136px] flex-col items-end gap-1 rounded-xl border border-border bg-card px-2.5 py-1.5">
      <span className="max-w-full truncate text-[10.5px] font-medium text-muted">{label}</span>
      <svg width={w} height={h} viewBox={`0 0 ${w} ${h}`} className={cn("overflow-visible", dirClass)}>
        <polyline
          points={points}
          fill="none"
          stroke="currentColor"
          strokeWidth="1.5"
          strokeLinejoin="round"
          strokeLinecap="round"
        />
      </svg>
      <span className={cn("flex items-center gap-1 text-[11px] font-semibold", dirClass)}>
        {direction === "new" ? <Sparkles className="size-3" /> : <Arrow className="size-3" />}
        {readout}
        <span className="font-normal text-muted">· vs last wk</span>
      </span>
    </div>
  );
}

// Top-of-feed summary. Every figure is derived from the actual loaded
// recommendations — brand/competitor mentions, high-virality count, fresh
// count, top topic, and a real word-count-based reading estimate.
function TodaysBrief({
  recs,
  businessName,
}: {
  recs: Recommendation[];
  businessName: string;
}) {
  const brand = businessName.trim().toLowerCase();
  const brandMentions = brand
    ? recs.filter((r) => r.headline.toLowerCase().includes(brand)).length
    : 0;
  const highVirality = recs.filter((r) => r.virality >= 60).length;
  const fresh = recs.filter((r) => r.freshness >= 70).length;

  // Most common non-generic topic across the cards' trend labels.
  const topicCounts = new Map<string, number>();
  for (const r of recs) {
    const label = r.trend?.label;
    if (label && label !== "Overall activity") {
      topicCounts.set(label, (topicCounts.get(label) ?? 0) + 1);
    }
  }
  const topTopic = [...topicCounts.entries()].sort((a, b) => b[1] - a[1])[0]?.[0] ?? null;

  const words = recs.reduce(
    (sum, r) =>
      sum +
      `${r.headline} ${r.whyTrending} ${r.whyFits} ${(r.reasons ?? []).join(" ")}`.trim().split(/\s+/)
        .length,
    0
  );
  const readingMinutes = Math.max(1, Math.round(words / 200));

  const bullets: string[] = [];
  if (brandMentions > 0)
    bullets.push(`${brandMentions} mention ${businessName} directly (competitor / brand watch)`);
  if (highVirality > 0)
    bullets.push(`${highVirality} high-virality signal${highVirality === 1 ? "" : "s"} (virality ≥ 60)`);
  if (fresh > 0) bullets.push(`${fresh} published in the last 24 hours`);
  if (topTopic) bullets.push(`Top topic: ${topTopic}`);
  if (bullets.length === 0)
    bullets.push(`${recs.length} ranked recommendation${recs.length === 1 ? "" : "s"} in the feed`);

  return (
    <Card className="mb-5 animate-fade-up">
      <CardContent className="p-5">
        <div className="mb-3 flex items-center gap-2">
          <span className="flex size-7 items-center justify-center rounded-lg bg-primary-soft text-primary">
            <FileText className="size-4" />
          </span>
          <h2 className="text-[15px] font-semibold">Today&apos;s Brief</h2>
          <Badge variant="outline" className="ml-1">
            {recs.length} rec{recs.length === 1 ? "" : "s"}
          </Badge>
        </div>

        <ul className="space-y-1.5">
          {bullets.map((b) => (
            <li key={b} className="flex items-start gap-2 text-[13.5px] text-foreground/80">
              <span className="mt-1.5 size-1.5 shrink-0 rounded-full bg-primary" />
              <span>{b}</span>
            </li>
          ))}
        </ul>

        <div className="mt-3 flex items-center gap-1.5 border-t border-border pt-3 text-[12px] text-muted">
          <Clock className="size-3.5" />
          Estimated reading time: {readingMinutes} minute{readingMinutes === 1 ? "" : "s"}
        </div>
      </CardContent>
    </Card>
  );
}
