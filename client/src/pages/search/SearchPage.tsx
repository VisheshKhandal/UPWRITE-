import { type FormEvent, useEffect, useMemo, useRef, useState } from "react";
import { useSearchParams } from "react-router-dom";
import { AnimatePresence, motion } from "framer-motion";
import { Search, X } from "lucide-react";
import { useAppSelector } from "../../app/hooks";
import { ArticleLoadingView } from "../../components/articles/ArticleLoadingView";
import { buildReadLoadingKey } from "../../components/articles/articleLoadingState";
import { useArticleLoadingState } from "../../components/articles/useArticleLoadingState";
import { EmptyState } from "../../components/common/EmptyState";
import { ErrorState } from "../../components/common/ErrorState";
import { ReadArticleRow } from "../../components/read/ReadArticleRow";
import { ReadControlsBar } from "../../components/read/ReadControlsBar";
import { ReadFeaturedSection } from "../../components/read/ReadFeaturedSection";
import {
  ReadCompactContinueStrip,
  ReadCompactPicksStrip,
  ReadCompactVoicesFooter,
  ReadRightRail
} from "../../components/read/ReadRightRail";
import { ReadEditorialSkeleton, ReadStreamOnlySkeleton } from "../../components/read/ReadSkeleton";
import {
  buildArticleProgressMap,
  dedupeArticlesById,
  extractTopicAreas,
  getArticleStableId,
  getAvailableLengthBuckets,
  matchesReadLength,
  normalizeReadToken,
  parseReadSearchParams,
  READ_LENGTH_LABELS,
  READ_SORT_LABELS,
  selectFeaturedEdition,
  sortReadArticles,
  type ReadLengthFilter,
  type ReadSort
} from "../../components/read/readUtils";
import { selectContinueReading } from "../../components/today/todayUtils";
import { Badge } from "../../components/ui/Badge";
import { Button } from "../../components/ui/Button";
import { useArticlesQuery } from "../../features/articles/articlesApi";
import { useFeaturedCreatorsQuery, useTopArticlesQuery } from "../../features/explore/exploreApi";
import { useReadingProgressQuery } from "../../features/readingProgress/readingProgressApi";
import { useSearchQuery } from "../../features/search/searchApi";
import { PublicSynthesisRow } from "../../features/synthesis/components/PublicSynthesisRow";
import { usePublicSynthesesQuery } from "../../features/synthesis/synthesisApi";
import {
  getArticleContentReveal,
  MOTION_DURATION,
  MOTION_EASE,
  useReducedMotionPreference
} from "../../motion/system";
import { cn } from "../../utils/cn";

const RAIL_BREAKPOINT_QUERY = "(min-width: 1160px)";
const INITIAL_STREAM_LIMIT = 24;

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

const buildStreamSummary = (
  count: number,
  query: string,
  tag: string,
  length: ReadLengthFilter
): string => {
  const label = `${count} ${count === 1 ? "essay" : "essays"}`;
  const parts: string[] = [];
  if (query.length >= 2) parts.push(`for "${query}"`);
  if (tag) parts.push(`in ${tag}`);
  if (length !== "all") parts.push(READ_LENGTH_LABELS[length].label);
  return parts.length ? `${label} ${parts.join(" · ")}` : `${label} in this edition`;
};

export default function SearchPage() {
  const [params, setParams] = useSearchParams();
  const user = useAppSelector((state) => state.auth.user);
  const userId = user?._id;
  const isWideDesktop = useWideDesktopRail();
  const reducedMotion = useReducedMotionPreference();
  const articleReveal = getArticleContentReveal(reducedMotion);

  const { query, activeTag, sort, length } = useMemo(
    () => parseReadSearchParams(params),
    [params]
  );

  const [searchValue, setSearchValue] = useState(query);
  const [searchHint, setSearchHint] = useState<string | null>(null);
  const [visibleLimit, setVisibleLimit] = useState(INITIAL_STREAM_LIMIT);
  const resultsGridRef = useRef<HTMLDivElement | null>(null);
  const searchInputRef = useRef<HTMLInputElement | null>(null);

  const isSearchMode = query.length >= 2;
  const articlesQuery = useArticlesQuery({ limit: 48 });
  const topArticlesQuery = useTopArticlesQuery();
  const searchQuery = useSearchQuery(
    { q: query, type: "articles", limit: 48 },
    { skip: !isSearchMode }
  );
  const readingProgressQuery = useReadingProgressQuery(undefined, { skip: !userId });
  const featuredCreatorsQuery = useFeaturedCreatorsQuery();
  const publicSynthesesQuery = usePublicSynthesesQuery({
    topic: activeTag || undefined,
    limit: 8
  });

  const matchingPublicSyntheses = useMemo(() => {
    const items = publicSynthesesQuery.currentData?.items ?? [];
    if (!isSearchMode) return items;
    const q = query.trim().toLowerCase();
    return items.filter(
      (item) =>
        item.title.toLowerCase().includes(q) ||
        (item.description ?? "").toLowerCase().includes(q) ||
        (item.tags ?? []).some((tag) => tag.toLowerCase().includes(q)) ||
        (item.author?.name ?? "").toLowerCase().includes(q)
    );
  }, [isSearchMode, publicSynthesesQuery.currentData?.items, query]);

  const allArticles = useMemo(
    () => dedupeArticlesById(articlesQuery.currentData ?? []),
    [articlesQuery.currentData]
  );
  const searchArticles = useMemo(
    () => dedupeArticlesById(searchQuery.currentData?.articles ?? []),
    [searchQuery.currentData?.articles]
  );
  const sourceArticles = isSearchMode ? searchArticles : allArticles;
  const activeResultsQuery = isSearchMode ? searchQuery : articlesQuery;
  const hasUsableResultsData = isSearchMode
    ? searchQuery.currentData !== undefined
    : articlesQuery.currentData !== undefined;
  const hasResultsError =
    Boolean(activeResultsQuery.error) && !activeResultsQuery.isFetching && !hasUsableResultsData;

  const resultsLoadingKey = buildReadLoadingKey({ userId, query });
  const resultsLoadingState = useArticleLoadingState({
    queryKey: resultsLoadingKey,
    isFetching: activeResultsQuery.isFetching,
    hasUsableData: hasUsableResultsData,
    hasError: hasResultsError,
    enableSlowCard: true,
    extraTopicArticles: allArticles,
    resultsContainerRef: resultsGridRef,
    fallbackFocusRef: searchInputRef
  });

  const hasEngagementData = useMemo(
    () =>
      allArticles.some(
        (article) =>
          (article.stats?.viewsCount ?? 0) > 0 || (article.stats?.likesCount ?? 0) > 0
      ),
    [allArticles]
  );
  const hasLikeData = useMemo(
    () => allArticles.some((article) => (article.stats?.likesCount ?? 0) > 0),
    [allArticles]
  );

  const knowledgeAreas = useMemo(() => extractTopicAreas(allArticles, 16), [allArticles]);
  const lengthBuckets = useMemo(() => getAvailableLengthBuckets(sourceArticles), [sourceArticles]);
  const progressMap = useMemo(
    () => (userId ? buildArticleProgressMap(readingProgressQuery.data) : new Map()),
    [userId, readingProgressQuery.data]
  );
  const continueReadingItem = useMemo(
    () => (userId ? selectContinueReading(readingProgressQuery.data) : null),
    [userId, readingProgressQuery.data]
  );
  const voices = useMemo(
    () =>
      (featuredCreatorsQuery.data ?? [])
        .filter(
          (creator) =>
            Boolean(creator?._id && creator.name?.trim() && creator.username?.trim()) &&
            creator._id !== userId
        )
        .slice(0, 4),
    [featuredCreatorsQuery.data, userId]
  );

  const hasActiveFilters =
    isSearchMode || Boolean(activeTag) || length !== "all" || sort !== "newest";
  const showFeaturedEdition =
    !hasActiveFilters && resultsLoadingState.phase === "ready";

  const featuredEdition = useMemo(() => {
    if (!showFeaturedEdition) {
      return { leads: [], picks: [], featuredIds: new Set<string>() };
    }
    return selectFeaturedEdition(topArticlesQuery.data ?? [], allArticles);
  }, [showFeaturedEdition, topArticlesQuery.data, allArticles]);

  const filteredArticles = useMemo(() => {
    const selectedTag = normalizeReadToken(activeTag);
    const matching = sourceArticles.filter((article) => {
      if (showFeaturedEdition && featuredEdition.featuredIds.has(getArticleStableId(article))) {
        return false;
      }
      if (selectedTag) {
        const hasTag = (article.tags ?? []).some((tag) => normalizeReadToken(tag) === selectedTag);
        if (!hasTag) return false;
      }
      if (!matchesReadLength(article, length)) {
        return false;
      }
      return true;
    });

    return sortReadArticles(matching, sort);
  }, [activeTag, featuredEdition.featuredIds, length, showFeaturedEdition, sort, sourceArticles]);

  const visibleArticles = useMemo(
    () => filteredArticles.slice(0, visibleLimit),
    [filteredArticles, visibleLimit]
  );
  const remainingCount = Math.max(0, filteredArticles.length - visibleArticles.length);

  const topicsLoading = !articlesQuery.currentData && articlesQuery.isFetching;

  useEffect(() => {
    setSearchValue(query);
  }, [query]);

  useEffect(() => {
    setVisibleLimit(INITIAL_STREAM_LIMIT);
  }, [query, activeTag, sort, length]);

  // Sync Read filter input to existing ?q= search mechanism cleanly after a short debounce
  useEffect(() => {
    const trimmed = searchValue.trim();
    if (trimmed.length !== 1) {
      setSearchHint(null);
    }
    if (trimmed === query) return;
    if (trimmed.length === 1) return;

    const timer = window.setTimeout(() => {
      const next = new URLSearchParams(params);
      if (trimmed.length >= 2) next.set("q", trimmed);
      else next.delete("q");
      setParams(next, { replace: true });
    }, 280);

    return () => window.clearTimeout(timer);
  }, [params, query, searchValue, setParams]);

  const submitSearch = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const trimmed = searchValue.trim();
    if (trimmed.length === 1) {
      setSearchHint("Enter at least 2 characters to search.");
      searchInputRef.current?.focus();
      return;
    }
    setSearchHint(null);
    const next = new URLSearchParams(params);
    if (trimmed.length >= 2) next.set("q", trimmed);
    else next.delete("q");
    setParams(next);
  };

  const clearSearchQuery = () => {
    setSearchValue("");
    setSearchHint(null);
    if (query) {
      const next = new URLSearchParams(params);
      next.delete("q");
      setParams(next);
    }
    searchInputRef.current?.focus();
  };

  const setTag = (tag: string) => {
    const next = new URLSearchParams(params);
    if (tag) next.set("tag", tag);
    else next.delete("tag");
    setParams(next);
  };

  const setSort = (nextSort: ReadSort) => {
    const next = new URLSearchParams(params);
    if (nextSort === "newest") next.delete("sort");
    else next.set("sort", nextSort);
    setParams(next);
  };

  const setLength = (nextLength: ReadLengthFilter) => {
    const next = new URLSearchParams(params);
    if (nextLength === "all") next.delete("length");
    else next.set("length", nextLength);
    setParams(next);
  };

  const clearFilters = () => {
    const next = new URLSearchParams(params);
    next.delete("q");
    next.delete("tag");
    next.delete("sort");
    next.delete("length");
    setParams(next);
    setSearchValue("");
    setSearchHint(null);
  };

  const hasRightRailContent = Boolean(
    continueReadingItem || voices.length > 0 || featuredEdition.picks.length > 0
  );
  const streamHeading = isSearchMode
    ? "Matching essays"
    : featuredEdition.leads.length > 0
      ? "Latest in the stream"
      : "Published essays";

  return (
    <div className="read-workspace app-fluid-page mx-auto w-full min-w-0 space-y-6">
      {/* Restrained Editorial Masthead */}
      <header className="flex flex-wrap items-end justify-between gap-x-6 gap-y-2 pb-1">
        <div className="min-w-0">
          <p className="inline-flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-[0.16em] text-content-accent">
            <span className="h-1.5 w-1.5 rounded-full bg-accent" aria-hidden="true" />
            Reading Room
          </p>
          <h1 className="read-headline mt-1 text-[1.95rem] font-semibold leading-[1.12] tracking-[-0.028em] text-content-primary sm:text-[2.35rem]">
            Read
          </h1>
          <p className="mt-1 max-w-xl text-sm text-content-muted">
            Long-form essays, engineering notes, and perspectives to linger over.
          </p>
        </div>

        {allArticles.length > 0 ? (
          <p className="shrink-0 text-xs font-medium text-content-muted tabular-nums">
            {allArticles.length} {allArticles.length === 1 ? "essay" : "essays"}
            {knowledgeAreas.length > 0 ? ` · ${knowledgeAreas.length} topics` : ""}
          </p>
        ) : null}
      </header>

      {/* Compact Topic Strip & Filter Toolbar */}
      <ReadControlsBar
        topics={knowledgeAreas}
        topicsLoading={topicsLoading}
        activeTag={activeTag}
        onSelectTag={setTag}
        searchValue={searchValue}
        onSearchValueChange={setSearchValue}
        onSearchSubmit={submitSearch}
        onClearSearch={clearSearchQuery}
        searchHint={searchHint}
        searchInputRef={searchInputRef}
        searchPending={isSearchMode && searchQuery.isFetching}
        lengthBuckets={lengthBuckets}
        lengthFilter={length}
        onSelectLength={setLength}
        sort={sort}
        hasEngagementData={hasEngagementData}
        hasLikeData={hasLikeData}
        onSelectSort={setSort}
      />

      {/* Active Filters Strip */}
      <AnimatePresence initial={false}>
        {hasActiveFilters ? (
          <motion.div
            key="read-active-filters"
            initial={reducedMotion ? { opacity: 0 } : { opacity: 0, y: -4 }}
            animate={{ opacity: 1, y: 0 }}
            exit={reducedMotion ? { opacity: 0 } : { opacity: 0, y: -4 }}
            transition={{ duration: reducedMotion ? 0.06 : MOTION_DURATION.fast, ease: MOTION_EASE }}
            className="flex flex-wrap items-center gap-2 rounded-lg border border-subtle bg-surface/65 px-3 py-2 text-xs"
          >
            <span className="inline-flex items-center gap-1.5 font-medium text-content-muted">
              <Search className="h-3.5 w-3.5 text-content-accent" aria-hidden="true" />
              Active
            </span>
            {isSearchMode ? (
              <button
                type="button"
                onClick={clearSearchQuery}
                className="rounded-full focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--focus-ring)]"
              >
                <Badge className="gap-1.5 rounded-full pr-2 hover:border-accent/50">
                  “{query}”
                  <X className="h-3 w-3" aria-hidden="true" />
                </Badge>
              </button>
            ) : null}
            {activeTag ? (
              <button
                type="button"
                onClick={() => setTag("")}
                className="rounded-full focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--focus-ring)]"
              >
                <Badge className="gap-1.5 rounded-full border-accent/40 bg-accent-subtle pr-2 text-content-accent">
                  {activeTag}
                  <X className="h-3 w-3" aria-hidden="true" />
                </Badge>
              </button>
            ) : null}
            {length !== "all" ? (
              <button
                type="button"
                onClick={() => setLength("all")}
                className="rounded-full focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--focus-ring)]"
              >
                <Badge className="gap-1.5 rounded-full pr-2 hover:border-accent/50">
                  {READ_LENGTH_LABELS[length].label}
                  <X className="h-3 w-3" aria-hidden="true" />
                </Badge>
              </button>
            ) : null}
            {sort !== "newest" ? (
              <button
                type="button"
                onClick={() => setSort("newest")}
                className="rounded-full focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--focus-ring)]"
              >
                <Badge className="gap-1.5 rounded-full pr-2 hover:border-accent/50">
                  Sort: {READ_SORT_LABELS[sort]}
                  <X className="h-3 w-3" aria-hidden="true" />
                </Badge>
              </button>
            ) : null}
            <Button variant="ghost" size="sm" onClick={clearFilters} className="ml-auto h-7 px-2 text-xs">
              Reset all
            </Button>
          </motion.div>
        ) : null}
      </AnimatePresence>

      {/* Compact Continue Reading above stream on mobile & tablet (<1160px) */}
      {!isWideDesktop && continueReadingItem ? (
        <ReadCompactContinueStrip continueReadingItem={continueReadingItem} />
      ) : null}

      {/* Main Content Layout: Editorial Column + Optional Data-Backed Right Rail */}
      <div
        className={cn(
          "flex flex-col gap-8",
          isWideDesktop && hasRightRailContent && "min-[1160px]:flex-row min-[1160px]:items-start"
        )}
      >
        <div
          ref={resultsGridRef}
          className={cn(
            "min-w-0 flex-1 space-y-8",
            isWideDesktop && !hasRightRailContent && "mx-auto w-full max-w-[56rem]"
          )}
        >
          {resultsLoadingState.isPending ? (
            <ArticleLoadingView
              phase={
                resultsLoadingState.phase as Exclude<
                  typeof resultsLoadingState.phase,
                  "ready" | "error"
                >
              }
              groundedTopics={resultsLoadingState.groundedTopics}
              renderSkeleton={() =>
                hasActiveFilters ? <ReadStreamOnlySkeleton /> : <ReadEditorialSkeleton />
              }
              cardRef={resultsLoadingState.cardRef}
              onCardFocusCapture={resultsLoadingState.cardFocusProps.onFocusCapture}
              onCardBlurCapture={resultsLoadingState.cardFocusProps.onBlurCapture}
              reservedMinHeightClass="min-h-[24rem]"
            />
          ) : null}

          {resultsLoadingState.phase === "error" ? (
            <ErrorState
              error={activeResultsQuery.error}
              onRetry={() => void activeResultsQuery.refetch()}
            />
          ) : null}

          {resultsLoadingState.phase === "ready" ? (
            <>
              {featuredEdition.leads.length > 0 ? (
                <ReadFeaturedSection
                  leads={featuredEdition.leads}
                  progressMap={progressMap}
                  onTagClick={(tag) =>
                    setTag(normalizeReadToken(activeTag) === normalizeReadToken(tag) ? "" : tag)
                  }
                />
              ) : null}

              {!isWideDesktop && featuredEdition.picks.length > 0 ? (
                <ReadCompactPicksStrip
                  picks={featuredEdition.picks}
                  startRank={featuredEdition.leads.length + 1}
                  progressMap={progressMap}
                />
              ) : null}

              {matchingPublicSyntheses.length > 0 && length === "all" ? (
                <section
                  aria-labelledby="read-syntheses-heading"
                  className="border-b border-subtle pb-6"
                >
                  <div className="flex flex-wrap items-baseline justify-between gap-2 pb-1">
                    <h2
                      id="read-syntheses-heading"
                      className="text-base font-semibold tracking-tight text-content-primary"
                    >
                      Published Synthesis
                    </h2>
                    <span className="text-xs text-content-muted tabular-nums">
                      {matchingPublicSyntheses.length} synthesis
                    </span>
                  </div>
                  <div className="divide-y divide-[var(--border-subtle)]">
                    {matchingPublicSyntheses.slice(0, isSearchMode ? 8 : 4).map((syn) => (
                      <PublicSynthesisRow key={`read-syn-${syn._id}`} synthesis={syn} />
                    ))}
                  </div>
                </section>
              ) : null}

              <section aria-labelledby="read-stream-heading" className="space-y-1">
                <div className="flex flex-wrap items-baseline justify-between gap-2 pb-2">
                  <h2
                    id="read-stream-heading"
                    className="text-base font-semibold tracking-tight text-content-primary"
                  >
                    {streamHeading}
                  </h2>
                  <p className="text-xs text-content-muted tabular-nums">
                    {buildStreamSummary(filteredArticles.length, query, activeTag, length)}
                  </p>
                </div>

                {visibleArticles.length > 0 ? (
                  <motion.div
                    key={`${query}:${activeTag}:${sort}:${length}`}
                    initial={articleReveal.initial}
                    animate={articleReveal.animate}
                    transition={articleReveal.transition}
                    aria-busy={resultsLoadingState.isBackgroundRefreshing}
                    className={cn(
                      "transition-opacity duration-150",
                      resultsLoadingState.isBackgroundRefreshing ? "opacity-70" : "opacity-100"
                    )}
                  >
                    <div className="divide-y divide-[var(--border-subtle)]">
                      {visibleArticles.map((article, index) => (
                        <ReadArticleRow
                          key={getArticleStableId(article) || `article-${index}`}
                          article={article}
                          priority={!featuredEdition.leads.length && index === 0}
                          progress={progressMap.get(article._id)}
                          onTagClick={(tag) =>
                            setTag(
                              normalizeReadToken(activeTag) === normalizeReadToken(tag)
                                ? ""
                                : tag
                            )
                          }
                        />
                      ))}
                    </div>

                    {remainingCount > 0 ? (
                      <div className="flex justify-center border-t border-subtle pt-6">
                        <Button
                          variant="secondary"
                          size="sm"
                          onClick={() => setVisibleLimit((limit) => limit + INITIAL_STREAM_LIMIT)}
                        >
                          Show more essays ({remainingCount} remaining)
                        </Button>
                      </div>
                    ) : null}
                  </motion.div>
                ) : (
                  <EmptyState
                    title="No essays match these filters"
                    description={
                      hasActiveFilters
                        ? "Try clearing one of the active filters or choosing another topic."
                        : "Published essays will appear here as writers share more work."
                    }
                    action={
                      hasActiveFilters ? (
                        <Button variant="secondary" onClick={clearFilters}>
                          Reset filters
                        </Button>
                      ) : undefined
                    }
                  />
                )}
              </section>
            </>
          ) : null}
        </div>

        {/* Sticky Data-Backed Right Rail on Wide Desktop (>=1160px) */}
        {isWideDesktop && hasRightRailContent ? (
          <ReadRightRail
            continueReadingItem={continueReadingItem}
            voices={voices}
            picks={featuredEdition.picks}
            startRank={featuredEdition.leads.length + 1}
            progressMap={progressMap}
          />
        ) : null}
      </div>

      {/* Compact Voices Footer below stream on mobile & tablet (<1160px) */}
      {!isWideDesktop && voices.length > 0 ? <ReadCompactVoicesFooter voices={voices} /> : null}
    </div>
  );
}
