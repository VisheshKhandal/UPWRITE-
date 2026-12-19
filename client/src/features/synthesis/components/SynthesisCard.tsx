import { useRef, useState } from "react";
import { motion } from "framer-motion";
import { Archive, BookOpen, CheckCircle2, ExternalLink, MoreHorizontal, RotateCcw, Sparkles, Trash2 } from "lucide-react";
import { Link } from "react-router-dom";
import { Badge } from "../../../components/ui/Badge";
import { FloatingDropdown } from "../../../components/ui/FloatingDropdown";
import { MOTION_EASE, useReducedMotionPreference } from "../../../motion/system";
import { cn } from "../../../utils/cn";
import type { SynthesisSummaryItem } from "../synthesis.types";
import { formatRelativeSavedTime, STATUS_LABELS } from "../utils/synthesis.utils";

interface SynthesisCardProps {
  synthesis: SynthesisSummaryItem;
  index?: number;
  compact?: boolean;
  onArchive?: (id: string) => void;
  onRestore?: (id: string) => void;
  onDelete?: (synthesis: SynthesisSummaryItem) => void;
}

export function SynthesisCard({
  synthesis,
  index = 0,
  compact = false,
  onArchive,
  onRestore,
  onDelete
}: SynthesisCardProps) {
  const reducedMotion = useReducedMotionPreference();
  const [menuOpen, setMenuOpen] = useState(false);
  const triggerRef = useRef<HTMLButtonElement | null>(null);
  const close = () => setMenuOpen(false);

  const isPublished = synthesis.status === "published";
  const isArchived = synthesis.status === "archived";
  const tags = Array.isArray(synthesis.tags) ? synthesis.tags : [];
  const sourcesCount =
    synthesis.sourceItemsCount || synthesis.sourcesCount || synthesis.sourceCount || 0;
  const sectionsCount = synthesis.sectionsCount ?? 0;

  return (
    <motion.article
      initial={reducedMotion ? false : { opacity: 0, y: 8 }}
      animate={{ opacity: 1, y: 0 }}
      transition={
        reducedMotion
          ? { duration: 0 }
          : { duration: 0.2, delay: Math.min(index * 0.04, 0.24), ease: MOTION_EASE.out }
      }
      className={cn(
        "synthesis-card synthesis-card-interactive group relative flex flex-col justify-between gap-3.5 rounded-2xl",
        compact ? "p-4" : "p-5"
      )}
    >
      <div className="space-y-2.5">
        <div className="flex items-start justify-between gap-2">
          <div className="flex flex-wrap items-center gap-2 text-[11px]">
            <span
              className={cn(
                "inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 font-medium",
                isPublished
                  ? "synthesis-card-selected text-content-accent"
                  : isArchived
                    ? "bg-surface-subtle text-content-muted"
                    : "synthesis-input-clean text-content-secondary"
              )}
            >
              {isPublished ? (
                <CheckCircle2 className="h-3 w-3" aria-hidden="true" />
              ) : (
                <Sparkles className="h-3 w-3 text-content-accent" aria-hidden="true" />
              )}
              {STATUS_LABELS[synthesis.status]}
            </span>

            {synthesis.hasReflection ? (
              <Badge className="text-[10.5px]">Reflection</Badge>
            ) : null}

            <span className="text-content-muted">
              {formatRelativeSavedTime(synthesis.updatedAt)}
            </span>
          </div>

          <button
            ref={triggerRef}
            type="button"
            onClick={() => setMenuOpen((prev) => !prev)}
            aria-expanded={menuOpen}
            aria-haspopup="menu"
            aria-label={`More actions for ${synthesis.title}`}
            className="grid h-7 w-7 place-items-center rounded-lg text-content-muted transition-colors hover:bg-surface-hover hover:text-content-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--focus-ring)]"
          >
            <MoreHorizontal className="h-4 w-4" aria-hidden="true" />
          </button>

          <FloatingDropdown
            isOpen={menuOpen}
            onClose={close}
            triggerRef={triggerRef}
            align="right"
            minWidth="min-w-[11rem]"
          >
            <div className="p-1 text-xs">
              <Link
                to={`/synthesis/${synthesis._id}`}
                onClick={close}
                className="flex w-full items-center gap-2 rounded-lg px-2.5 py-2 text-content-primary hover:bg-surface-hover"
              >
                <BookOpen className="h-3.5 w-3.5 text-content-muted" aria-hidden="true" />
                Open workspace
              </Link>
              {isPublished ? (
                <Link
                  to={`/synthesis/public/${synthesis._id}`}
                  onClick={close}
                  className="flex w-full items-center gap-2 rounded-lg px-2.5 py-2 text-content-primary hover:bg-surface-hover"
                >
                  <ExternalLink className="h-3.5 w-3.5 text-content-muted" aria-hidden="true" />
                  View public page
                </Link>
              ) : null}
              {!isArchived && onArchive ? (
                <button
                  type="button"
                  onClick={() => {
                    close();
                    onArchive(synthesis._id);
                  }}
                  className="flex w-full items-center gap-2 rounded-lg px-2.5 py-2 text-left text-content-secondary hover:bg-surface-hover"
                >
                  <Archive className="h-3.5 w-3.5" aria-hidden="true" />
                  Archive
                </button>
              ) : null}
              {isArchived && onRestore ? (
                <button
                  type="button"
                  onClick={() => {
                    close();
                    onRestore(synthesis._id);
                  }}
                  className="flex w-full items-center gap-2 rounded-lg px-2.5 py-2 text-left text-content-secondary hover:bg-surface-hover"
                >
                  <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
                  Restore to drafts
                </button>
              ) : null}
              {onDelete ? (
                <button
                  type="button"
                  onClick={() => {
                    close();
                    onDelete(synthesis);
                  }}
                  className="flex w-full items-center gap-2 rounded-lg px-2.5 py-2 text-left text-red-400 hover:bg-red-500/10"
                >
                  <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                  Delete
                </button>
              ) : null}
            </div>
          </FloatingDropdown>
        </div>

        <Link
          to={`/synthesis/${synthesis._id}`}
          className="block rounded-lg focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--focus-ring)]"
        >
          <h3 className="font-editorial text-xl font-semibold leading-snug tracking-tight text-content-primary transition-colors group-hover:text-content-accent">
            {synthesis.title || "Untitled Synthesis"}
          </h3>
          {synthesis.description && !compact ? (
            <p className="mt-1.5 line-clamp-2 text-sm leading-relaxed text-content-secondary">
              {synthesis.description}
            </p>
          ) : null}
        </Link>
      </div>

      <div className="flex flex-wrap items-center justify-between gap-2 border-t border-subtle pt-3 text-xs text-content-muted tabular-nums">
        <div className="flex flex-wrap items-center gap-2.5">
          <span>
            {sourcesCount} {sourcesCount === 1 ? "source" : "sources"}
          </span>
          <span aria-hidden="true">·</span>
          <span>
            {sectionsCount} {sectionsCount === 1 ? "section" : "sections"}
          </span>
          {typeof synthesis.sourceItemsCount === "number" ? (
            <>
              <span aria-hidden="true">·</span>
              <span>
                {synthesis.sourceItemsCount}{" "}
                {synthesis.sourceItemsCount === 1 ? "excerpt" : "excerpts"}
              </span>
            </>
          ) : null}
        </div>

        {tags.length > 0 && !compact ? (
          <div className="flex flex-wrap gap-1.5">
            {tags.slice(0, 3).map((tag) => (
              <span
                key={tag}
                className="rounded-full bg-surface-subtle px-2 py-0.5 text-[10.5px] text-content-muted"
              >
                #{tag}
              </span>
            ))}
          </div>
        ) : null}
      </div>
    </motion.article>
  );
}
