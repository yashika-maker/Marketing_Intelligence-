"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  Eye,
  ArrowLeft,
  ArrowRight,
  AlertCircle,
  CheckCircle2,
  AlertTriangle,
  XCircle,
  Loader2,
  RadioTower,
  Layers,
  Sparkles,
  RotateCcw,
} from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { getStoredClient } from "@/lib/storage";
import { listSources, triggerScanRun, ApiError } from "@/lib/api";
import type { PersistedClient, ScanRunSummary, Source } from "@/lib/types";

type Phase = "idle" | "running" | "done";

export default function VerifyPage() {
  const router = useRouter();
  const [client, setClient] = useState<PersistedClient | null | undefined>(undefined);
  const [sources, setSources] = useState<Source[]>([]);
  const [phase, setPhase] = useState<Phase>("idle");
  const [summary, setSummary] = useState<ScanRunSummary | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    const stored = getStoredClient();
    setClient(stored);
    if (!stored) return;
    listSources(stored.id)
      .then(setSources)
      .catch((err) =>
        setError(err instanceof ApiError ? err.message : "Couldn't load sources.")
      );
  }, []);

  async function runScan() {
    if (!client) return;
    setPhase("running");
    setError(null);
    setSummary(null);
    try {
      const result = await triggerScanRun(client.id);
      setSummary(result);
      setPhase("done");
      // Refresh sources so per-source status/lastError reflects the run.
      listSources(client.id).then(setSources).catch(() => {});
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "The scan run failed.");
      setPhase("idle");
    }
  }

  function sourceLabel(sourceId: string) {
    return sources.find((s) => s.id === sourceId)?.value ?? sourceId;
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
          Verification needs a client with sources. Start with onboarding first.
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
        <Badge variant="outline">Step 3 of 4 · Verify</Badge>
      </header>

      <main className="flex flex-1 flex-col items-center px-4 py-10 sm:py-16">
        <div className="w-full max-w-4xl">
          <div className="mb-6 flex flex-wrap items-center justify-between gap-2">
            <div>
              <p className="text-[12px] text-muted">Client</p>
              <p className="text-lg font-semibold">{client.businessName}</p>
            </div>
            <Link
              href="/sources"
              className="inline-flex items-center gap-1 text-[13px] text-muted hover:text-foreground"
            >
              <ArrowLeft className="size-3.5" />
              Edit sources
            </Link>
          </div>

          <div className="mb-8">
            <h1 className="text-2xl font-semibold tracking-tight sm:text-[28px]">
              Verify the pipeline
            </h1>
            <p className="mt-3 max-w-lg text-[15px] leading-relaxed text-muted">
              Run a first scan across your {sources.length} source
              {sources.length === 1 ? "" : "s"}: Drishti ingests fresh signals, scores them
              against the profile, and generates the recommendation feed. One flaky source
              never blocks the others.
            </p>
          </div>

          {error && (
            <div className="mb-5 flex items-center gap-2 rounded-lg bg-danger-soft px-3 py-2.5 text-[13px] font-medium text-danger ring-1 ring-inset ring-danger/10">
              <AlertCircle className="size-4 shrink-0" />
              {error}
            </div>
          )}

          {phase === "idle" && (
            <Card>
              <CardHeader>
                <CardTitle className="text-base">Run verification scan</CardTitle>
                <CardDescription>
                  Fetches every active source once, on demand. Scheduled sweeps run every 6
                  hours regardless — this just gives you a first feed now.
                </CardDescription>
              </CardHeader>
              <CardContent>
                <ul className="mb-5 space-y-2">
                  {sources.map((s) => (
                    <li key={s.id} className="flex items-center gap-2 text-sm">
                      <RadioTower className="size-3.5 shrink-0 text-muted" />
                      <span className="truncate">{s.value}</span>
                      <Badge variant={s.status === "error" ? "accent" : "outline"} className="ml-auto shrink-0">
                        {s.status}
                      </Badge>
                    </li>
                  ))}
                  {sources.length === 0 && (
                    <li className="text-sm text-muted">
                      No sources yet — add one on the previous step.
                    </li>
                  )}
                </ul>
                <Button className="w-full" disabled={sources.length === 0} onClick={runScan}>
                  Run scan now
                  <ArrowRight className="size-4" />
                </Button>
              </CardContent>
            </Card>
          )}

          {phase === "running" && (
            <Card>
              <CardContent className="flex flex-col items-center gap-3 p-10 text-center">
                <Loader2 className="size-6 animate-spin text-primary" />
                <p className="text-sm font-medium">Scanning {sources.length} source{sources.length === 1 ? "" : "s"}…</p>
                <p className="max-w-xs text-[13px] text-muted">
                  Ingesting signals, then scoring them against {client.businessName}&apos;s
                  profile. This can take a few seconds per source.
                </p>
              </CardContent>
            </Card>
          )}

          {phase === "done" && summary && (
            <div className="space-y-4">
              <Card>
                <CardContent className="p-6">
                  <div className="mb-5 flex items-center gap-2">
                    {summary.status === "success" && (
                      <Badge variant="success">
                        <CheckCircle2 className="size-3" />
                        Scan succeeded
                      </Badge>
                    )}
                    {summary.status === "partial" && (
                      <Badge variant="accent">
                        <AlertTriangle className="size-3" />
                        Partial — some sources failed
                      </Badge>
                    )}
                    {summary.status === "failed" && (
                      <Badge variant="accent">
                        <XCircle className="size-3" />
                        Scan failed
                      </Badge>
                    )}
                  </div>

                  <div className="grid grid-cols-3 gap-3">
                    <Stat
                      icon={RadioTower}
                      label="Sources scanned"
                      value={summary.sourcesScanned}
                    />
                    <Stat
                      icon={Layers}
                      label="Signals ingested"
                      value={summary.signalsIngested}
                    />
                    <Stat
                      icon={Sparkles}
                      label="Recommendations"
                      value={summary.recommendationsGenerated}
                    />
                  </div>

                  {summary.errors.length > 0 && (
                    <div className="mt-5 space-y-2 border-t border-border pt-4">
                      <p className="text-[12px] font-medium text-muted">
                        Per-source errors ({summary.errors.length})
                      </p>
                      {summary.errors.map((e) => (
                        <div
                          key={e.sourceId}
                          className="rounded-lg bg-danger-soft px-3 py-2 text-[13px] text-danger"
                        >
                          <span className="font-medium">{sourceLabel(e.sourceId)}</span> —{" "}
                          {e.message}
                        </div>
                      ))}
                    </div>
                  )}
                </CardContent>
              </Card>

              <div className="flex items-center justify-between">
                <Button variant="outline" onClick={runScan}>
                  <RotateCcw className="size-3.5" />
                  Run again
                </Button>
                <Button onClick={() => router.push("/feed")}>
                  Continue to feed
                  <ArrowRight className="size-4" />
                </Button>
              </div>
            </div>
          )}
        </div>
      </main>
    </div>
  );
}

function Stat({
  icon: Icon,
  label,
  value,
}: {
  icon: React.ComponentType<{ className?: string }>;
  label: string;
  value: number;
}) {
  return (
    <div className="rounded-xl border border-border px-3 py-4 text-center">
      <Icon className="mx-auto mb-1.5 size-4 text-primary" />
      <p className="text-xl font-semibold">{value}</p>
      <p className="text-[11px] text-muted">{label}</p>
    </div>
  );
}
