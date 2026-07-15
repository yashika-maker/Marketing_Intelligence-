"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Eye, ArrowRight, RotateCcw, AlertCircle, CheckCircle2, Link2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Label } from "@/components/ui/label";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardHeader } from "@/components/ui/card";
import { ScanningState } from "@/components/onboarding/scanning-state";
import { TagEditor } from "@/components/onboarding/tag-editor";
import type { ClientProfile } from "@/lib/types";
import { setStoredClient } from "@/lib/storage";
import { scanWebsite, createClient, ApiError } from "@/lib/api";

type Step = "input" | "loading" | "result";

const EXAMPLE_URLS = ["notion.so", "allbirds.com", "duolingo.com"];

export default function OnboardingPage() {
  const router = useRouter();
  const [step, setStep] = useState<Step>("input");
  const [url, setUrl] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [profile, setProfile] = useState<ClientProfile | null>(null);
  const [saved, setSaved] = useState(false);
  const [continuing, setContinuing] = useState(false);
  const [continueError, setContinueError] = useState<string | null>(null);

  async function generateProfile(targetUrl: string) {
    setError(null);
    setStep("loading");
    try {
      const data = await scanWebsite(targetUrl);
      setProfile(data);
      setStep("result");
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Something went wrong.");
      setStep("input");
    }
  }

  function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!url.trim()) {
      setError("Enter a website URL to continue.");
      return;
    }
    generateProfile(url.trim());
  }

  function updateProfile<K extends keyof ClientProfile>(key: K, value: ClientProfile[K]) {
    setProfile((prev) => (prev ? { ...prev, [key]: value } : prev));
    setSaved(false);
  }

  function reset() {
    setStep("input");
    setProfile(null);
    setError(null);
    setSaved(false);
    setUrl("");
  }

  async function handleContinue() {
    if (!profile) return;
    setContinuing(true);
    setContinueError(null);
    try {
      const created = await createClient(profile);
      setStoredClient(created);
      setSaved(true);
      router.push("/sources");
    } catch (err) {
      setContinueError(err instanceof ApiError ? err.message : "Couldn't save this client.");
      setContinuing(false);
    }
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
        <Badge variant="outline">Step 1 of 4 · Onboarding</Badge>
      </header>

      <main className="flex flex-1 flex-col items-center px-4 py-10 sm:py-16">
        {step === "input" && (
          <div className="w-full max-w-md">
            <div className="mb-8 text-center">
              <Badge className="mb-4">Client onboarding</Badge>
              <h1 className="text-2xl font-semibold tracking-tight sm:text-[28px]">
                What business should Drishti watch?
              </h1>
              <p className="mt-3 text-[15px] leading-relaxed text-muted">
                Paste a website URL and Drishti will read it to draft a starting
                profile — industry, audience, tone, and keywords. You can edit
                everything before continuing.
              </p>
            </div>

            <Card>
              <CardContent className="p-6">
                <form onSubmit={handleSubmit} className="space-y-4">
                  <div>
                    <Label htmlFor="url">Website URL</Label>
                    <div className="relative">
                      <Link2 className="pointer-events-none absolute left-3.5 top-1/2 size-4 -translate-y-1/2 text-muted" />
                      <Input
                        id="url"
                        value={url}
                        onChange={(e) => {
                          setUrl(e.target.value);
                          if (error) setError(null);
                        }}
                        placeholder="e.g. acmecorp.com"
                        className="pl-10"
                        autoFocus
                      />
                    </div>
                  </div>

                  {error && (
                    <div className="flex items-center gap-2 rounded-lg bg-red-50 px-3 py-2 text-[13px] text-red-700">
                      <AlertCircle className="size-4 shrink-0" />
                      {error}
                    </div>
                  )}

                  <Button type="submit" className="w-full" size="lg">
                    Generate profile
                    <ArrowRight className="size-4" />
                  </Button>
                </form>

                <div className="mt-5 flex flex-wrap items-center gap-2 border-t border-border pt-4">
                  <span className="text-[12px] text-muted">Try:</span>
                  {EXAMPLE_URLS.map((example) => (
                    <button
                      key={example}
                      type="button"
                      onClick={() => setUrl(example)}
                      className="rounded-full border border-border px-2.5 py-1 text-[12px] text-muted transition-colors hover:border-primary/40 hover:text-primary"
                    >
                      {example}
                    </button>
                  ))}
                </div>
              </CardContent>
            </Card>
          </div>
        )}

        {step === "loading" && <ScanningState url={url} />}

        {step === "result" && profile && (
          <div className="w-full max-w-3xl">
            <div className="mb-5 flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <Badge variant="success">
                  <CheckCircle2 className="size-3" />
                  Profile generated
                </Badge>
                <span className="text-[12px] text-muted">
                  Scanned {profile.sourcesScanned} sources · {profile.confidence}% confidence
                </span>
              </div>
              <button
                type="button"
                onClick={reset}
                className="inline-flex items-center gap-1 text-[13px] text-muted hover:text-foreground"
              >
                <RotateCcw className="size-3.5" />
                Start over
              </button>
            </div>

            <Card>
              <CardHeader className="pb-2">
                <p className="text-[13px] text-muted">
                  Review what Drishti found for <span className="text-foreground font-medium">{profile.url}</span>. Everything below is editable.
                </p>
              </CardHeader>
              <CardContent className="space-y-5">
                <div className="grid gap-4 sm:grid-cols-2">
                  <div>
                    <Label htmlFor="businessName">Business name</Label>
                    <Input
                      id="businessName"
                      value={profile.businessName}
                      onChange={(e) => updateProfile("businessName", e.target.value)}
                    />
                  </div>
                  <div>
                    <Label htmlFor="industry">Industry</Label>
                    <Input
                      id="industry"
                      value={profile.industry}
                      onChange={(e) => updateProfile("industry", e.target.value)}
                    />
                  </div>
                </div>

                <div>
                  <Label htmlFor="tagline">Tagline</Label>
                  <Input
                    id="tagline"
                    value={profile.tagline}
                    onChange={(e) => updateProfile("tagline", e.target.value)}
                  />
                </div>

                <div>
                  <Label htmlFor="description">Description</Label>
                  <Textarea
                    id="description"
                    rows={3}
                    value={profile.description}
                    onChange={(e) => updateProfile("description", e.target.value)}
                  />
                </div>

                <div>
                  <Label htmlFor="audience">Target audience</Label>
                  <Textarea
                    id="audience"
                    rows={2}
                    value={profile.targetAudience}
                    onChange={(e) => updateProfile("targetAudience", e.target.value)}
                  />
                </div>

                <div>
                  <Label>Brand tone</Label>
                  <TagEditor
                    tags={profile.tone}
                    onChange={(tags) => updateProfile("tone", tags)}
                  />
                </div>

                <div>
                  <Label>Keywords</Label>
                  <TagEditor
                    tags={profile.keywords}
                    onChange={(tags) => updateProfile("keywords", tags)}
                    variant="accent"
                  />
                </div>
              </CardContent>
            </Card>

            {continueError && (
              <div className="mt-4 flex items-center gap-2 rounded-lg bg-red-50 px-3 py-2 text-[13px] text-red-700">
                <AlertCircle className="size-4 shrink-0" />
                {continueError}
              </div>
            )}

            <div className="mt-5 flex items-center justify-between">
              <p className="text-[12px] text-muted">
                {saved
                  ? "Saved. Taking you to source management…"
                  : "Not seeing it right? Edit any field above before continuing."}
              </p>
              <div className="flex gap-2">
                <Button variant="outline" onClick={() => generateProfile(profile.url)} disabled={continuing}>
                  <RotateCcw className="size-3.5" />
                  Regenerate
                </Button>
                <Button onClick={handleContinue} disabled={continuing}>
                  {continuing ? "Saving…" : "Continue"}
                  <ArrowRight className="size-4" />
                </Button>
              </div>
            </div>
          </div>
        )}
      </main>
    </div>
  );
}
