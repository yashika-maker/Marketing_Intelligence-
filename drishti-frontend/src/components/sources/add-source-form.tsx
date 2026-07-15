"use client";

import { useState } from "react";
import { Plus, Lock, ShieldCheck } from "lucide-react";
import { cn } from "@/lib/utils";
import { SOURCE_TYPES } from "@/lib/source-config";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { ApiError } from "@/lib/api";
import type { SourceType } from "@/lib/types";

export function AddSourceForm({
  onAdd,
  prefill,
}: {
  onAdd: (input: { type: SourceType; value: string; apiKey?: string }) => Promise<void>;
  prefill?: { type: SourceType; value: string } | null;
}) {
  const [type, setType] = useState<SourceType>(prefill?.type ?? "rss");
  const [value, setValue] = useState(prefill?.value ?? "");
  const [apiKey, setApiKey] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const config = SOURCE_TYPES.find((t) => t.type === type)!;

  function selectType(next: SourceType) {
    setType(next);
    setError(null);
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!value.trim()) {
      setError("Enter a value for this source.");
      return;
    }
    if (config.gated && !apiKey.trim()) {
      setError(`${config.label} requires an API key.`);
      return;
    }

    setSubmitting(true);
    setError(null);
    try {
      await onAdd({
        type,
        value: value.trim(),
        apiKey: apiKey.trim() || undefined,
      });
      setValue("");
      setApiKey("");
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Couldn't add that source.");
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <form onSubmit={handleSubmit} className="space-y-4">
      <div>
        <Label>Source type</Label>
        <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
          {SOURCE_TYPES.map((t) => {
            const Icon = t.icon;
            const active = t.type === type;
            return (
              <button
                key={t.type}
                type="button"
                onClick={() => selectType(t.type)}
                className={cn(
                  "flex flex-col items-center gap-1.5 rounded-xl border px-3 py-3 text-center transition-colors",
                  active
                    ? "border-primary bg-primary-soft text-primary"
                    : "border-border text-muted hover:border-primary/30 hover:text-foreground"
                )}
              >
                <Icon className="size-4" />
                <span className="text-[12px] font-medium">{t.label}</span>
              </button>
            );
          })}
        </div>
        <p className="mt-2 text-[12px] text-muted">{config.description}</p>
      </div>

      <div>
        <Label htmlFor="source-value">
          {type === "x" ? "Handle or search" : type === "news" ? "Topic or outlet" : "URL"}
        </Label>
        <Input
          id="source-value"
          value={value}
          onChange={(e) => {
            setValue(e.target.value);
            if (error) setError(null);
          }}
          placeholder={config.placeholder}
        />
      </div>

      {config.gated && (
        <div>
          <Label htmlFor="source-key">API key</Label>
          <div className="relative">
            <Lock className="pointer-events-none absolute left-3.5 top-1/2 size-4 -translate-y-1/2 text-muted" />
            <Input
              id="source-key"
              type="password"
              value={apiKey}
              onChange={(e) => {
                setApiKey(e.target.value);
                if (error) setError(null);
              }}
              placeholder="Paste provider API key"
              className="pl-10"
            />
          </div>
          <p className="mt-1.5 flex items-center gap-1.5 text-[12px] text-muted">
            <ShieldCheck className="size-3.5 shrink-0" />
            Encrypted at rest (AES-256-GCM) and metered per provider.
          </p>
        </div>
      )}

      {error && <p className="text-[13px] text-red-600">{error}</p>}

      <Button type="submit" variant="secondary" className="w-full" disabled={submitting}>
        <Plus className="size-4" />
        {submitting ? "Adding…" : "Add source"}
      </Button>
    </form>
  );
}
