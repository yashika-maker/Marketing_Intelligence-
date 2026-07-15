import { Eye } from "lucide-react";
import { cn } from "@/lib/utils";

const STEPS = ["Onboard", "Sources", "Verify", "Feed"];

export function AppHeader({ current = 1 }: { current?: number }) {
  return (
    <header className="sticky top-0 z-30 px-4 pt-4 sm:px-6">
      <div className="glass-nav ring-gradient mx-auto flex w-full max-w-6xl items-center justify-between rounded-2xl border border-border px-4 py-2.5 shadow-[var(--shadow-sm)] sm:px-5">
        <div className="flex items-center gap-2.5">
          <span className="relative flex size-9 items-center justify-center rounded-xl bg-gradient-to-br from-primary via-accent to-teal text-primary-foreground shadow-[var(--shadow-glow)]">
            <Eye className="size-[18px]" />
          </span>
          <div className="leading-tight">
            <p className="font-display text-[15px] font-semibold tracking-tight">
              Drishti
            </p>
            <p className="-mt-0.5 font-mono text-[10px] uppercase tracking-[0.14em] text-muted">
              MarketSutra
            </p>
          </div>
        </div>

        <Stepper current={current} />

        <span className="font-mono text-[12px] font-medium text-muted sm:hidden">
          Step {current}
          <span className="text-muted/50"> / {STEPS.length}</span>
        </span>
      </div>
    </header>
  );
}

function Stepper({ current }: { current: number }) {
  return (
    <div className="hidden items-center gap-1 sm:flex">
      {STEPS.map((label, i) => {
        const step = i + 1;
        const state =
          step < current ? "done" : step === current ? "active" : "todo";
        return (
          <div key={label} className="flex items-center gap-1">
            <span
              className={cn(
                "flex items-center gap-1.5 rounded-full px-3 py-1.5 text-[12px] font-medium transition-colors",
                state === "active" &&
                  "bg-gradient-to-r from-primary to-accent text-white shadow-[var(--shadow-glow)]",
                state === "done" && "text-foreground/70",
                state === "todo" && "text-muted/70"
              )}
            >
              <span
                className={cn(
                  "flex size-4 items-center justify-center rounded-full text-[10px] font-semibold",
                  state === "active" && "bg-white/25 text-white",
                  state === "done" && "bg-success/20 text-success",
                  state === "todo" && "bg-foreground/[0.06] text-muted"
                )}
              >
                {state === "done" ? "✓" : step}
              </span>
              {label}
            </span>
            {step < STEPS.length && (
              <span
                className={cn(
                  "h-px w-4",
                  step < current ? "bg-success/40" : "bg-foreground/10"
                )}
              />
            )}
          </div>
        );
      })}
    </div>
  );
}
