import { motion } from "framer-motion";
import { AlertTriangle, Check, Highlighter, Lock, Quote, X } from "lucide-react";
import { MOTION_EASE, useReducedMotionPreference } from "../../../motion/system";
import { cn } from "../../../utils/cn";
import type { HydratedSourceItem } from "../synthesis.types";
import { getSourceItemPreviewText } from "../utils/synthesis.utils";

const HIGHLIGHT_STRIPE: Record<string, string> = {
  yellow: "bg-amber-400",
  green: "bg-emerald-500",
  blue: "bg-sky-500",
  pink: "bg-rose-500"
};

interface SelectedHighlightItemProps {
  item: HydratedSourceItem;
  selected?: boolean;
  compact?: boolean;
  showSourceTitle?: boolean;
  onToggle?: (item: HydratedSourceItem) => void;
  onRemove?: (item: HydratedSourceItem) => void;
  onCite?: (item: HydratedSourceItem) => void;
}

export function SelectedHighlightItem({
  item,
  selected = false,
  compact = false,
  showSourceTitle = false,
  onToggle,
  onRemove,
  onCite
}: SelectedHighlightItemProps) {
  const reducedMotion = useReducedMotionPreference();
  const isHighlight = item.itemType === "highlight";
  const preview = getSourceItemPreviewText(item);
  const stripeClass = isHighlight
    ? HIGHLIGHT_STRIPE[item.color ?? "yellow"] ?? HIGHLIGHT_STRIPE.yellow
    : "bg-[var(--accent-primary)]";

  if (compact) {
    return (
      <motion.div
        layout={reducedMotion ? false : "position"}
        initial={reducedMotion ? false : { opacity: 0, y: 4 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: reducedMotion ? 0.08 : 0.16, ease: MOTION_EASE.out }}
        className={cn(
          "group relative overflow-hidden rounded-xl pl-3.5 pr-3 py-2.5 text-xs",
          !item.available
            ? "border border-amber-500/40 bg-amber-500/10"
            : "synthesis-card synthesis-card-interactive"
        )}
      >
        <span
          aria-hidden="true"
          className={cn("absolute inset-y-2.5 left-1.5 w-[2.5px] rounded-full opacity-85", stripeClass)}
        />

        <div className="flex items-start justify-between gap-2.5">
          <div className="min-w-0 flex-1 space-y-1">
            <div className="flex flex-wrap items-center gap-1.5 text-[10.5px] text-content-muted">
              {isHighlight ? (
                <span className="inline-flex items-center gap-1 font-medium text-content-secondary">
                  <Highlighter className="h-3 w-3 text-content-accent" aria-hidden="true" />
                  Highlight
                </span>
              ) : (
                <span className="inline-flex items-center gap-1 font-medium text-content-secondary">
                  <Lock className="h-2.5 w-2.5" aria-hidden="true" />
                  Private note
                </span>
              )}
              {showSourceTitle && item.article?.title ? (
                <>
                  <span aria-hidden="true">·</span>
                  <span className="max-w-[11rem] truncate text-content-muted">
                    {item.article.title}
                  </span>
                </>
              ) : null}
              {!item.available ? (
                <span className="inline-flex items-center gap-1 text-amber-400">
                  <AlertTriangle className="h-3 w-3" aria-hidden="true" />
                  Unavailable
                </span>
              ) : null}
            </div>

            <p className="line-clamp-3 leading-relaxed text-content-primary">{preview}</p>
          </div>

          <div className="flex shrink-0 items-center gap-1">
            {onCite && item.available ? (
              <button
                type="button"
                onClick={() => onCite(item)}
                className="synthesis-input-clean inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-[10.5px] font-medium text-content-secondary transition-colors hover:border-accent hover:text-content-accent focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--focus-ring)]"
              >
                <Quote className="h-2.5 w-2.5" aria-hidden="true" />
                Cite
              </button>
            ) : null}
            {onRemove ? (
              <button
                type="button"
                onClick={() => onRemove(item)}
                aria-label={`Remove ${isHighlight ? "highlight" : "note"}`}
                className="grid h-6 w-6 place-items-center rounded-full text-content-muted opacity-75 transition-all hover:bg-surface-hover hover:text-content-primary hover:opacity-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--focus-ring)]"
              >
                <X className="h-3.5 w-3.5" aria-hidden="true" />
              </button>
            ) : null}
          </div>
        </div>
      </motion.div>
    );
  }

  return (
    <motion.button
      type="button"
      onClick={() => onToggle?.(item)}
      aria-pressed={selected}
      whileTap={reducedMotion ? undefined : { scale: 0.992 }}
      className={cn(
        "relative w-full overflow-hidden rounded-2xl pl-4 pr-3.5 py-3.5 text-left transition-all focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--focus-ring)]",
        selected
          ? "synthesis-card-selected"
          : "synthesis-card synthesis-card-interactive"
      )}
    >
      <span
        aria-hidden="true"
        className={cn("absolute inset-y-3 left-2 w-[3px] rounded-full opacity-85", stripeClass)}
      />

      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0 flex-1 space-y-1.5">
          <div className="flex flex-wrap items-center gap-2 text-[11px] text-content-muted">
            {isHighlight ? (
              <span className="inline-flex items-center gap-1 font-medium text-content-secondary">
                <Highlighter className="h-3 w-3 text-content-accent" aria-hidden="true" />
                Highlight
              </span>
            ) : (
              <span className="synthesis-card inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[10.5px] font-medium text-content-secondary">
                <Lock className="h-2.5 w-2.5" aria-hidden="true" />
                Private note
              </span>
            )}
            {showSourceTitle && item.article?.title ? (
              <>
                <span aria-hidden="true">·</span>
                <span className="truncate font-medium text-content-secondary">
                  {item.article.title}
                </span>
              </>
            ) : null}
            {item.createdAt ? (
              <>
                <span aria-hidden="true">·</span>
                <span>
                  {new Date(item.createdAt).toLocaleDateString(undefined, {
                    month: "short",
                    day: "numeric"
                  })}
                </span>
              </>
            ) : null}
          </div>

          <p className="text-[14px] leading-relaxed text-content-primary">{preview}</p>
        </div>

        <span
          aria-hidden="true"
          className={cn(
            "mt-0.5 grid h-5 w-5 shrink-0 place-items-center rounded-md border transition-all duration-150",
            selected
              ? "border-accent bg-[var(--accent-primary)] text-[var(--text-on-accent)] scale-105"
              : "border-strong bg-surface text-transparent"
          )}
        >
          <Check className="h-3.5 w-3.5" />
        </span>
      </div>
    </motion.button>
  );
}
