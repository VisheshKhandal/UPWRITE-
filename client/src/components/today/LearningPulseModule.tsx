import { ArrowRight, Bookmark, Highlighter, Layers3, Sparkles } from "lucide-react";
import { motion } from "framer-motion";
import { Link } from "react-router-dom";
import { MOTION_DURATION, useReducedMotionPreference } from "../../motion/system";
import { cn } from "../../utils/cn";

interface LearningPulseModuleProps {
  isAuthenticated: boolean;
  dueCardsCount: number;
  totalCardsCount: number;
  highlightsCount: number;
  savedCount: number;
  isLoading?: boolean;
  onRequireAuth: (targetPath: string, message: string) => void;
}

const LOOP_PILLS = ["Read", "Highlight", "Synthesize", "Review"] as const;

export const LearningPulseModule = ({
  isAuthenticated,
  dueCardsCount,
  totalCardsCount,
  highlightsCount,
  savedCount,
  isLoading = false,
  onRequireAuth
}: LearningPulseModuleProps) => {
  const reducedMotion = useReducedMotionPreference();

  if (isLoading) {
    return (
      <section
        aria-label="Learning pulse"
        aria-busy="true"
        className="rounded-lg border border-subtle bg-surface p-3.5"
      >
        <div className="flex items-center justify-between">
          <div className="h-3.5 w-24 animate-pulse rounded-xs bg-surface-subtle" />
          <div className="h-4 w-14 animate-pulse rounded-full bg-surface-subtle" />
        </div>
        <div className="mt-3 grid grid-cols-3 gap-2">
          {[0, 1, 2].map((i) => (
            <div key={i} className="h-12 animate-pulse rounded-md bg-surface-subtle" />
          ))}
        </div>
      </section>
    );
  }

  if (!isAuthenticated) {
    return (
      <section
        aria-label="Daily learning loop"
        className="rounded-lg border border-subtle bg-surface p-3.5 transition-colors hover:border-default/60"
      >
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-1.5 text-xs font-semibold text-content-secondary">
            <Layers3 className="h-3.5 w-3.5 text-content-accent" aria-hidden="true" />
            <h2>Learning pulse</h2>
          </div>
          <span className="rounded-full bg-accent-subtle px-2 py-0.5 text-[10px] font-semibold text-content-accent">
            Daily loop
          </span>
        </div>

        <div className="mt-2.5 flex flex-wrap items-center gap-1">
          {LOOP_PILLS.map((step, index) => (
            <span key={step} className="inline-flex items-center gap-1 text-[11px] font-medium text-content-secondary">
              <span className="rounded-sm border border-subtle bg-surface-subtle px-1.5 py-0.5">
                {step}
              </span>
              {index < LOOP_PILLS.length - 1 ? (
                <span className="text-content-muted/70" aria-hidden="true">→</span>
              ) : null}
            </span>
          ))}
        </div>

        <button
          type="button"
          onClick={() => onRequireAuth("/learn", "Sign in to review flashcards, highlights, and saved reads.")}
          className="mt-3 inline-flex h-8 w-full items-center justify-center gap-1.5 rounded-md border border-subtle bg-surface-elevated px-3 text-xs font-medium text-content-primary transition-colors hover:border-accent/50 hover:bg-surface-hover focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--focus-ring)]"
        >
          <span>Sync your learning loop</span>
          <ArrowRight className="h-3.5 w-3.5 text-content-accent" aria-hidden="true" />
        </button>
      </section>
    );
  }

  const hasDue = dueCardsCount > 0;
  const ctaHref = hasDue ? "/learn?session=due" : "/learn";
  const ctaLabel = hasDue
    ? `Review ${dueCardsCount} due ${dueCardsCount === 1 ? "card" : "cards"}`
    : totalCardsCount > 0
      ? `Practice ${totalCardsCount} ${totalCardsCount === 1 ? "card" : "cards"}`
      : "Open Learn studio";

  const metrics = [
    {
      label: "Due",
      value: dueCardsCount,
      to: hasDue ? "/learn?session=due" : "/learn",
      icon: Layers3,
      accent: hasDue
    },
    {
      label: "Highlights",
      value: highlightsCount,
      to: "/library",
      icon: Highlighter,
      accent: false
    },
    {
      label: "Saved",
      value: savedCount,
      to: "/library",
      icon: Bookmark,
      accent: false
    }
  ] as const;

  return (
    <section
      aria-label="Learning pulse"
      className="rounded-lg border border-subtle bg-surface p-3.5 transition-[border-color,box-shadow] duration-200 hover:border-default/60"
    >
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-1.5 text-xs font-semibold text-content-secondary">
          <Sparkles className="h-3.5 w-3.5 text-content-accent" aria-hidden="true" />
          <h2>Learning pulse</h2>
        </div>
        <span
          className={cn(
            "rounded-full px-2 py-0.5 text-[10px] font-semibold tabular-nums",
            hasDue
              ? "bg-accent-subtle text-content-accent"
              : "bg-surface-subtle text-content-muted"
          )}
        >
          {hasDue ? `${dueCardsCount} due` : "Up to date"}
        </span>
      </div>

      <div className="mt-2.5 grid grid-cols-3 gap-1.5">
        {metrics.map((metric) => (
          <motion.div
            key={metric.label}
            whileTap={reducedMotion ? undefined : { scale: 0.97 }}
            transition={{ duration: MOTION_DURATION.press }}
          >
            <Link
              to={metric.to}
              className={cn(
                "group flex flex-col rounded-md border px-2.5 py-2 transition-[background-color,border-color] duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--focus-ring)]",
                metric.accent
                  ? "border-accent/35 bg-accent-subtle/60 hover:border-accent/65 hover:bg-accent-subtle"
                  : "border-subtle/80 bg-surface-subtle/60 hover:border-strong/50 hover:bg-surface-hover"
              )}
            >
              <span className="flex items-center justify-between gap-1">
                <span
                  className={cn(
                    "text-sm font-semibold tabular-nums leading-none",
                    metric.accent ? "text-content-accent" : "text-content-primary"
                  )}
                >
                  {metric.value}
                </span>
                <metric.icon
                  className={cn(
                    "h-3 w-3 shrink-0 transition-colors",
                    metric.accent
                      ? "text-content-accent"
                      : "text-content-muted group-hover:text-content-primary"
                  )}
                  aria-hidden="true"
                />
              </span>
              <span className="mt-1 truncate text-[10px] font-medium text-content-muted">
                {metric.label}
              </span>
            </Link>
          </motion.div>
        ))}
      </div>

      <div className="mt-2.5">
        <Link
          to={ctaHref}
          className={cn(
            "group/pulse inline-flex h-8 w-full items-center justify-between rounded-md px-2.5 text-xs font-semibold transition-[background-color,border-color,color,transform] duration-150 active:scale-[0.985] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--focus-ring)]",
            hasDue
              ? "border border-accent/35 bg-accent-subtle text-content-accent hover:border-accent/60 hover:bg-accent-subtle/90"
              : "border border-subtle bg-surface-elevated text-content-secondary hover:bg-surface-hover hover:text-content-primary"
          )}
        >
          <span className="truncate">{ctaLabel}</span>
          <ArrowRight
            className="h-3.5 w-3.5 shrink-0 transition-transform duration-150 group-hover/pulse:translate-x-0.5"
            aria-hidden="true"
          />
        </Link>
      </div>
    </section>
  );
};
