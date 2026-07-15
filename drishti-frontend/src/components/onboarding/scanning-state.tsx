"use client";

import { useEffect, useState } from "react";
import { Search, Sparkles, FileText, Check, Loader2 } from "lucide-react";
import { cn } from "@/lib/utils";

const STEPS = [
  { icon: Search, label: "Reading site content" },
  { icon: Sparkles, label: "Identifying industry & audience" },
  { icon: FileText, label: "Drafting client profile" },
];

export function ScanningState({ url }: { url: string }) {
  const [active, setActive] = useState(0);

  useEffect(() => {
    const id = setInterval(() => {
      setActive((prev) => Math.min(prev + 1, STEPS.length - 1));
    }, 800);
    return () => clearInterval(id);
  }, []);

  return (
    <div className="w-full max-w-md animate-scale-in">
      <div className="glass ring-gradient relative overflow-hidden rounded-3xl p-8">
        <div className="pointer-events-none absolute inset-x-0 top-0 h-2/3 bg-gradient-to-b from-primary/[0.09] via-primary/[0.03] to-transparent animate-scan-sweep" />

        <div className="relative">
          <div className="mb-6 flex items-center gap-3">
            <span className="flex size-10 items-center justify-center rounded-xl bg-primary-soft text-primary">
              <Loader2 className="size-5 animate-spin" />
            </span>
            <div className="min-w-0">
              <p className="text-[12px] font-medium uppercase tracking-wide text-muted">
                Scanning
              </p>
              <p className="truncate font-medium text-foreground">{url}</p>
            </div>
          </div>

          <div className="space-y-2">
            {STEPS.map((step, i) => {
              const Icon = step.icon;
              const state =
                i < active ? "done" : i === active ? "active" : "pending";
              return (
                <div
                  key={step.label}
                  className={cn(
                    "flex items-center gap-3 rounded-xl px-3 py-2.5 transition-colors",
                    state === "active" && "bg-primary-soft/50"
                  )}
                >
                  <span
                    className={cn(
                      "flex size-8 shrink-0 items-center justify-center rounded-full transition-colors",
                      state === "pending" && "bg-foreground/[0.06] text-muted",
                      state === "active" && "bg-primary text-primary-foreground",
                      state === "done" && "bg-success/20 text-success"
                    )}
                  >
                    {state === "done" ? (
                      <Check className="size-4" />
                    ) : (
                      <Icon
                        className={cn(
                          "size-4",
                          state === "active" && "animate-pulse"
                        )}
                      />
                    )}
                  </span>
                  <span
                    className={cn(
                      "text-sm transition-colors",
                      state === "pending" ? "text-muted" : "text-foreground",
                      state === "active" && "font-medium"
                    )}
                  >
                    {step.label}
                    {state === "active" ? "…" : ""}
                  </span>
                </div>
              );
            })}
          </div>
        </div>
      </div>
    </div>
  );
}
