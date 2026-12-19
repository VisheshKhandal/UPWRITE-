import { useEffect, useMemo, useRef, useState, type KeyboardEvent } from "react";
import { ArrowUp, ArrowUpDown, Check, ChevronDown, Clock, Flame } from "lucide-react";
import { useNavigate, useSearchParams } from "react-router-dom";
import { AnimatePresence, motion } from "framer-motion";
import { useAppSelector } from "../../app/hooks";
import { ArticleLoadingView } from "../../components/articles/ArticleLoadingView";
import { buildFeedLoadingKey } from "../../components/articles/articleLoadingState";
import { useArticleLoadingState } from "../../components/articles/useArticleLoadingState";
import { CommentThread } from "../../components/article/CommentThread";
import { AuthPrompt } from "../../components/auth/AuthPrompt";
import { EmptyState } from "../../components/common/EmptyState";
import { ErrorState } from "../../components/common/ErrorState";
import { PostCard } from "../../components/feed/PostCard";
import { ArticleRow } from "../../components/today/ArticleRow";
import { FeedPagination } from "../../components/today/FeedPagination";
import {
  CompactContinueReadingStrip,
  CompactWorkspaceFooter,
  PersonalRail,
  type PersonalWorkspaceProps
} from "../../components/today/PersonalRail";
import {
  parseFeedSearchParams,
  selectContinueReading,
  selectLatestDraft,
  updateFeedSearchParams,
  type TodayContentFilter,
  type TodayFeedSort
} from "../../components/today/todayUtils";
import { Button } from "../../components/ui/Button";
import { FloatingDropdown } from "../../components/ui/FloatingDropdown";
import { useMyArticlesQuery } from "../../features/articles/articlesApi";
import { useTopArticlesQuery, useTrendingTagsQuery } from "../../features/explore/exploreApi";
import { useLatestFeedQuery, useTrendingFeedQuery } from "../../features/feed/feedApi";
import { useFlashcardsQuery } from "../../features/flashcards/flashcardsApi";
import { useReadingProgressQuery } from "../../features/readingProgress/readingProgressApi";
import { useSavedQuery } from "../../features/saved/savedApi";
import { PublicSynthesisRow } from "../../features/synthesis/components/PublicSynthesisRow";
import { usePublicSynthesesQuery, useSynthesisDashboardQuery } from "../../features/synthesis/synthesisApi";
import { setActiveScrollPosition } from "../../motion/articleTransition";
import {
  MOTION_DURATION,
  MOTION_EASE,
  MOTION_EXIT_EASE,
  MOTION_SPRING,
  useReducedMotionPreference
} from "../../motion/system";
import type { Article, ContentType, Post } from "../../types/models";
import { cn } from "../../utils/cn";

const FEED_PAGE_SIZE = 6;
const RAIL_BREAKPOINT_QUERY = "(min-width: 1160px)";
const TAB_ORDER: Record<TodayContentFilter, number> = {
  articles: 0,
  logs: 1,
  syntheses: 2
};

const useWideDesktopRail = () => {
  const [matches, setMatches] = useState<boolean>(() => {
    if (typeof window === "undefined") return true;
    return window.matchMedia(RAIL_BREAKPOINT_QUERY).matches;
  });

  useEffect(() => {
    if (typeof window === "undefined") return;
    const mediaQuery = window.matchMedia(RAIL_BREAKPOINT_QUERY);
    const update = () => setMatches(mediaQuery.matches);
    update();
    mediaQuery.addEventListener("change", update);
    return () => mediaQuery.removeEventListener("change", update);
  }, []);

  return matches;
};

const ArticleRowSkeletonList = () => (
  <div className="divide-y divide-border-subtle" aria-hidden="true">
    {[0, 1, 2, 3].map((index) => (
      <div key={index} className="flex items-start justify-between gap-4 py-6 first:pt-4 sm:gap-6">
        <div className="min-w-0 flex-1 space-y-2.5">
          <div className="h-3.5 w-44 animate-pulse rounded-xs bg-surface-subtle" />
          <div className="h-6 w-4/5 animate-pulse rounded-xs bg-surface-subtle" />
          <div className="h-4 w-full animate-pulse rounded-xs bg-surface-subtle" />
          <div className="h-4 w-2/3 animate-pulse rounded-xs bg-surface-subtle" />
          <div className="flex items-center gap-2 pt-2">
            <div className="h-6 w-16 animate-pulse rounded-xs bg-surface-subtle" />
            <div className="h-6 w-14 animate-pulse rounded-xs bg-surface-subtle" />
          </div>
        </div>
        <div className="hidden aspect-[16/10] w-36 shrink-0 animate-pulse rounded-lg bg-surface-subtle sm:block md:w-40" />
      </div>
    ))}
  </div>
);

export default function FeedPage() {
  const navigate = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();
  const isWideDesktop = useWideDesktopRail();
  const user = useAppSelector((state) => state.auth.user);
  const isAuthenticated = Boolean(user);
  const reducedMotion = useReducedMotionPreference();

  const feedBodyRef = useRef<HTMLDivElement | null>(null);
  const topSentinelRef = useRef<HTMLDivElement | null>(null);
  const articlesFilterButtonRef = useRef<HTMLButtonElement | null>(null);
  const sortTriggerRef = useRef<HTMLButtonElement | null>(null);
  const sortMenuListRef = useRef<HTMLDivElement | null>(null);

  const [sortMenuOpen, setSortMenuOpen] = useState(false);
  const [feedScrolled, setFeedScrolled] = useState(false);

  const { contentFilter, feedSort, page, apiType } = useMemo(
    () => parseFeedSearchParams(searchParams),
    [searchParams]
  );

  const prevFilterRef = useRef<TodayContentFilter>(contentFilter);
  const tabDirection = useMemo(() => {
    const prev = prevFilterRef.current;
    if (prev === contentFilter) return 0;
    return TAB_ORDER[contentFilter] > TAB_ORDER[prev] ? 1 : -1;
  }, [contentFilter]);

  useEffect(() => {
    prevFilterRef.current = contentFilter;
  }, [contentFilter]);

  const [commentTarget, setCommentTarget] = useState<string | null>(null);
  const [authPrompt, setAuthPrompt] = useState<{
    open: boolean;
    message: string;
    action?: string;
    targetPath?: string;
    contentType?: ContentType;
    contentId?: string;
  }>({
    open: false,
    message: "Sign in to continue."
  });

  const feedQueryArgs = useMemo(
    () => ({ page, limit: FEED_PAGE_SIZE, type: apiType }),
    [page, apiType]
  );

  const latest = useLatestFeedQuery(feedQueryArgs, { skip: feedSort !== "latest" || contentFilter === "syntheses" });
  const trending = useTrendingFeedQuery(feedQueryArgs, { skip: feedSort !== "trending" || contentFilter === "syntheses" });
  const activeQuery = feedSort === "latest" ? latest : trending;

  const publicSynthesesQuery = usePublicSynthesesQuery({
    page: contentFilter === "syntheses" ? page : 1,
    limit: contentFilter === "syntheses" ? FEED_PAGE_SIZE : 3
  });
  const publicSyntheses = publicSynthesesQuery.currentData?.items ?? [];
  const synthesesTotalPages = publicSynthesesQuery.currentData?.meta?.pages ?? 0;

  const liveQueryOptions = useMemo(
    () => ({
      skip: !isAuthenticated,
      pollingInterval: 30000,
      refetchOnFocus: true,
      refetchOnReconnect: true,
      refetchOnMountOrArgChange: true
    }),
    [isAuthenticated]
  );

  const {
    data: progressRecords = [],
    isLoading: progressLoading,
    isError: progressError,
    refetch: refetchProgress
  } = useReadingProgressQuery(undefined, liveQueryOptions);

  const {
    data: draftArticles = [],
    isLoading: draftsLoading,
    isError: draftsError,
    refetch: refetchDrafts
  } = useMyArticlesQuery({ status: "draft", limit: 20 }, liveQueryOptions);

  const {
    data: dueCards = [],
    isLoading: dueCardsLoading
  } = useFlashcardsQuery({ due: true }, { skip: !isAuthenticated });

  const {
    data: allCards = [],
    isLoading: allCardsLoading
  } = useFlashcardsQuery(undefined, { skip: !isAuthenticated });

  const {
    data: synthesisDashboard,
    isLoading: synthesisDashboardLoading
  } = useSynthesisDashboardQuery({ limit: 3 }, { skip: !isAuthenticated });

  const {
    data: savedItems = [],
    isLoading: savedLoading
  } = useSavedQuery(undefined, { skip: !isAuthenticated });

  const {
    data: trendingTags = [],
    isLoading: trendingTagsLoading
  } = useTrendingTagsQuery();

  const {
    data: topArticles = [],
    isLoading: topArticlesLoading
  } = useTopArticlesQuery();

  const continueReadingItem = useMemo(
    () => selectContinueReading(progressRecords),
    [progressRecords]
  );

  const latestDraft = useMemo(
    () => selectLatestDraft(draftArticles),
    [draftArticles]
  );

  const activeSynthesis = useMemo(
    () => synthesisDashboard?.continueWorking?.[0] ?? null,
    [synthesisDashboard]
  );

  const savedArticleQueue = useMemo(
    () =>
      savedItems
        .filter(
          (entry): entry is typeof entry & { item: Article } =>
            entry.contentType === "article" &&
            Boolean(entry.item && "title" in entry.item && entry.item._id !== continueReadingItem?.articleId)
        )
        .map((entry) => entry.item)
        .slice(0, 3),
    [continueReadingItem?.articleId, savedItems]
  );

  const readingQueueMode: "queue" | "top" =
    isAuthenticated && savedArticleQueue.length > 0 ? "queue" : "top";
  const readingQueueArticles =
    readingQueueMode === "queue"
      ? savedArticleQueue
      : topArticles.filter((item) => item._id !== continueReadingItem?.articleId).slice(0, 3);

  // Use currentData so switching contentFilter never shows stale items under the wrong heading
  const activeFeedData = activeQuery.currentData;
  const rawItems = Array.isArray(activeFeedData?.items) ? activeFeedData.items : [];
  const visibleFeedItems = useMemo(
    () => rawItems.filter((item) => item.type === apiType),
    [rawItems, apiType]
  );
  const meta = activeFeedData?.meta;
  const totalPages = contentFilter === "syntheses" ? synthesesTotalPages : meta?.pages ?? 0;
  const hasUsableFeedData =
    contentFilter === "syntheses"
      ? publicSynthesesQuery.currentData !== undefined
      : activeFeedData !== undefined;
  const hasFeedError =
    contentFilter === "syntheses"
      ? Boolean(publicSynthesesQuery.error) && !publicSynthesesQuery.isFetching && !hasUsableFeedData
      : Boolean(activeQuery.error) && !activeQuery.isFetching && !hasUsableFeedData;
  const feedLoadingKey = buildFeedLoadingKey({
    userId: user?._id,
    contentFilter: contentFilter === "logs" ? "logs" : "articles",
    feedSort,
    page
  });
  const loadingState = useArticleLoadingState({
    queryKey: feedLoadingKey,
    isFetching:
      contentFilter === "syntheses" ? publicSynthesesQuery.isFetching : activeQuery.isFetching,
    hasUsableData: hasUsableFeedData,
    hasError: hasFeedError,
    enableSlowCard: contentFilter === "articles",
    resultsContainerRef: feedBodyRef,
    fallbackFocusRef: articlesFilterButtonRef
  });

  const fallbackTagNames = useMemo(() => {
    const collected: string[] = [];
    for (const feedItem of visibleFeedItems) {
      const tags = (feedItem.item as Article | Post)?.tags;
      if (Array.isArray(tags)) collected.push(...tags);
    }
    for (const syn of publicSyntheses) {
      if (Array.isArray(syn.tags)) collected.push(...syn.tags);
    }
    return collected;
  }, [publicSyntheses, visibleFeedItems]);

  // Warm up article detail route on idle for instant smooth open/close transitions
  useEffect(() => {
    const timer = window.setTimeout(() => {
      void import("../articles/ArticleDetailPage");
    }, 300);
    return () => window.clearTimeout(timer);
  }, []);

  // Observe top sentinel against the global viewport (below TopBar) for sticky shadow & Top pill
  useEffect(() => {
    const topEl = topSentinelRef.current;
    if (!topEl || typeof IntersectionObserver === "undefined") return;

    const observer = new IntersectionObserver(
      ([entry]) => {
        if (entry) {
          setFeedScrolled(!entry.isIntersecting);
        }
      },
      { root: null, threshold: 0, rootMargin: "-72px 0px 0px 0px" }
    );

    observer.observe(topEl);
    return () => observer.disconnect();
  }, [contentFilter, page, visibleFeedItems.length, publicSyntheses.length]);

  // Clamp out-of-range page parameter cleanly once metadata is known
  useEffect(() => {
    if (totalPages > 0 && page > totalPages) {
      setSearchParams(updateFeedSearchParams(searchParams, { page: totalPages }), {
        replace: true
      });
    }
  }, [page, searchParams, setSearchParams, totalPages]);

  useEffect(() => {
    setCommentTarget(null);
    setSortMenuOpen(false);
  }, [contentFilter, feedSort, page]);

  useEffect(() => {
    if (!sortMenuOpen) return;
    const frame = window.requestAnimationFrame(() => {
      const selected = sortMenuListRef.current?.querySelector<HTMLButtonElement>('[aria-checked="true"]');
      const first = sortMenuListRef.current?.querySelector<HTMLButtonElement>('button[role="menuitemradio"]');
      (selected ?? first)?.focus({ preventScroll: true });
    });
    return () => window.cancelAnimationFrame(frame);
  }, [sortMenuOpen]);

  const handleSortMenuKeyDown = (event: KeyboardEvent<HTMLDivElement>) => {
    if (!["ArrowDown", "ArrowUp", "Home", "End"].includes(event.key)) return;
    const items = Array.from(
      sortMenuListRef.current?.querySelectorAll<HTMLButtonElement>('button[role="menuitemradio"]') ?? []
    );
    if (!items.length) return;
    event.preventDefault();
    const current = items.indexOf(document.activeElement as HTMLButtonElement);
    const next =
      event.key === "Home"
        ? 0
        : event.key === "End"
          ? items.length - 1
          : current < 0
            ? 0
            : (current + (event.key === "ArrowUp" ? -1 : 1) + items.length) % items.length;
    items[next]?.focus({ preventScroll: true });
  };

  const todayDateLabel = useMemo(
    () =>
      new Intl.DateTimeFormat(undefined, {
        weekday: "short",
        month: "short",
        day: "numeric"
      }).format(new Date()),
    []
  );

  const greetingLine = useMemo(() => {
    const firstName = user?.name?.trim().split(/\s+/)[0] || user?.username?.trim();
    if (!firstName) return null;
    const hour = new Date().getHours();
    const prefix =
      hour < 12
        ? "Good morning"
        : hour < 17
          ? "Good afternoon"
          : hour < 21
            ? "Good evening"
            : "Good night";
    return `${prefix}, ${firstName}`;
  }, [user?.name, user?.username]);

  const handleContentFilterChange = (nextContent: TodayContentFilter) => {
    if (nextContent === contentFilter) return;
    setSearchParams(updateFeedSearchParams(searchParams, { contentFilter: nextContent }), {
      replace: false
    });
    setActiveScrollPosition(0, "instant");
  };

  const handleFeedSortChange = (nextSort: TodayFeedSort) => {
    if (nextSort === feedSort) return;
    setSearchParams(updateFeedSearchParams(searchParams, { feedSort: nextSort }), {
      replace: false
    });
    setActiveScrollPosition(0, "instant");
  };

  const handlePageChange = (nextPage: number) => {
    if (nextPage === page) return;
    setSearchParams(updateFeedSearchParams(searchParams, { page: nextPage }), {
      replace: false
    });
    setActiveScrollPosition(0, reducedMotion ? "auto" : "smooth");
  };

  const scrollFeedToTop = () => {
    setActiveScrollPosition(0, reducedMotion ? "auto" : "smooth");
  };

  const openAuthPromptForPath = (targetPath: string, message: string) => {
    setAuthPrompt({
      open: true,
      message,
      action: "route",
      targetPath
    });
  };

  const workspaceProps: PersonalWorkspaceProps = {
    continueReadingItem,
    latestDraft,
    activeSynthesis,
    dueCardsCount: dueCards.length,
    totalCardsCount: allCards.length,
    highlightsCount: synthesisDashboard?.summary?.availableHighlightsCount ?? 0,
    savedCount: savedItems.length,
    learningLoading:
      isAuthenticated &&
      (dueCardsLoading || allCardsLoading || synthesisDashboardLoading || savedLoading),
    readingQueueArticles,
    readingQueueMode,
    readingQueueLoading:
      (isAuthenticated ? savedLoading && topArticlesLoading : topArticlesLoading) &&
      readingQueueArticles.length === 0,
    trendingTags,
    fallbackTagNames,
    tagsLoading: trendingTagsLoading && fallbackTagNames.length === 0,
    isAuthenticated,
    progressLoading,
    progressError,
    onRetryProgress: () => void refetchProgress(),
    draftsLoading,
    draftsError,
    onRetryDrafts: () => void refetchDrafts(),
    onRequireAuth: openAuthPromptForPath
  };

  const feedEnterX = reducedMotion || tabDirection === 0 ? 0 : tabDirection * 14;
  const feedEnterY = reducedMotion ? 0 : tabDirection === 0 ? 6 : 0;

  return (
    <div className="today-workspace app-fluid-page mx-auto w-full">
      {/* Calm Today header */}
      <header className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1 pb-1">
        <div className="flex flex-wrap items-baseline gap-x-3 gap-y-1">
          <h1 className="text-2xl font-semibold tracking-[-0.025em] text-content-primary sm:text-[1.75rem]">
            Today
          </h1>
          <p className="text-sm text-content-muted">
            {greetingLine ?? "Focused reading and writing without noise."}
          </p>
        </div>
        <time
          dateTime={new Date().toISOString().slice(0, 10)}
          className="text-xs font-medium text-content-muted tabular-nums"
        >
          {todayDateLabel}
        </time>
      </header>

      {/* Single global-scroll two-column layout on wide desktop (>=1160px) */}
      <div className="mt-5 flex flex-col gap-6 min-[1160px]:flex-row min-[1160px]:items-start min-[1160px]:gap-8">
        {/* Compact Continue reading shortcut above feed on tablet & mobile (<1160px) */}
        {!isWideDesktop ? <CompactContinueReadingStrip {...workspaceProps} /> : null}

        {/* Primary reading feed column (single global scroll, zero inner scrollbars) */}
        <section
          aria-labelledby="today-feed-heading"
          className="relative min-w-0 flex-1"
        >
          <div ref={topSentinelRef} aria-hidden="true" className="h-px w-full pointer-events-none" />

          {/* Sticky Filter & Sort toolbar pinned cleanly below TopBar */}
          <div
            className={cn(
              "sticky top-[4rem] z-10 -mx-1 flex items-center justify-between gap-3 border-b border-subtle bg-canvas/92 px-1 pt-2 pb-3.5 backdrop-blur-md transition-shadow duration-200",
              feedScrolled && "shadow-[0_6px_16px_-10px_rgba(0,0,0,0.38)]"
            )}
          >
            <div className="flex min-w-0 items-center gap-2">
              <h2 id="today-feed-heading" className="sr-only">
                {contentFilter === "articles"
                  ? "Articles feed"
                  : contentFilter === "syntheses"
                    ? "Published synthesis feed"
                    : "Learning logs feed"}
              </h2>
              <div
                role="group"
                aria-label="Content type"
                className="inline-flex h-10 items-center rounded-lg border border-subtle bg-surface p-1"
              >
                <motion.button
                  ref={articlesFilterButtonRef}
                  type="button"
                  whileTap={reducedMotion ? undefined : { scale: 0.97 }}
                  transition={{ duration: MOTION_DURATION.press }}
                  onClick={() => handleContentFilterChange("articles")}
                  aria-pressed={contentFilter === "articles"}
                  className={cn(
                    "relative isolate inline-flex h-8 shrink-0 items-center rounded-md px-3 text-[13px] font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--focus-ring)] sm:px-3.5",
                    contentFilter === "articles"
                      ? "font-semibold text-content-primary"
                      : "text-content-muted hover:text-content-primary"
                  )}
                >
                  {contentFilter === "articles" ? (
                    <motion.span
                      layoutId={reducedMotion ? undefined : "today-content-filter-pill"}
                      transition={reducedMotion ? { duration: 0 } : MOTION_SPRING.indicator}
                      className="pointer-events-none absolute inset-0 rounded-md border border-accent/40 bg-surface-elevated shadow-xs"
                      aria-hidden="true"
                    />
                  ) : null}
                  <span className="relative z-10">Articles</span>
                </motion.button>
                <motion.button
                  type="button"
                  whileTap={reducedMotion ? undefined : { scale: 0.97 }}
                  transition={{ duration: MOTION_DURATION.press }}
                  onClick={() => handleContentFilterChange("logs")}
                  aria-pressed={contentFilter === "logs"}
                  className={cn(
                    "relative isolate inline-flex h-8 shrink-0 items-center rounded-md px-3 text-[13px] font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--focus-ring)] sm:px-3.5",
                    contentFilter === "logs"
                      ? "font-semibold text-content-primary"
                      : "text-content-muted hover:text-content-primary"
                  )}
                >
                  {contentFilter === "logs" ? (
                    <motion.span
                      layoutId={reducedMotion ? undefined : "today-content-filter-pill"}
                      transition={reducedMotion ? { duration: 0 } : MOTION_SPRING.indicator}
                      className="pointer-events-none absolute inset-0 rounded-md border border-accent/40 bg-surface-elevated shadow-xs"
                      aria-hidden="true"
                    />
                  ) : null}
                  <span className="relative z-10">Learning logs</span>
                </motion.button>
                <motion.button
                  type="button"
                  whileTap={reducedMotion ? undefined : { scale: 0.97 }}
                  transition={{ duration: MOTION_DURATION.press }}
                  onClick={() => handleContentFilterChange("syntheses")}
                  aria-pressed={contentFilter === "syntheses"}
                  className={cn(
                    "relative isolate inline-flex h-8 shrink-0 items-center rounded-md px-3 text-[13px] font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--focus-ring)] sm:px-3.5",
                    contentFilter === "syntheses"
                      ? "font-semibold text-content-primary"
                      : "text-content-muted hover:text-content-primary"
                  )}
                >
                  {contentFilter === "syntheses" ? (
                    <motion.span
                      layoutId={reducedMotion ? undefined : "today-content-filter-pill"}
                      transition={reducedMotion ? { duration: 0 } : MOTION_SPRING.indicator}
                      className="pointer-events-none absolute inset-0 rounded-md border border-accent/40 bg-surface-elevated shadow-xs"
                      aria-hidden="true"
                    />
                  ) : null}
                  <span className="relative z-10">Synthesis</span>
                </motion.button>
              </div>
            </div>

            <div className="shrink-0">
              <motion.button
                ref={sortTriggerRef}
                type="button"
                whileTap={reducedMotion ? undefined : { scale: 0.96 }}
                transition={{ duration: MOTION_DURATION.press }}
                aria-haspopup="menu"
                aria-expanded={sortMenuOpen}
                aria-label={`Sort feed (current: ${feedSort === "trending" ? "Trending" : "Latest"})`}
                title={`Sort: ${feedSort === "trending" ? "Trending" : "Latest"}`}
                onClick={() => setSortMenuOpen((open) => !open)}
                className={cn(
                  "relative inline-flex h-10 w-10 items-center justify-center rounded-lg border transition-[background-color,border-color,color] duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--focus-ring)] sm:w-auto sm:gap-2 sm:px-3.5",
                  sortMenuOpen || feedSort === "trending"
                    ? "border-accent/50 bg-surface-elevated text-content-accent"
                    : "border-subtle bg-surface text-content-secondary hover:bg-surface-hover hover:text-content-primary"
                )}
              >
                <ArrowUpDown className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                <span className="hidden text-[13px] font-medium sm:inline">
                  {feedSort === "trending" ? "Trending" : "Latest"}
                </span>
                <ChevronDown
                  className={cn(
                    "hidden h-3.5 w-3.5 shrink-0 text-content-muted transition-transform duration-150 sm:inline",
                    sortMenuOpen && "rotate-180 text-content-accent"
                  )}
                  aria-hidden="true"
                />
                {feedSort === "trending" ? (
                  <span
                    className="absolute right-1.5 top-1.5 h-1.5 w-1.5 rounded-full bg-accent sm:hidden"
                    aria-hidden="true"
                  />
                ) : null}
              </motion.button>

              <FloatingDropdown
                isOpen={sortMenuOpen}
                onClose={() => setSortMenuOpen(false)}
                triggerRef={sortTriggerRef}
                align="right"
                minWidth="min-w-48"
                contentClassName="border border-subtle shadow-elevated"
              >
                <div ref={sortMenuListRef} onKeyDown={handleSortMenuKeyDown} className="grid gap-1 p-0.5">
                  <p className="px-3 py-1.5 text-xs font-semibold uppercase tracking-[0.08em] text-content-muted">
                    Sort feed
                  </p>
                  <motion.button
                    type="button"
                    role="menuitemradio"
                    aria-checked={feedSort === "latest"}
                    whileTap={reducedMotion ? undefined : { scale: 0.98 }}
                    onClick={() => {
                      handleFeedSortChange("latest");
                      setSortMenuOpen(false);
                      sortTriggerRef.current?.focus();
                    }}
                    className={cn(
                      "flex min-h-10 w-full items-center justify-between gap-3 rounded-md px-3 py-2 text-left text-[13px] font-medium transition-colors duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--focus-ring)] sm:text-sm",
                      feedSort === "latest"
                        ? "bg-surface-hover text-content-primary"
                        : "text-content-secondary hover:bg-surface-hover hover:text-content-primary"
                    )}
                  >
                    <span className="inline-flex items-center gap-2.5">
                      <Clock className={cn("h-4 w-4", feedSort === "latest" ? "text-content-accent" : "text-content-muted")} aria-hidden="true" />
                      <span>Latest</span>
                    </span>
                    {feedSort === "latest" ? (
                      <motion.span
                        initial={reducedMotion ? false : { scale: 0.6, opacity: 0 }}
                        animate={{ scale: 1, opacity: 1 }}
                        transition={{ duration: MOTION_DURATION.fast, ease: MOTION_EASE }}
                      >
                        <Check className="h-4 w-4 text-content-accent" aria-hidden="true" />
                      </motion.span>
                    ) : null}
                  </motion.button>
                  <motion.button
                    type="button"
                    role="menuitemradio"
                    aria-checked={feedSort === "trending"}
                    whileTap={reducedMotion ? undefined : { scale: 0.98 }}
                    onClick={() => {
                      handleFeedSortChange("trending");
                      setSortMenuOpen(false);
                      sortTriggerRef.current?.focus();
                    }}
                    className={cn(
                      "flex min-h-10 w-full items-center justify-between gap-3 rounded-md px-3 py-2 text-left text-[13px] font-medium transition-colors duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--focus-ring)] sm:text-sm",
                      feedSort === "trending"
                        ? "bg-surface-hover text-content-primary"
                        : "text-content-secondary hover:bg-surface-hover hover:text-content-primary"
                    )}
                  >
                    <span className="inline-flex items-center gap-2.5">
                      <Flame className={cn("h-4 w-4", feedSort === "trending" ? "text-content-accent" : "text-content-muted")} aria-hidden="true" />
                      <span>Trending</span>
                    </span>
                    {feedSort === "trending" ? (
                      <motion.span
                        initial={reducedMotion ? false : { scale: 0.6, opacity: 0 }}
                        animate={{ scale: 1, opacity: 1 }}
                        transition={{ duration: MOTION_DURATION.fast, ease: MOTION_EASE }}
                      >
                        <Check className="h-4 w-4 text-content-accent" aria-hidden="true" />
                      </motion.span>
                    ) : null}
                  </motion.button>
                </div>
              </FloatingDropdown>
            </div>
          </div>

          {/* Feed body */}
          <div ref={feedBodyRef} className="mt-2">
            {loadingState.isPending ? (
              <ArticleLoadingView
                phase={loadingState.phase as Exclude<typeof loadingState.phase, "ready" | "error">}
                groundedTopics={loadingState.groundedTopics}
                renderSkeleton={() => <ArticleRowSkeletonList />}
                cardRef={loadingState.cardRef}
                onCardFocusCapture={loadingState.cardFocusProps.onFocusCapture}
                onCardBlurCapture={loadingState.cardFocusProps.onBlurCapture}
                reservedMinHeightClass="min-h-[28rem]"
              />
            ) : null}

            {loadingState.phase === "error" ? (
              <div className="py-4">
                <ErrorState
                  error={
                    contentFilter === "syntheses"
                      ? publicSynthesesQuery.error
                      : activeQuery.error
                  }
                  onRetry={() =>
                    void (
                      contentFilter === "syntheses"
                        ? publicSynthesesQuery.refetch()
                        : activeQuery.refetch()
                    )
                  }
                />
              </div>
            ) : null}

            {loadingState.phase === "ready" &&
            ((contentFilter === "syntheses" && publicSyntheses.length === 0) ||
              (contentFilter !== "syntheses" && visibleFeedItems.length === 0)) ? (
              <div className="py-6">
                <EmptyState
                  title={
                    contentFilter === "articles"
                      ? "No articles published yet"
                      : contentFilter === "syntheses"
                        ? "No published synthesis yet"
                        : "No learning logs yet"
                  }
                  description={
                    contentFilter === "articles"
                      ? "Thoughtful long-form articles from writers and learners on Upwrite will appear here."
                      : contentFilter === "syntheses"
                        ? "Connect highlights and notes into a structured Synthesis and publish it for others to read."
                        : "Short reflections, progress notes, and lessons learned will appear here."
                  }
                  action={
                    contentFilter === "articles" ? (
                      <div className="flex flex-wrap items-center justify-center gap-2">
                        <Button variant="primary" onClick={() => navigate("/read")}>
                          Explore Read
                        </Button>
                        <Button
                          variant="secondary"
                          onClick={() =>
                            isAuthenticated
                              ? navigate("/write?mode=article")
                              : openAuthPromptForPath(
                                  "/write?mode=article",
                                  "Sign in to write an article."
                                )
                          }
                        >
                          Write an article
                        </Button>
                      </div>
                    ) : contentFilter === "syntheses" ? (
                      <Button
                        variant="primary"
                        onClick={() =>
                          isAuthenticated
                            ? navigate("/synthesis")
                            : openAuthPromptForPath("/synthesis", "Sign in to create a Synthesis.")
                        }
                      >
                        Open Synthesis
                      </Button>
                    ) : (
                      <Button
                        variant="primary"
                        onClick={() =>
                          isAuthenticated
                            ? navigate("/write?mode=log")
                            : openAuthPromptForPath(
                                "/write?mode=log",
                                "Sign in to write a learning log."
                              )
                        }
                      >
                        Write a learning log
                      </Button>
                    )
                  }
                />
              </div>
            ) : null}

            {loadingState.phase === "ready" &&
            (contentFilter === "syntheses"
              ? publicSyntheses.length > 0
              : visibleFeedItems.length > 0) ? (
              <AnimatePresence mode="wait" initial={false}>
                <motion.div
                  key={`${contentFilter}:${feedSort}:${page}`}
                  initial={reducedMotion ? { opacity: 0 } : { opacity: 0, x: feedEnterX, y: feedEnterY }}
                  animate={{
                    opacity: 1,
                    x: 0,
                    y: 0,
                    transition: reducedMotion
                      ? { duration: MOTION_DURATION.reducedFade }
                      : { duration: MOTION_DURATION.reveal, ease: MOTION_EASE }
                  }}
                  exit={
                    reducedMotion
                      ? { opacity: 0, transition: { duration: MOTION_DURATION.instant } }
                      : { opacity: 0, transition: { duration: 0.1, ease: MOTION_EXIT_EASE } }
                  }
                  className={cn(
                    "transition-opacity duration-150",
                    (contentFilter === "syntheses"
                      ? publicSynthesesQuery.isFetching
                      : loadingState.isBackgroundRefreshing)
                      ? "opacity-70"
                      : "opacity-100"
                  )}
                  aria-busy={loadingState.isBackgroundRefreshing}
                >
                  {contentFilter === "syntheses" ? (
                    <div className="divide-y divide-[var(--border-subtle)]">
                      {publicSyntheses.map((syn, index) => (
                        <motion.div
                          key={`syn-${syn._id}`}
                          initial={reducedMotion ? false : { opacity: 0, y: 6 }}
                          animate={{ opacity: 1, y: 0 }}
                          transition={
                            reducedMotion
                              ? { duration: 0 }
                              : {
                                  duration: MOTION_DURATION.reveal,
                                  delay: Math.min(index, 5) * 0.028,
                                  ease: MOTION_EASE
                                }
                          }
                        >
                          <PublicSynthesisRow synthesis={syn} />
                        </motion.div>
                      ))}
                    </div>
                  ) : contentFilter === "articles" ? (
                    <div className="space-y-4">
                      <div className="divide-y divide-[var(--border-subtle)]">
                        {visibleFeedItems.map((feedItem, index) => (
                          <motion.div
                            key={`article-${feedItem.item._id}`}
                            initial={reducedMotion ? false : { opacity: 0, y: 8 }}
                            animate={{ opacity: 1, y: 0 }}
                            transition={
                              reducedMotion
                                ? { duration: 0 }
                                : {
                                    duration: MOTION_DURATION.reveal,
                                    delay: Math.min(index, 5) * 0.032,
                                    ease: MOTION_EASE
                                  }
                            }
                            className="first:[&>article]:pt-4"
                          >
                            <ArticleRow
                              article={feedItem.item as Article}
                              priority={index === 0}
                            />
                          </motion.div>
                        ))}
                      </div>
                    </div>
                  ) : (
                    <div className="space-y-4 pt-2">
                      {visibleFeedItems.map((feedItem, index) => {
                        const post = feedItem.item as Post;
                        return (
                          <motion.div
                            key={`post-${post._id}`}
                            initial={reducedMotion ? false : { opacity: 0, y: 8 }}
                            animate={{ opacity: 1, y: 0 }}
                            transition={
                              reducedMotion
                                ? { duration: 0 }
                                : {
                                    duration: MOTION_DURATION.reveal,
                                    delay: Math.min(index, 5) * 0.032,
                                    ease: MOTION_EASE
                                  }
                            }
                            className="space-y-3"
                          >
                            <PostCard
                              post={post}
                              onOpenComments={() => {
                                if (!isAuthenticated) {
                                  setAuthPrompt({
                                    open: true,
                                    message: "Sign in to comment on this learning log.",
                                    action: "comment",
                                    contentType: "post",
                                    contentId: post._id
                                  });
                                  return;
                                }
                                setCommentTarget(commentTarget === post._id ? null : post._id);
                              }}
                            />
                            <AnimatePresence initial={false}>
                              {commentTarget === post._id ? (
                                <motion.div
                                  key={`comments-${post._id}`}
                                  initial={reducedMotion ? { opacity: 0 } : { opacity: 0, y: -4 }}
                                  animate={{
                                    opacity: 1,
                                    y: 0,
                                    transition: { duration: reducedMotion ? 0.08 : 0.16, ease: MOTION_EASE }
                                  }}
                                  exit={
                                    reducedMotion
                                      ? { opacity: 0 }
                                      : { opacity: 0, y: -4, transition: { duration: 0.12, ease: MOTION_EXIT_EASE } }
                                  }
                                >
                                  <CommentThread contentType="post" contentId={post._id} />
                                </motion.div>
                              ) : null}
                            </AnimatePresence>
                          </motion.div>
                        );
                      })}
                    </div>
                  )}
                </motion.div>
              </AnimatePresence>
            ) : null}

            <FeedPagination
              page={page}
              totalPages={totalPages}
              disabled={
                contentFilter === "syntheses"
                  ? publicSynthesesQuery.isFetching
                  : activeQuery.isFetching
              }
              onPageChange={handlePageChange}
            />
          </div>
        </section>

        {/* Compact Draft, Learning Pulse & Discovery below feed on tablet & mobile (<1160px) */}
        {!isWideDesktop ? <CompactWorkspaceFooter {...workspaceProps} /> : null}

        {/* Smart-sticky Right Rail on wide desktop (>=1160px): scrolls with page until bottom ends, then stays fixed */}
        {isWideDesktop ? <PersonalRail {...workspaceProps} /> : null}
      </div>

      {/* Floating Back-to-Top pill on wide desktop when scrolled down */}
      <AnimatePresence>
        {isWideDesktop && feedScrolled ? (
          <motion.div
            key="today-back-to-top"
            initial={reducedMotion ? { opacity: 0 } : { opacity: 0, y: 10, scale: 0.94 }}
            animate={{
              opacity: 1,
              y: 0,
              scale: 1,
              transition: { duration: reducedMotion ? 0.08 : 0.18, ease: MOTION_EASE }
            }}
            exit={
              reducedMotion
                ? { opacity: 0, transition: { duration: 0.06 } }
                : { opacity: 0, y: 8, scale: 0.95, transition: { duration: 0.14, ease: MOTION_EXIT_EASE } }
            }
            className="pointer-events-none fixed bottom-6 right-6 z-20"
          >
            <button
              type="button"
              onClick={scrollFeedToTop}
              aria-label="Scroll feed back to top"
              className="pointer-events-auto inline-flex h-9 items-center gap-1.5 rounded-full border border-subtle bg-surface-elevated/95 px-3.5 text-xs font-semibold text-content-primary shadow-elevated backdrop-blur-md transition-[border-color,background-color,transform] duration-150 hover:border-accent/55 hover:bg-surface-hover active:scale-95 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--focus-ring)]"
            >
              <ArrowUp className="h-3.5 w-3.5 text-content-accent" aria-hidden="true" />
              <span>Top</span>
            </button>
          </motion.div>
        ) : null}
      </AnimatePresence>

      <AuthPrompt
        open={authPrompt.open}
        message={authPrompt.message}
        action={authPrompt.action}
        targetPath={authPrompt.targetPath}
        contentType={authPrompt.contentType}
        contentId={authPrompt.contentId}
        onClose={() => setAuthPrompt((current) => ({ ...current, open: false }))}
      />
    </div>
  );
}
