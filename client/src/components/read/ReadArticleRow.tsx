import { Clock, Users } from "lucide-react";
import { Link } from "react-router-dom";
import type { Article } from "../../types/models";
import { cn } from "../../utils/cn";
import { formatDate } from "../../utils/formatDate";
import { getImageSrc } from "../../utils/image";
import { Avatar } from "../ui/Avatar";
import { ReadArticleActions } from "./ReadArticleActions";
import { ReadCoverFallback } from "./ReadCoverFallback";
import type { ReadArticleProgressSummary } from "./readUtils";
import { useReadArticleInteractions } from "./useReadArticleInteractions";

interface ReadArticleRowProps {
  article: Article;
  priority?: boolean;
  progress?: ReadArticleProgressSummary;
  onTagClick?: (tag: string) => void;
  className?: string;
}

export const ReadArticleRow = ({
  article,
  priority = false,
  progress,
  onTagClick,
  className
}: ReadArticleRowProps) => {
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
  } = useReadArticleInteractions(article, "read-row");

  const tags = (article.tags ?? []).map((t) => t.trim()).filter(Boolean);
  const primaryTopic = tags[0];
  const secondaryTags = primaryTopic ? tags.slice(1, 3) : tags.slice(0, 2);

  return (
    <article
      data-article-card-instance={activation.instanceId}
      data-vt-article-slug={article.slug?.trim() || article._id}
      className={cn(
        "read-article-row group relative -mx-2 rounded-xl px-2 py-6 transition-colors duration-150 hover:bg-surface/40 sm:-mx-3 sm:px-3",
        activation.isActivating && "bg-surface-active/50",
        className
      )}
    >
      <div className="flex items-start justify-between gap-4 sm:gap-6">
        <div className="min-w-0 flex-1">
          {/* Eyebrow: Primary Topic + Reading Time + Optional Visibility / Progress */}
          <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-content-muted">
            {primaryTopic ? (
              onTagClick ? (
                <button
                  type="button"
                  onClick={() => onTagClick(primaryTopic)}
                  className="rounded-xs text-[11px] font-semibold uppercase tracking-[0.09em] text-content-accent transition-colors hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--focus-ring)]"
                >
                  {primaryTopic}
                </button>
              ) : (
                <span className="text-[11px] font-semibold uppercase tracking-[0.09em] text-content-accent">
                  {primaryTopic}
                </span>
              )
            ) : null}

            {primaryTopic && article.readingTimeMinutes ? (
              <span aria-hidden="true" data-pref="reading-time">·</span>
            ) : null}

            {article.readingTimeMinutes ? (
              <span
                className="inline-flex items-center gap-1 text-[11px] font-medium text-content-muted tabular-nums"
                data-pref="reading-time"
              >
                <Clock className="h-3 w-3" aria-hidden="true" />
                {article.readingTimeMinutes} min read
              </span>
            ) : null}

            {article.visibility === "followers" ? (
              <>
                <span aria-hidden="true">·</span>
                <span className="inline-flex items-center gap-1 rounded-sm border border-subtle bg-surface-subtle/70 px-1.5 py-0.5 text-[10px] font-medium text-content-secondary">
                  <Users className="h-3 w-3" aria-hidden="true" />
                  Followers
                </span>
              </>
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

          {/* Headline + Deck */}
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
            className="mt-2 block rounded-xs transition-[opacity,transform] duration-100 active:scale-[0.997] active:opacity-85 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--focus-ring)]"
          >
            <h3
              ref={(node) => {
                activation.titleRef.current = node;
              }}
              data-vt-target="title"
              className={cn(
                "read-headline w-fit line-clamp-2 break-words text-[1.2rem] font-semibold leading-[1.26] tracking-[-0.018em] text-content-primary transition-colors duration-150 group-hover:text-content-accent sm:text-[1.35rem]",
                activation.isActivating && "text-content-accent"
              )}
            >
              {article.title}
            </h3>
            {article.excerpt ? (
              <p className="mt-2 line-clamp-2 break-words text-[0.9375rem] leading-[1.6] text-content-secondary">
                {article.excerpt}
              </p>
            ) : null}
          </Link>
        </div>

        {/* Modest 16:10 cover or restrained monogram fallback */}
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
          className="relative mt-1 aspect-[16/10] w-24 shrink-0 overflow-hidden rounded-lg border border-subtle/80 bg-surface-subtle ring-1 ring-inset ring-black/5 dark:ring-white/8 sm:w-36 md:w-44"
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
                  width={176}
                  height={110}
                  loading={priority ? "eager" : "lazy"}
                  fetchPriority={priority ? "high" : undefined}
                  decoding="async"
                  onError={onCoverError}
                  className="h-full w-full object-cover transition-transform duration-300 ease-[var(--ease-out-smooth)] group-hover:scale-[1.03] motion-reduce:transition-none motion-reduce:group-hover:scale-100"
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
                variant="row"
              />
            )}
          </div>
        </Link>
      </div>

      {/* Footer: Author + Date + <=2 Quiet Tags + Compact Actions */}
      <div className="mt-4 flex flex-wrap items-center justify-between gap-3">
        <div className="flex min-w-0 flex-wrap items-center gap-x-2 gap-y-1 text-xs text-content-muted">
          {authorProfileUrl ? (
            <Link
              to={authorProfileUrl}
              className="inline-flex min-w-0 items-center gap-2 rounded-xs font-medium text-content-secondary transition-colors hover:text-content-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--focus-ring)]"
            >
              <Avatar size="xs" src={getImageSrc(article.author?.avatar)} name={article.author?.name} />
              <span className="truncate">{article.author?.name ?? authorUsername}</span>
            </Link>
          ) : (
            <span className="inline-flex min-w-0 items-center gap-2 font-medium text-content-secondary">
              <Avatar size="xs" src={getImageSrc(article.author?.avatar)} name={article.author?.name} />
              <span className="truncate">{article.author?.name ?? "Upwrite writer"}</span>
            </span>
          )}

          <span aria-hidden="true">·</span>
          <time dateTime={article.publishedAt ?? article.createdAt} className="tabular-nums">
            {formatDate(article.publishedAt ?? article.createdAt)}
          </time>

          {secondaryTags.length > 0 ? (
            <>
              <span aria-hidden="true" className="hidden sm:inline">·</span>
              <div className="hidden flex-wrap items-center gap-2 sm:inline-flex">
                {secondaryTags.map((tag) =>
                  onTagClick ? (
                    <button
                      key={tag}
                      type="button"
                      onClick={() => onTagClick(tag)}
                      className="rounded-xs text-[11px] font-medium text-content-muted transition-colors hover:text-content-accent focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--focus-ring)]"
                    >
                      #{tag}
                    </button>
                  ) : (
                    <span key={tag} className="text-[11px] font-medium text-content-muted">
                      #{tag}
                    </span>
                  )
                )}
              </div>
            </>
          ) : null}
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
          className="ml-auto"
        />
      </div>

      {progress && !progress.completed && progress.progressPercent > 0 ? (
        <div
          aria-hidden="true"
          className="mt-3 h-[2px] w-full max-w-[10rem] overflow-hidden rounded-full bg-surface-subtle"
        >
          <div
            className="h-full rounded-full bg-accent/80"
            style={{ width: `${progress.progressPercent}%` }}
          />
        </div>
      ) : null}
    </article>
  );
};
