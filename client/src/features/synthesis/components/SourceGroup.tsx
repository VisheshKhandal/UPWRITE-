import { useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import { ChevronDown, ExternalLink } from "lucide-react";
import { Link } from "react-router-dom";
import { MOTION_EASE, useReducedMotionPreference } from "../../../motion/system";
import { cn } from "../../../utils/cn";
import type { HydratedSourceItem } from "../synthesis.types";
import { buildArticleRoute, type SourceGroupByArticle } from "../utils/synthesis.utils";
import { SelectedHighlightItem } from "./SelectedHighlightItem";

interface SourceGroupProps {
  group: SourceGroupByArticle;
  isSelected: (itemType: "highlight" | "note", itemId: string) => boolean;
  onToggleItem: (item: HydratedSourceItem) => void;
  onSelectAllInGroup: (items: HydratedSourceItem[]) => void;
  onDeselectAllInGroup: (items: HydratedSourceItem[]) => void;
  defaultOpen?: boolean;
}

export function SourceGroup({
  group,
  isSelected,
  onToggleItem,
  onSelectAllInGroup,
  onDeselectAllInGroup,
  defaultOpen = true
}: SourceGroupProps) {
  const reducedMotion = useReducedMotionPreference();
  const [expanded, setExpanded] = useState(defaultOpen);
  const selectedInGroup = group.items.filter((item) =>
    isSelected(item.itemType, item.itemId)
  ).length;
  const allSelected = selectedInGroup > 0 && selectedInGroup === group.items.length;
  const articleUrl = buildArticleRoute(group.article);

  return (
    <section className="border-b border-subtle pb-6 last:border-b-0">
      <div className="flex flex-wrap items-start justify-between gap-3 py-2">
        <button
          type="button"
          onClick={() => setExpanded((prev) => !prev)}
          aria-expanded={expanded}
          className="group flex min-w-0 flex-1 items-start gap-2.5 rounded-lg text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--focus-ring)]"
        >
          <ChevronDown
            className={cn(
              "mt-1 h-4 w-4 shrink-0 text-content-muted transition-transform duration-200 group-hover:text-content-primary",
              !expanded && "-rotate-90"
            )}
            aria-hidden="true"
          />
          <div className="min-w-0 flex-1">
            <h3 className="font-editorial text-lg font-semibold tracking-tight text-content-primary">
              {group.title}
            </h3>
            <div className="mt-0.5 flex flex-wrap items-center gap-x-2.5 gap-y-1 text-xs text-content-muted">
              {group.article?.author?.name ? <span>{group.article.author.name}</span> : null}
              {group.highlightsCount > 0 ? (
                <span>
                  {group.highlightsCount}{" "}
                  {group.highlightsCount === 1 ? "highlight" : "highlights"}
                </span>
              ) : null}
              {group.notesCount > 0 ? (
                <span>
                  {group.notesCount} {group.notesCount === 1 ? "note" : "notes"}
                </span>
              ) : null}
              {selectedInGroup > 0 ? (
                <span className="font-medium text-content-accent">
                  {selectedInGroup} selected
                </span>
              ) : null}
            </div>
          </div>
        </button>

        <div className="flex shrink-0 items-center gap-2">
          {articleUrl ? (
            <Link
              to={articleUrl}
              className="synthesis-input-clean inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-xs text-content-muted hover:text-content-primary"
            >
              Read
              <ExternalLink className="h-3 w-3" aria-hidden="true" />
            </Link>
          ) : null}
          <button
            type="button"
            onClick={() =>
              allSelected
                ? onDeselectAllInGroup(group.items)
                : onSelectAllInGroup(group.items)
            }
            className="synthesis-input-clean rounded-full px-3 py-1 text-xs font-medium text-content-secondary hover:border-accent hover:text-content-accent"
          >
            {allSelected ? "Clear group" : "Select all"}
          </button>
        </div>
      </div>

      <AnimatePresence initial={false}>
        {expanded ? (
          <motion.div
            initial={reducedMotion ? { opacity: 0 } : { opacity: 0, height: 0 }}
            animate={{ opacity: 1, height: "auto" }}
            exit={reducedMotion ? { opacity: 0 } : { opacity: 0, height: 0 }}
            transition={{ duration: reducedMotion ? 0.08 : 0.2, ease: MOTION_EASE.out }}
            className="overflow-hidden"
          >
            <div className="mt-3 grid gap-2.5 pl-6">
              {group.items.map((item) => (
                <SelectedHighlightItem
                  key={`${item.itemType}:${item.itemId}`}
                  item={item}
                  selected={isSelected(item.itemType, item.itemId)}
                  onToggle={onToggleItem}
                />
              ))}
            </div>
          </motion.div>
        ) : null}
      </AnimatePresence>
    </section>
  );
}
