import { ArrowUpRight, BookOpen, Layers, Sparkles } from "lucide-react";
import { Link } from "react-router-dom";
import { Avatar } from "../../../components/ui/Avatar";
import { getImageSrc } from "../../../utils/image";
import type { ImageAsset } from "../../../types/models";
import type { PublicSynthesisSummary } from "../synthesis.types";
import { formatRelativeSavedTime } from "../utils/synthesis.utils";

interface PublicSynthesisRowProps {
  synthesis: PublicSynthesisSummary;
  compact?: boolean;
}

export function PublicSynthesisRow({ synthesis, compact = false }: PublicSynthesisRowProps) {
  const tags = Array.isArray(synthesis.tags) ? synthesis.tags : [];
  const sourcesCount = synthesis.sourceItemsCount || synthesis.sourcesCount || 0;
  const sectionsCount = synthesis.sectionsCount ?? 0;
  const publishedLabel = synthesis.publishedAt
    ? formatRelativeSavedTime(synthesis.publishedAt)
    : formatRelativeSavedTime(synthesis.updatedAt);

  return (
    <article className="group py-5 transition-colors first:pt-3">
      <div className="space-y-2">
        <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1 text-xs text-content-muted">
          <span className="inline-flex items-center gap-1 rounded-full bg-accent-subtle px-2 py-0.5 text-[11px] font-medium text-content-accent">
            <Sparkles className="h-3 w-3" aria-hidden="true" />
            Synthesis
          </span>
          {synthesis.author ? (
            <Link
              to={synthesis.author.username ? `/profile/${synthesis.author.username}` : "#"}
              className="inline-flex items-center gap-1.5 font-medium text-content-secondary hover:text-content-primary"
            >
              <Avatar
                src={
                  typeof synthesis.author.avatar === "string"
                    ? synthesis.author.avatar
                    : getImageSrc(synthesis.author.avatar as ImageAsset | undefined)
                }
                name={synthesis.author.name}
                size="xs"
              />
              <span>{synthesis.author.name}</span>
            </Link>
          ) : null}
          {publishedLabel ? (
            <>
              <span aria-hidden="true">·</span>
              <span>{publishedLabel}</span>
            </>
          ) : null}
        </div>

        <Link
          to={`/synthesis/public/${synthesis._id}`}
          className="block rounded-lg focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--focus-ring)]"
        >
          <div className="flex items-start justify-between gap-3">
            <h3 className="font-editorial text-[1.18rem] font-semibold leading-snug tracking-tight text-content-primary transition-colors group-hover:text-content-accent sm:text-[1.3rem]">
              {synthesis.title || "Untitled Synthesis"}
            </h3>
            <ArrowUpRight
              className="mt-1 h-4 w-4 shrink-0 text-content-muted opacity-70 transition-transform duration-150 group-hover:translate-x-0.5 group-hover:-translate-y-0.5 group-hover:text-content-accent group-hover:opacity-100"
              aria-hidden="true"
            />
          </div>

          {synthesis.description && !compact ? (
            <p className="mt-1.5 line-clamp-2 max-w-2xl text-sm leading-relaxed text-content-secondary">
              {synthesis.description}
            </p>
          ) : null}
        </Link>

        <div className="flex flex-wrap items-center gap-x-4 gap-y-1.5 pt-1 text-xs text-content-muted tabular-nums">
          <span className="inline-flex items-center gap-1">
            <BookOpen className="h-3.5 w-3.5" aria-hidden="true" />
            {sourcesCount}{" "}
            {sourcesCount === 1 ? "source" : "sources"}
          </span>
          <span className="inline-flex items-center gap-1">
            <Layers className="h-3.5 w-3.5" aria-hidden="true" />
            {sectionsCount}{" "}
            {sectionsCount === 1 ? "section" : "sections"}
          </span>
          {tags.slice(0, 2).map((tag) => (
            <span
              key={tag}
              className="rounded-full bg-surface-subtle px-2 py-0.5 text-[11px] text-content-muted"
            >
              #{tag}
            </span>
          ))}
        </div>
      </div>
    </article>
  );
}
