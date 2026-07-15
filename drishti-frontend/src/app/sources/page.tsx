"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Eye, ArrowLeft, ArrowRight, Sparkles, AlertCircle } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { SourceCard } from "@/components/sources/source-card";
import { AddSourceForm } from "@/components/sources/add-source-form";
import { getStoredClient } from "@/lib/storage";
import { listSources, addSource as apiAddSource, removeSource as apiRemoveSource, ApiError } from "@/lib/api";
import { suggestionsForIndustry, sourceTypeConfig } from "@/lib/source-config";
import type { PersistedClient, Source, SourceType } from "@/lib/types";

export default function SourcesPage() {
  const router = useRouter();
  const [client, setClient] = useState<PersistedClient | null | undefined>(undefined);
  const [sources, setSources] = useState<Source[]>([]);
  const [sourcesLoading, setSourcesLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [prefill, setPrefill] = useState<{ type: SourceType; value: string } | null>(null);

  useEffect(() => {
    const stored = getStoredClient();
    setClient(stored);
    if (!stored) {
      setSourcesLoading(false);
      return;
    }
    listSources(stored.id)
      .then(setSources)
      .catch((err) => setLoadError(err instanceof ApiError ? err.message : "Couldn't load sources."))
      .finally(() => setSourcesLoading(false));
  }, []);

  async function handleAddSource(input: { type: SourceType; value: string; apiKey?: string }) {
    if (!client) return;
    const created = await apiAddSource(client.id, input);
    setSources((prev) => [created, ...prev]);
    setPrefill(null);
  }

  async function handleRemoveSource(id: string) {
    if (!client) return;
    const previous = sources;
    setSources((prev) => prev.filter((s) => s.id !== id)); // optimistic
    try {
      await apiRemoveSource(client.id, id);
    } catch (err) {
      setSources(previous); // roll back on failure
      setLoadError(err instanceof ApiError ? err.message : "Couldn't remove that source.");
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
          Source management needs a client to attach sources to. Start with onboarding first.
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

  const suggestions = suggestionsForIndustry(client.industry).filter(
    (s) => !sources.some((existing) => existing.value === s.value)
  );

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
        <Badge variant="outline">Step 2 of 4 · Sources</Badge>
      </header>

      <main className="flex flex-1 flex-col items-center px-4 py-10 sm:py-16">
        <div className="w-full max-w-4xl">
          <div className="mb-6 flex flex-wrap items-center justify-between gap-2">
            <div>
              <p className="text-[12px] text-muted">Client</p>
              <p className="text-lg font-semibold">{client.businessName}</p>
            </div>
            <Link
              href="/"
              className="inline-flex items-center gap-1 text-[13px] text-muted hover:text-foreground"
            >
              <ArrowLeft className="size-3.5" />
              Edit profile
            </Link>
          </div>

          {loadError && (
            <div className="mb-5 flex items-center gap-2 rounded-lg bg-red-50 px-3 py-2 text-[13px] text-red-700">
              <AlertCircle className="size-4 shrink-0" />
              {loadError}
            </div>
          )}

          <div className="grid gap-6 sm:grid-cols-5">
            <div className="sm:col-span-2">
              <Card>
                <CardHeader>
                  <CardTitle className="text-base">Add a source</CardTitle>
                  <CardDescription>
                    All source types run key-free in demo mode — RSS and web ingest directly, while
                    X and News pull live signals from Hacker News and Google News.
                  </CardDescription>
                </CardHeader>
                <CardContent>
                  <AddSourceForm onAdd={handleAddSource} prefill={prefill} />
                </CardContent>
              </Card>

              {suggestions.length > 0 && (
                <div className="mt-4">
                  <p className="mb-2 flex items-center gap-1.5 text-[12px] text-muted">
                    <Sparkles className="size-3.5" />
                    Suggested for {client.industry}
                  </p>
                  <div className="flex flex-wrap gap-2">
                    {suggestions.map((s) => {
                      const config = sourceTypeConfig(s.type);
                      const Icon = config.icon;
                      return (
                        <button
                          key={s.value}
                          type="button"
                          onClick={() => setPrefill(s)}
                          className="inline-flex items-center gap-1.5 rounded-full border border-border px-2.5 py-1 text-[12px] text-muted transition-colors hover:border-primary/40 hover:text-primary"
                        >
                          <Icon className="size-3" />
                          {s.value}
                        </button>
                      );
                    })}
                  </div>
                </div>
              )}
            </div>

            <div className="sm:col-span-3">
              <div className="mb-2 flex items-center justify-between">
                <p className="text-[13px] font-medium text-foreground/80">
                  {sourcesLoading ? "Loading sources…" : `${sources.length} source${sources.length === 1 ? "" : "s"}`}
                </p>
              </div>

              {!sourcesLoading && sources.length === 0 ? (
                <div className="flex flex-col items-center justify-center rounded-2xl border border-dashed border-border px-6 py-14 text-center">
                  <p className="text-sm font-medium">No sources yet</p>
                  <p className="mt-1 max-w-xs text-[13px] text-muted">
                    Add at least one source so Drishti has something to scan for {client.businessName}.
                  </p>
                </div>
              ) : (
                <div className="space-y-2.5">
                  {sources.map((source) => (
                    <SourceCard key={source.id} source={source} onRemove={handleRemoveSource} />
                  ))}
                </div>
              )}
            </div>
          </div>

          <div className="mt-8 flex items-center justify-between border-t border-border pt-6">
            <p className="text-[12px] text-muted">
              {sources.length === 0
                ? "Add a source to continue."
                : "You can add or remove sources anytime — this doesn't lock in."}
            </p>
            <Button
              disabled={sources.length === 0}
              onClick={() => router.push("/verify")}
            >
              Continue to verify
              <ArrowRight className="size-4" />
            </Button>
          </div>
        </div>
      </main>
    </div>
  );
}
