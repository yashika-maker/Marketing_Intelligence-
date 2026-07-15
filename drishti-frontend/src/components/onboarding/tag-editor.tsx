"use client";

import { useState } from "react";
import { X, Plus } from "lucide-react";
import { cn } from "@/lib/utils";

export function TagEditor({
  tags,
  onChange,
  variant = "default",
  placeholder = "Add and press Enter",
}: {
  tags: string[];
  onChange: (tags: string[]) => void;
  variant?: "default" | "accent";
  placeholder?: string;
}) {
  const [draft, setDraft] = useState("");

  function commit() {
    const value = draft.trim();
    if (value && !tags.includes(value)) {
      onChange([...tags, value]);
    }
    setDraft("");
  }

  return (
    <div className="flex flex-wrap items-center gap-2">
      {tags.map((tag) => (
        <span
          key={tag}
          className={cn(
            "inline-flex animate-pop-in items-center gap-1.5 rounded-full px-2.5 py-1 text-[12px] font-medium ring-1 ring-inset transition-colors",
            variant === "accent"
              ? "bg-accent-soft text-accent ring-accent/10"
              : "bg-primary-soft text-primary ring-primary/10"
          )}
        >
          {tag}
          <button
            type="button"
            onClick={() => onChange(tags.filter((t) => t !== tag))}
            className="-mr-0.5 flex size-4 items-center justify-center rounded-full opacity-60 transition hover:bg-foreground/10 hover:opacity-100"
            aria-label={`Remove ${tag}`}
          >
            <X className="size-3" />
          </button>
        </span>
      ))}
      <span className="inline-flex items-center rounded-full border border-dashed border-border bg-white px-2 py-1 transition-colors focus-within:border-primary/50 focus-within:bg-primary-soft">
        <Plus className="size-3 text-muted mr-1" />
        <input
          value={draft}
          onChange={(e) => setDraft(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === "Enter") {
              e.preventDefault();
              commit();
            }
          }}
          onBlur={commit}
          placeholder={placeholder}
          className="bg-transparent text-[12px] outline-none placeholder:text-muted w-28"
        />
      </span>
    </div>
  );
}
