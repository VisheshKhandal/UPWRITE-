import { ArrowRight, ArrowUpRight, Clock, PlayCircle } from "lucide-react";
import { motion } from "framer-motion";
import { useEffect, useRef, useState } from "react";
import { Link } from "react-router-dom";
import { articlesApi } from "../../features/articles/articlesApi";
import { useStickyRailTop } from "../../hooks/useStickyRailTop";
import { MOTION_EASE, useReducedMotionPreference } from "../../motion/system";
import { useArticleLinkActivation } from "../../motion/useArticleLinkProps";
import type { Article, User } from "../../types/models";
import { cn } from "../../utils/cn";
import { getImageSrc } from "../../utils/image";
import type { EligibleContinueReadingItem } from "../today/todayUtils";
import { Avatar } from "../ui/Avatar";
import { RankedPickRow } from "./ReadFeaturedSection";
import type { ReadArticleProgressSummary } from "./readUtils";

interface ReadRightRailProps {
  continueReadingItem: EligibleContinueReadingItem | null;
  voices: User[];
  picks?: Article[];
  startRank?: number;
  progressMap?: Map<string, ReadArticleProgressSummary>;
}

const ContinueReadingPanel = ({
  item,
  compact = false
}: {
  item: EligibleContinueReadingItem;
  compact?: boolean;
}) => {
  const reducedMotion = useReducedMotionPreference();
  const prefetchArticle = articlesApi.usePrefetch("articleBySlug");
  const rawCoverUrl = getImageSrc(item.coverImage);
  const [coverFailed, setCoverFailed] = useState(false);
  const showCover = Boolean(rawCoverUrl && !coverFailed);

  useEffect(() => {
    setCoverFailed(false);
  }, [rawCoverUrl]);

  const handlePrefetch = () => {
    if (!item.authorUsername || !item.slug) return;
    prefetchArticle(
      { username: item.authorUsername, slug: item.slug },
      { ifOlderThan: 60 }
    );
    void import("../../pages/articles/ArticleDetailPage");
  };

  const activation = useArticleLinkActivation({
    slug: item.slug || item.articleId,
    to: item.articleHref,
    mode: "continue",
    instanceId: compact
      ? `read-continue-compact:${item.slug || item.articleId}`
      : `read-continue:${item.slug || item.articleId}`,
    state: { articleNavMode: "continue" },
    onIntent: handlePrefetch
  });

  const progressRatio = Math.max(0, Math.min(100, item.progressPercent)) / 100;

  return (
    <section
      aria-label="Continue reading"
      className={cn(
        "rounded-xl border border-accent/35 bg-surface-elevated/90 transition-[border-color] duration-150 hover:border-accent/65",
        compact ? "p-3.5" : "p-4",
        activation.isActivating && "border-accent bg-surface-active/60"
      )}
    >
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-[0.11em] text-content-accent">
          <PlayCircle className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
          <h2>Continue reading</h2>
        </div>
        <span className="rounded-full bg-accent-subtle px-2 py-0.5 text-[11px] font-semibold text-content-accent tabular-nums">
          {item.progressPercent}%
        </span>
      </div>

      <div className={cn("mt-2.5 flex items-start gap-3", compact && "sm:items-center")}>
        {showCover ? (
          <Link
            to={item.articleHref}
            tabIndex={-1}
            aria-hidden="true"
            onMouseEnter={handlePrefetch}
            onTouchStart={handlePrefetch}
            onPointerDown={activation.handlePointerDown}
            onPointerUp={activation.clearActivating}
            onPointerLeave={activation.clearActivating}
            onPointerCancel={activation.clearActivating}
            onClick={activation.handleClick}
            className="shrink-0 overflow-hidden rounded-md border border-subtle bg-surface-subtle"
          >
            <img
              src={rawCoverUrl}
              alt=""
              width={64}
              height={44}
              loading="lazy"
              decoding="async"
              onError={() => setCoverFailed(true)}
              className="h-11 w-16 object-cover"
            />
          </Link>
        ) : null}

        <div className="min-w-0 flex-1">
          <Link
            to={item.articleHref}
            state={{ articleNavMode: "continue" }}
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
            className="block rounded-xs focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--focus-ring)]"
          >
            <p className="read-headline line-clamp-2 text-[0.95rem] font-semibold leading-snug text-content-primary hover:text-content-accent">
              {item.title}
            </p>
          </Link>
          <div className="mt-1 flex flex-wrap items-center gap-x-1.5 text-xs text-content-muted">
            <span className="truncate">{item.authorName}</span>
            {item.readingTimeMinutes ? (
              <>
                <span aria-hidden="true" data-pref="reading-time">·</span>
                <span className="inline-flex items-center gap-1 tabular-nums" data-pref="reading-time">
                  <Clock className="h-3 w-3" aria-hidden="true" />
                  {item.readingTimeMinutes} min
                </span>
              </>
            ) : null}
          </div>
        </div>
      </div>

      <div className="mt-3">
        <div
          role="progressbar"
          aria-label={`Reading progress for ${item.title}`}
          aria-valuemin={0}
          aria-valuemax={100}
          aria-valuenow={item.progressPercent}
          className="h-1.5 w-full overflow-hidden rounded-full bg-surface"
        >
          <motion.div
            initial={reducedMotion ? false : { scaleX: 0 }}
            animate={{ scaleX: progressRatio }}
            transition={reducedMotion ? { duration: 0 } : { duration: 0.45, ease: MOTION_EASE }}
            className="h-full w-full origin-left rounded-full bg-accent"
          />
        </div>
      </div>

      <div className="mt-3 flex items-center justify-between gap-2">
        <Link
          to={item.articleHref}
          state={{ articleNavMode: "continue" }}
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
          className="group/cta inline-flex items-center gap-1.5 rounded-xs text-xs font-semibold text-content-accent transition-colors hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--focus-ring)]"
        >
          <span>Resume reading</span>
          <ArrowRight
            className="h-3.5 w-3.5 transition-transform duration-150 group-hover/cta:translate-x-0.5 motion-reduce:transform-none"
            aria-hidden="true"
          />
        </Link>
      </div>
    </section>
  );
};

const VoicesModule = ({
  voices,
  compact = false
}: {
  voices: User[];
  compact?: boolean;
}) => {
  if (!voices.length) return null;

  return (
    <section
      aria-label="Voices to follow"
      className={cn(
        compact
          ? "border-t border-subtle pt-6"
          : "border-t border-subtle pt-5 first:border-t-0 first:pt-0"
      )}
    >
      <h2 className="text-[11px] font-semibold uppercase tracking-[0.12em] text-content-muted">
        Voices to follow
      </h2>

      <ul
        className={cn(
          compact
            ? "mt-3 grid gap-2.5 sm:grid-cols-2"
            : "mt-2.5 divide-y divide-[var(--border-subtle)]"
        )}
      >
        {voices.map((creator) => {
          const articlesCount = creator.stats?.articlesCount ?? 0;
          return (
            <li key={creator._id}>
              <Link
                to={`/profile/${creator.username}`}
                className={cn(
                  "group flex items-start gap-3 rounded-lg transition-colors duration-150 hover:bg-surface/60 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--focus-ring)]",
                  compact
                    ? "border border-subtle/80 bg-surface/40 p-3"
                    : "-mx-2 px-2 py-2.5"
                )}
              >
                <Avatar
                  size="sm"
                  src={getImageSrc(creator.avatar)}
                  name={creator.name}
                  className="mt-0.5"
                />
                <div className="min-w-0 flex-1">
                  <div className="flex items-center justify-between gap-2">
                    <p className="truncate text-sm font-medium text-content-primary transition-colors group-hover:text-content-accent">
                      {creator.name}
                    </p>
                    <ArrowUpRight
                      className="h-3.5 w-3.5 shrink-0 text-content-muted opacity-50 transition-all duration-150 group-hover:translate-x-0.5 group-hover:-translate-y-0.5 group-hover:text-content-accent group-hover:opacity-100 motion-reduce:transform-none"
                      aria-hidden="true"
                    />
                  </div>
                  <p className="truncate text-xs text-content-muted">
                    @{creator.username}
                    {articlesCount > 0 ? (
                      <span data-pref="author-stats">
                        {" "}
                        · {articlesCount} {articlesCount === 1 ? "essay" : "essays"}
                      </span>
                    ) : null}
                  </p>
                  {creator.bio?.trim() ? (
                    <p className="mt-1 line-clamp-1 text-xs text-content-secondary">
                      {creator.bio.trim()}
                    </p>
                  ) : null}
                </div>
              </Link>
            </li>
          );
        })}
      </ul>
    </section>
  );
};

const MoreTopPicksModule = ({
  picks,
  startRank = 3,
  progressMap,
  compact = false
}: {
  picks: Article[];
  startRank?: number;
  progressMap?: Map<string, ReadArticleProgressSummary>;
  compact?: boolean;
}) => {
  if (!picks.length) return null;

  return (
    <section
      aria-label="More top picks"
      className={cn(
        compact
          ? "border-b border-subtle pb-6"
          : "border-t border-subtle pt-5 first:border-t-0 first:pt-0"
      )}
    >
      <h2 className="text-[11px] font-semibold uppercase tracking-[0.12em] text-content-muted">
        More top picks
      </h2>

      <ol
        className={cn(
          compact
            ? "mt-2.5 grid gap-2 sm:grid-cols-2"
            : "mt-2.5 divide-y divide-[var(--border-subtle)]"
        )}
      >
        {picks.map((pick, index) => (
          <li
            key={pick._id || `${pick.author?.username}-${pick.slug}`}
            className={compact ? "rounded-lg border border-subtle/80 bg-surface/40 px-2.5" : undefined}
          >
            <RankedPickRow
              article={pick}
              rank={startRank + index}
              progress={progressMap?.get(pick._id)}
              compact={!compact}
            />
          </li>
        ))}
      </ol>
    </section>
  );
};

export const ReadRightRail = ({
  continueReadingItem,
  voices,
  picks = [],
  startRank = 3,
  progressMap
}: ReadRightRailProps) => {
  const asideRef = useRef<HTMLElement | null>(null);
  const stickyTop = useStickyRailTop(asideRef, { stickyTopPx: 84, bottomGapPx: 20 });

  if (!continueReadingItem && !voices.length && !picks.length) return null;

  return (
    <aside
      ref={asideRef}
      aria-label="Reading companion"
      style={{ top: `${stickyTop}px` }}
      className="w-[18.5rem] xl:w-[19.5rem] shrink-0 space-y-6 min-[1160px]:sticky min-[1160px]:self-start"
    >
      {continueReadingItem ? <ContinueReadingPanel item={continueReadingItem} /> : null}
      {voices.length > 0 ? <VoicesModule voices={voices} /> : null}
      {picks.length > 0 ? (
        <MoreTopPicksModule
          picks={picks}
          startRank={startRank}
          progressMap={progressMap}
        />
      ) : null}
    </aside>
  );
};

export const ReadCompactContinueStrip = ({
  continueReadingItem
}: {
  continueReadingItem: EligibleContinueReadingItem | null;
}) => {
  if (!continueReadingItem) return null;
  return <ContinueReadingPanel item={continueReadingItem} compact />;
};

export const ReadCompactPicksStrip = ({
  picks,
  startRank = 3,
  progressMap
}: {
  picks: Article[];
  startRank?: number;
  progressMap?: Map<string, ReadArticleProgressSummary>;
}) => {
  if (!picks.length) return null;
  return (
    <MoreTopPicksModule
      picks={picks}
      startRank={startRank}
      progressMap={progressMap}
      compact
    />
  );
};

export const ReadCompactVoicesFooter = ({ voices }: { voices: User[] }) => {
  if (!voices.length) return null;
  return <VoicesModule voices={voices} compact />;
};
