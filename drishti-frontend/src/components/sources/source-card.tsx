"use client";

import { Trash2, Lock } from "lucide-react";
import { cn } from "@/lib/utils";
import { sourceTypeConfig } from "@/lib/source-config";
import { Badge } from "@/components/ui/badge";
import type { Source } from "@/lib/types";

export function SourceCard({
  source,
  onRemove,
}: {
  source: Source;
  onRemove: (id: string) => void;
}) {
  const config = sourceTypeConfig(source.type);
  const Icon = config.icon;
  const needsKey = source.gated && !source.hasKey;

  return (
    <div className="group glass-soft flex animate-fade-up items-center gap-3 rounded-2xl p-4 transition-all hover:-translate-y-0.5 hover:border-primary/20 hover:bg-primary-soft hover:shadow-[var(--shadow-elevated)]">
      <span
        className={cn(
          "flex size-9 shrink-0 items-center justify-center rounded-xl ring-1 ring-inset",
          source.gated
            ? "bg-accent-soft text-accent ring-accent/10"
            : "bg-primary-soft text-primary ring-primary/10"
        )}
      >
        <Icon className="size-4" />
      </span>

      <div className="min-w-0 flex-1">
        <div className="flex items-center gap-2">
          <p className="truncate text-sm font-medium">{source.value}</p>
          {source.gated && <Lock className="size-3 shrink-0 text-muted" />}
        </div>
        <p className="text-[12px] text-muted">{config.label}</p>
      </div>

      {needsKey ? (
        <Badge variant="accent">Needs key</Badge>
      ) : (
        <Badge variant="success">Active</Badge>
      )}

      <button
        type="button"
        onClick={() => onRemove(source.id)}
        aria-label={`Remove ${source.value}`}
        className="flex size-8 shrink-0 items-center justify-center rounded-lg text-muted opacity-0 transition-all hover:bg-danger-soft hover:text-danger focus-visible:opacity-100 group-hover:opacity-100"
      >
        <Trash2 className="size-4" />
      </button>
    </div>
  );
}
