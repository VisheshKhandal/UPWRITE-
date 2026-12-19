import { CheckCircle2 } from "lucide-react";
import { cn } from "../../utils/cn";

const loopSteps = ["Read", "Save", "Understand", "Practice", "Reflect", "Write", "Publish"] as const;

export function LearningLoopStrip({ current, next }: { current: string; next?: string }) {
  const activeIndex = Math.max(0, loopSteps.findIndex((step) => step.toLowerCase() === current.toLowerCase()));

  return (
    <div
      className="glass-panel sidebar-scroll overflow-x-auto rounded-2xl p-2"
      aria-label="Learning loop"
    >
      <div className="flex min-w-max items-center gap-1.5">
        {loopSteps.map((step, index) => {
          const active = index === activeIndex;
          const complete = index < activeIndex;
          return (
            <div key={step} className="flex items-center gap-1.5">
              <span
                className={cn(
                  "inline-flex h-8 items-center gap-1.5 rounded-full px-3 text-xs font-semibold transition-[background-color,color,box-shadow,border-color] duration-200",
                  active &&
                    "bg-ink-950 text-white shadow-soft ring-1 ring-white/15 dark:bg-ink-100 dark:text-ink-950 dark:ring-black/10",
                  complete &&
                    "border border-accent/30 bg-accent-subtle text-content-accent",
                  !active &&
                    !complete &&
                    "bg-[color-mix(in_srgb,var(--bg-surface-subtle)_65%,transparent)] text-content-muted"
                )}
              >
                {complete ? <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" /> : null}
                {step}
                {active && next ? (
                  <span className="ml-1 hidden font-medium opacity-75 sm:inline">· Next: {next}</span>
                ) : null}
              </span>
              {index < loopSteps.length - 1 ? (
                <span className="h-px w-3 bg-border-subtle/80" aria-hidden="true" />
              ) : null}
            </div>
          );
        })}
      </div>
    </div>
  );
}
