import { useMemo } from "react";
import { AlertTriangle, BookOpen, ExternalLink, Plus } from "lucide-react";
import { Link } from "react-router-dom";
import { Button } from "../../../components/ui/Button";
import type { HydratedSourceItem } from "../synthesis.types";
import { buildArticleRoute, groupSourcesByArticle } from "../utils/synthesis.utils";
import { SelectedHighlightItem } from "./SelectedHighlightItem";

interface SynthesisSourcePanelProps {
  hydratedSources: HydratedSourceItem[];
  missingSourceCount: number;
  activeSectionTitle?: string;
  readOnly?: boolean;
  onAddSourcesClick: () => void;
  onRemoveSource: (item: HydratedSourceItem) => void;
  onCiteSource?: (item: HydratedSourceItem) => void;
}

export function SynthesisSourcePanel({
  hydratedSources,
  missingSourceCount,
  activeSectionTitle,
  readOnly = false,
  onAddSourcesClick,
  onRemoveSource,
  onCiteSource
}: SynthesisSourcePanelProps) {
  const groups = useMemo(() => groupSourcesByArticle(hydratedSources), [hydratedSources]);

  return (
    <div className="space-y-4 text-xs">
      <div className="flex items-center justify-between gap-2">
        <div className="min-w-0">
          <p className="font-semibold text-content-primary">
            Attached Material ({hydratedSources.length})
          </p>
          <p className="truncate text-[11px] text-content-muted">
            {activeSectionTitle
              ? `Cite directly into “${activeSectionTitle}”`
              : "Focus a section to insert citations"}
          </p>
        </div>

        {!readOnly ? (
          <Button
            type="button"
            size="sm"
            variant="secondary"
            onClick={onAddSourcesClick}
            className="h-7 shrink-0 gap-1 rounded-full px-3 text-[11px]"
          >
            <Plus className="h-3.5 w-3.5 text-content-accent" aria-hidden="true" />
            Add
          </Button>
        ) : null}
      </div>

      {missingSourceCount > 0 ? (
        <div className="flex items-start gap-2 rounded-xl border border-amber-500/40 bg-amber-500/10 p-3 text-[11px] text-amber-200">
          <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0" aria-hidden="true" />
          <p>
            {missingSourceCount}{" "}
            {missingSourceCount === 1 ? "item was" : "items were"} deleted or is no longer
            accessible. Saved citations keep historical snapshots where permitted.
          </p>
        </div>
      ) : null}

      {hydratedSources.length === 0 ? (
        <div className="synthesis-card rounded-2xl p-5 text-center space-y-2.5">
          <BookOpen className="mx-auto h-5 w-5 text-content-muted" aria-hidden="true" />
          <p className="font-medium text-content-secondary">No sources attached yet</p>
          <p className="text-[11px] leading-relaxed text-content-muted">
            Pull in highlights or private notes from multiple articles to organize ideas and back up claims.
          </p>
          {!readOnly ? (
            <Button
              type="button"
              size="sm"
              variant="secondary"
              onClick={onAddSourcesClick}
              className="gap-1.5 rounded-full"
            >
              <Plus className="h-3.5 w-3.5" aria-hidden="true" />
              Attach Highlights & Notes
            </Button>
          ) : null}
        </div>
      ) : (
        <div className="space-y-5">
          {groups.map((group) => {
            const articleRoute = buildArticleRoute(group.article);
            return (
              <div key={group.sourceId} className="space-y-2">
                <div className="flex items-start justify-between gap-2 border-b border-subtle pb-2">
                  <div className="min-w-0">
                    <p className="font-editorial text-[14px] font-semibold leading-snug text-content-primary">
                      {group.title}
                    </p>
                    <p className="mt-0.5 text-[11px] text-content-muted">
                      {group.article?.author?.name ? `${group.article.author.name} · ` : ""}
                      {group.items.length} {group.items.length === 1 ? "item" : "items"}
                    </p>
                  </div>
                  {articleRoute ? (
                    <Link
                      to={articleRoute}
                      aria-label={`Open ${group.title}`}
                      className="mt-0.5 shrink-0 text-content-muted transition-colors hover:text-content-accent"
                    >
                      <ExternalLink className="h-3.5 w-3.5" aria-hidden="true" />
                    </Link>
                  ) : null}
                </div>

                <div className="space-y-2">
                  {group.items.map((item) => (
                    <SelectedHighlightItem
                      key={`${item.itemType}:${item.itemId}`}
                      item={item}
                      compact
                      onCite={onCiteSource && !readOnly ? onCiteSource : undefined}
                      onRemove={!readOnly ? onRemoveSource : undefined}
                    />
                  ))}
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
