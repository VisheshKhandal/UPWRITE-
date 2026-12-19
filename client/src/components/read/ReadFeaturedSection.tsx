import { ArrowUpRight, Clock } from "lucide-react";
import { motion } from "framer-motion";
import { Link } from "react-router-dom";
import { MOTION_DURATION, MOTION_EASE, useReducedMotionPreference } from "../../motion/system";
import type { Article } from "../../types/models";
import { cn } from "../../utils/cn";
import { formatDate } from "../../utils/formatDate";
import { getImageSrc } from "../../utils/image";
import { Avatar } from "../ui/Avatar";
import { ReadArticleActions } from "./ReadArticleActions";
import { ReadCoverFallback } from "./ReadCoverFallback";
import type { ReadArticleProgressSummary } from "./readUtils";
import { useReadArticleInteractions } from "./useReadArticleInteractions";

interface ReadFeaturedSectionProps {
  leads: Article[];
  progressMap: Map<string, ReadArticleProgressSummary>;
  onTagClick: (tag: string) => void;
}

export const ReadFeaturedSection = ({
  leads,
  progressMap,
  onTagClick
}: ReadFeaturedSectionProps) => {
  const reducedMotion = useReducedMotionPreference();
  if (!leads.length) return null;

  const dualShowcase = leads.length >= 2;

  return (
    <motion.section
      aria-labelledby="featured-edition-heading"
      initial={reducedMotion ? { opacity: 0 } : { opacity: 0, y: 6 }}
      animate={{ opacity: 1, y: 0 }}
      transition={
        reducedMotion
          ? { duration: MOTION_DURATION.reducedFade }
          : { duration: 0.24, ease: MOTION_EASE }
      }
      className="border-b border-subtle pb-8"
    >
      <div className="mb-4 flex items-baseline justify-between gap-4">
        <div className="flex items-baseline gap-2.5">
          <h2
            id="featured-edition-heading"
            className="text-xs font-semibold uppercase tracking-[0.14em] text-content-accent"
          >
            Worth Reading
          </h2>
          <span className="text-xs text-content-muted">
            Ranked from reader engagement
          </span>
        </div>
      </div>

      <div
        className={cn(
          "grid gap-5",
          dualShowcase ? "grid-cols-1 md:grid-cols-2 lg:gap-6" : "grid-cols-1"
        )}
      >
        {leads.map((article, index) => (
          <LeadEssayCard
            key={article._id || `${article.author?.username}-${article.slug}-${index}`}
            article={article}
            rank={index + 1}
            progress={progressMap.get(article._id)}
            horizontal={!dualShowcase}
            dual={dualShowcase}
            onTagClick={onTagClick}
          />
        ))}
      </div>
    </motion.section>
  );
};

function LeadEssayCard({
  article,
  rank,
  progress,
  horizontal = false,
  dual = false,
  onTagClick
}: {
  article: Article;
  rank: number;
  progress?: ReadArticleProgressSummary;
  horizontal?: boolean;
  dual?: boolean;
  onTagClick: (tag: string) => void;
}) {
  const {
    authorUsername,
    authorProfileUrl,
    hasValidRoute,
    articleUrl,
    showCover,
    coverSrc,
    onCoverError,
    handlePrefetch,
    activation,
    liked,
    likesCount,
    justLiked,
    liking,
    onLike,
    authOpen,
    setAuthOpen
  } = useReadArticleInteractions(article, `read-lead-${rank}`);

  const primaryTopic = article.tags?.find((t) => t.trim())?.trim();
  const rankLabel = String(rank).padStart(2, "0");

  return (
    <article
      data-article-card-instance={activation.instanceId}
      data-vt-article-slug={article.slug?.trim() || article._id}
      className={cn(
        "group flex h-full flex-col rounded-xl border border-subtle/85 bg-surface/65 p-4 transition-[border-color,background-color] duration-200 hover:border-accent/45 hover:bg-surface/90 sm:p-5",
        horizontal && "md:flex-row md:items-center md:gap-6",
        activation.isActivating && "border-accent bg-surface-active/60"
      )}
    >
      <Link
        to={articleUrl}
        state={hasValidRoute ? { initialArticle: article } : undefined}
        tabIndex={-1}
        aria-hidden="true"
        onMouseEnter={handlePrefetch}
        onTouchStart={handlePrefetch}
        onPointerDown={activation.handlePointerDown}
        onPointerUp={activation.clearActivating}
        onPointerLeave={activation.clearActivating}
        onPointerCancel={activation.clearActivating}
        onClick={activation.handleClick}
        className={cn(
          "relative block overflow-hidden rounded-lg border border-subtle/75 bg-surface-subtle ring-1 ring-inset ring-black/5 dark:ring-white/8",
          horizontal ? "aspect-[16/10] w-full shrink-0 md:w-72" : "aspect-[16/9] w-full"
        )}
      >
        <div
          ref={(node) => {
            activation.thumbRef.current = node;
          }}
          data-vt-target="thumb"
          className="relative h-full w-full"
        >
          {showCover ? (
            <>
              <img
                src={coverSrc}
                alt=""
                width={640}
                height={360}
                fetchPriority={rank === 1 ? "high" : undefined}
                decoding="async"
                onError={onCoverError}
                className="h-full w-full object-cover transition-transform duration-500 ease-[var(--ease-out-smooth)] group-hover:scale-[1.025] motion-reduce:transition-none motion-reduce:group-hover:scale-100"
              />
              <span
                aria-hidden="true"
                className="read-cover-vignette pointer-events-none absolute inset-0"
              />
            </>
          ) : (
            <ReadCoverFallback
              topic={primaryTopic}
              authorName={article.author?.name}
              variant="lead"
            />
          )}
        </div>
      </Link>

      <div className={cn("flex min-w-0 flex-1 flex-col", horizontal ? "mt-4 md:mt-0" : "mt-4")}>
        <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-content-muted">
          <span className="font-mono text-[11px] font-semibold text-content-accent tabular-nums">
            {rankLabel}
          </span>
          <span aria-hidden="true">·</span>
          {primaryTopic ? (
            <>
              <button
                type="button"
                onClick={() => onTagClick(primaryTopic)}
                className="rounded-xs text-[11px] font-semibold uppercase tracking-[0.09em] text-content-accent transition-colors hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--focus-ring)]"
              >
                {primaryTopic}
              </button>
              <span aria-hidden="true" data-pref="reading-time">·</span>
            </>
          ) : null}
          {article.readingTimeMinutes ? (
            <span className="inline-flex items-center gap-1 text-[11px] font-medium tabular-nums" data-pref="reading-time">
              <Clock className="h-3 w-3" aria-hidden="true" />
              {article.readingTimeMinutes} min read
            </span>
          ) : null}
          {progress ? (
            <>
              <span aria-hidden="true">·</span>
              <span className="text-[11px] font-medium text-content-accent tabular-nums">
                {progress.completed ? "Completed" : `${progress.progressPercent}% read`}
              </span>
            </>
          ) : null}
        </div>

        <Link
          to={articleUrl}
          state={hasValidRoute ? { initialArticle: article } : undefined}
          data-article-primary-link="true"
          {...activation.linkAttributes}
          onMouseEnter={handlePrefetch}
          onFocus={handlePrefetch}
          onTouchStart={handlePrefetch}
          onPointerDown={activation.handlePointerDown}
          onPointerUp={activation.clearActivating}
          onPointerLeave={activation.clearActivating}
          onPointerCancel={activation.clearActivating}
          onKeyDown={activation.handleKeyDown}
          onBlur={activation.clearActivating}
          onClick={activation.handleClick}
          className="mt-2.5 block rounded-xs transition-opacity duration-100 active:opacity-85 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--focus-ring)]"
        >
          <h3
            ref={(node) => {
              activation.titleRef.current = node;
            }}
            data-vt-target="title"
            className={cn(
              "read-headline line-clamp-2 break-words font-semibold tracking-[-0.022em] text-content-primary transition-colors duration-150 group-hover:text-content-accent",
              dual
                ? "text-[1.2rem] leading-[1.24] sm:text-[1.34rem]"
                : "text-[1.45rem] leading-[1.2] sm:text-[1.7rem]",
              activation.isActivating && "text-content-accent"
            )}
          >
            {article.title}
          </h3>
          {article.excerpt ? (
            <p
              className={cn(
                "mt-2 break-words leading-relaxed text-content-secondary",
                dual
                  ? "line-clamp-2 text-[0.875rem]"
                  : "line-clamp-3 text-sm sm:text-[0.9375rem]"
              )}
            >
              {article.excerpt}
            </p>
          ) : null}
        </Link>

        <div className="mt-auto pt-4">
          <div className="flex flex-wrap items-center justify-between gap-2 border-t border-subtle/60 pt-3.5 sm:flex-nowrap">
            <div className="flex min-w-0 items-center gap-2 text-xs text-content-muted">
              {authorProfileUrl ? (
                <Link
                  to={authorProfileUrl}
                  className="inline-flex min-w-0 items-center gap-2 rounded-xs font-medium text-content-primary hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--focus-ring)]"
                >
                  <Avatar size="xs" src={getImageSrc(article.author?.avatar)} name={article.author?.name} />
                  <span className="truncate">{article.author?.name ?? authorUsername}</span>
                </Link>
              ) : (
                <span className="inline-flex min-w-0 items-center gap-2 font-medium text-content-primary">
                  <Avatar size="xs" src={getImageSrc(article.author?.avatar)} name={article.author?.name} />
                  <span className="truncate">{article.author?.name ?? "Upwrite writer"}</span>
                </span>
              )}
              <span aria-hidden="true" className="shrink-0">·</span>
              <time dateTime={article.publishedAt ?? article.createdAt} className="shrink-0 tabular-nums">
                {formatDate(article.publishedAt ?? article.createdAt)}
              </time>
            </div>

            <ReadArticleActions
              article={article}
              liked={liked}
              likesCount={likesCount}
              justLiked={justLiked}
              liking={liking}
              onLike={onLike}
              authOpen={authOpen}
              onCloseAuth={() => setAuthOpen(false)}
              coverSrc={coverSrc}
              quietOnDesktop={false}
            />
          </div>
        </div>
      </div>
    </article>
  );
}

export function RankedPickRow({
  article,
  rank,
  progress,
  compact = false
}: {
  article: Article;
  rank: number;
  progress?: ReadArticleProgressSummary;
  compact?: boolean;
}) {
  const {
    hasValidRoute,
    articleUrl,
    handlePrefetch,
    activation
  } = useReadArticleInteractions(article, `read-pick-${rank}`);

  const rankLabel = String(rank).padStart(2, "0");
  const primaryTopic = article.tags?.find((t) => t.trim())?.trim();

  return (
    <Link
      to={articleUrl}
      state={hasValidRoute ? { initialArticle: article } : undefined}
      data-article-card-instance={activation.instanceId}
      data-vt-article-slug={article.slug?.trim() || article._id}
      {...activation.linkAttributes}
      onMouseEnter={handlePrefetch}
      onFocus={handlePrefetch}
      onTouchStart={handlePrefetch}
      onPointerDown={activation.handlePointerDown}
      onPointerUp={activation.clearActivating}
      onPointerLeave={activation.clearActivating}
      onPointerCancel={activation.clearActivating}
      onKeyDown={activation.handleKeyDown}
      onBlur={activation.clearActivating}
      onClick={activation.handleClick}
      className={cn(
        "group flex items-start gap-3 rounded-lg transition-colors duration-150 hover:bg-surface/60 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--focus-ring)]",
        compact ? "-mx-2 px-2 py-2.5" : "px-1.5 py-3.5",
        activation.isActivating && "bg-surface-active/50"
      )}
    >
      <span
        aria-hidden="true"
        className="mt-0.5 w-6 shrink-0 font-mono text-xs font-medium text-content-muted tabular-nums transition-colors group-hover:text-content-accent"
      >
        {rankLabel}
      </span>

      <div className="min-w-0 flex-1">
        <h3
          ref={(node) => {
            activation.titleRef.current = node;
          }}
          data-vt-target="title"
          className={cn(
            "read-headline line-clamp-2 font-semibold leading-[1.3] tracking-[-0.015em] text-content-primary transition-colors group-hover:text-content-accent",
            compact ? "text-[0.94rem]" : "text-[1.03rem]",
            activation.isActivating && "text-content-accent"
          )}
        >
          {article.title}
        </h3>
        <div className="mt-1 flex flex-wrap items-center gap-x-1.5 gap-y-0.5 text-xs text-content-muted">
          <span className="truncate font-medium text-content-secondary">
            {article.author?.name ?? "Upwrite writer"}
          </span>
          {article.readingTimeMinutes ? (
            <>
              <span aria-hidden="true" data-pref="reading-time">·</span>
              <span className="tabular-nums" data-pref="reading-time">
                {article.readingTimeMinutes} min
              </span>
            </>
          ) : null}
          {primaryTopic ? (
            <>
              <span aria-hidden="true">·</span>
              <span className="truncate">{primaryTopic}</span>
            </>
          ) : null}
          {progress ? (
            <>
              <span aria-hidden="true">·</span>
              <span className="font-medium text-content-accent tabular-nums">
                {progress.completed ? "Done" : `${progress.progressPercent}%`}
              </span>
            </>
          ) : null}
        </div>
      </div>

      <ArrowUpRight
        className="mt-1 h-3.5 w-3.5 shrink-0 text-content-muted opacity-50 transition-all duration-150 group-hover:translate-x-0.5 group-hover:-translate-y-0.5 group-hover:text-content-accent group-hover:opacity-100 motion-reduce:transform-none"
        aria-hidden="true"
      />
    </Link>
  );
}
