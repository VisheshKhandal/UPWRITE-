import {
  ArrowUpDown,
  Check,
  ChevronDown,
  Clock,
  Flame,
  Heart,
  MoreHorizontal,
  Search,
  X
} from "lucide-react";
import { motion } from "framer-motion";
import {
  type FormEvent,
  type KeyboardEvent,
  type RefObject,
  useEffect,
  useRef,
  useState
} from "react";
import { MOTION_DURATION, MOTION_EASE, MOTION_SPRING, useReducedMotionPreference } from "../../motion/system";
import { cn } from "../../utils/cn";
import { FloatingDropdown } from "../ui/FloatingDropdown";
import {
  normalizeReadToken,
  READ_SORT_LABELS,
  type ReadLengthBucketOption,
  type ReadLengthFilter,
  type ReadSort,
  type TopicArea
} from "./readUtils";

interface ReadControlsBarProps {
  topics: TopicArea[];
  topicsLoading: boolean;
  activeTag: string;
  onSelectTag: (tag: string) => void;
  searchValue: string;
  onSearchValueChange: (value: string) => void;
  onSearchSubmit: (event: FormEvent<HTMLFormElement>) => void;
  onClearSearch: () => void;
  searchHint: string | null;
  searchInputRef: RefObject<HTMLInputElement | null>;
  searchPending: boolean;
  lengthBuckets: ReadLengthBucketOption[];
  lengthFilter: ReadLengthFilter;
  onSelectLength: (length: ReadLengthFilter) => void;
  sort: ReadSort;
  hasEngagementData: boolean;
  hasLikeData: boolean;
  onSelectSort: (sort: ReadSort) => void;
}

export const ReadControlsBar = ({
  topics,
  topicsLoading,
  activeTag,
  onSelectTag,
  searchValue,
  onSearchValueChange,
  onSearchSubmit,
  onClearSearch,
  searchHint,
  searchInputRef,
  searchPending,
  lengthBuckets,
  lengthFilter,
  onSelectLength,
  sort,
  hasEngagementData,
  hasLikeData,
  onSelectSort
}: ReadControlsBarProps) => {
  const reducedMotion = useReducedMotionPreference();
  const scrollerRef = useRef<HTMLDivElement | null>(null);
  const startSentinelRef = useRef<HTMLSpanElement | null>(null);
  const endSentinelRef = useRef<HTMLSpanElement | null>(null);
  const activeTopicButtonRef = useRef<HTMLButtonElement | null>(null);

  const sortTriggerRef = useRef<HTMLButtonElement | null>(null);
  const sortListRef = useRef<HTMLDivElement | null>(null);
  const [sortOpen, setSortOpen] = useState(false);

  const topicsMenuTriggerRef = useRef<HTMLButtonElement | null>(null);
  const topicsMenuListRef = useRef<HTMLDivElement | null>(null);
  const [topicsMenuOpen, setTopicsMenuOpen] = useState(false);

  // Scrollability fade fallback when scroll-driven animations are unavailable
  useEffect(() => {
    const scroller = scrollerRef.current;
    const startEl = startSentinelRef.current;
    const endEl = endSentinelRef.current;
    if (!scroller || !startEl || !endEl) return;
    if (typeof CSS !== "undefined" && CSS.supports("animation-timeline", "scroll()")) return;
    if (typeof IntersectionObserver === "undefined") return;

    const observer = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          if (entry.target === startEl) {
            scroller.classList.toggle("more-start", !entry.isIntersecting);
          } else if (entry.target === endEl) {
            scroller.classList.toggle("more-end", !entry.isIntersecting);
          }
        }
      },
      { root: scroller, threshold: 0.99 }
    );

    observer.observe(startEl);
    observer.observe(endEl);
    return () => observer.disconnect();
  }, [topics.length]);

  // Keep active topic button visible inside horizontal scroller
  useEffect(() => {
    const btn = activeTopicButtonRef.current;
    if (!btn) return;
    btn.scrollIntoView({
      block: "nearest",
      inline: "nearest",
      behavior: reducedMotion ? "auto" : "smooth"
    });
  }, [activeTag, reducedMotion]);

  const sortOptions: Array<{ value: ReadSort; label: string; icon: typeof Clock }> = [
    { value: "newest", label: READ_SORT_LABELS.newest, icon: Clock }
  ];
  if (hasEngagementData) {
    sortOptions.push({ value: "popular", label: READ_SORT_LABELS.popular, icon: Flame });
  }
  if (hasLikeData) {
    sortOptions.push({ value: "liked", label: READ_SORT_LABELS.liked, icon: Heart });
  }

  const handleMenuArrowNav = (
    event: KeyboardEvent<HTMLDivElement>,
    container: HTMLDivElement | null,
    onClose: () => void,
    trigger: HTMLButtonElement | null
  ) => {
    if (!container) return;
    if (event.key === "Escape") {
      event.preventDefault();
      onClose();
      trigger?.focus();
      return;
    }
    if (!["ArrowDown", "ArrowUp", "Home", "End"].includes(event.key)) return;
    const items = Array.from(container.querySelectorAll<HTMLButtonElement>("button"));
    if (!items.length) return;
    event.preventDefault();
    const current = items.indexOf(document.activeElement as HTMLButtonElement);
    let next = 0;
    if (event.key === "Home") next = 0;
    else if (event.key === "End") next = items.length - 1;
    else if (current < 0) next = event.key === "ArrowUp" ? items.length - 1 : 0;
    else next = (current + (event.key === "ArrowUp" ? -1 : 1) + items.length) % items.length;
    items[next]?.focus();
  };

  const showLengthControls = lengthBuckets.length >= 2 || lengthFilter !== "all";
  const showTopicsOverflowMenu = topics.length > 6;

  return (
    <section aria-label="Filter and sort reading stream" className="space-y-3 border-b border-subtle pb-4">
      {/* Horizontal Topic Bar */}
      {topicsLoading ? (
        <div className="flex items-center gap-2 overflow-hidden py-0.5" aria-hidden="true">
          {[0, 1, 2, 3, 4, 5].map((item) => (
            <div key={item} className="h-8 w-20 shrink-0 animate-pulse rounded-full bg-surface-subtle" />
          ))}
        </div>
      ) : topics.length > 0 ? (
        <div className="flex items-center gap-2">
          <div
            ref={scrollerRef}
            role="group"
            aria-label="Filter articles by topic"
            className="read-topic-scroller min-w-0 flex-1 gap-1.5 py-0.5"
          >
            <span
              ref={startSentinelRef}
              aria-hidden="true"
              className="h-4 w-px shrink-0"
            />
            <button
              ref={!activeTag ? activeTopicButtonRef : undefined}
              type="button"
              onClick={() => onSelectTag("")}
              aria-pressed={!activeTag}
              className={cn(
                "relative isolate inline-flex h-8 shrink-0 snap-start items-center rounded-full px-3 text-xs font-medium whitespace-nowrap transition-colors duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--focus-ring)]",
                !activeTag
                  ? "text-content-accent font-semibold"
                  : "text-content-muted hover:bg-surface-hover/70 hover:text-content-primary"
              )}
            >
              {!activeTag ? (
                <motion.span
                  layoutId={reducedMotion ? undefined : "read-topic-active"}
                  transition={reducedMotion ? { duration: 0 } : MOTION_SPRING.indicator}
                  className="pointer-events-none absolute inset-0 rounded-full border border-accent/55 bg-accent-subtle"
                  aria-hidden="true"
                />
              ) : null}
              <span className="relative z-10">All topics</span>
            </button>

            {topics.map((topic) => {
              const isActive = normalizeReadToken(activeTag) === topic.key;
              return (
                <button
                  key={topic.key}
                  ref={isActive ? activeTopicButtonRef : undefined}
                  type="button"
                  onClick={() => onSelectTag(isActive ? "" : topic.name)}
                  aria-pressed={isActive}
                  className={cn(
                    "relative isolate inline-flex h-8 shrink-0 snap-start items-center rounded-full px-3 text-xs font-medium whitespace-nowrap transition-colors duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--focus-ring)]",
                    isActive
                      ? "text-content-accent font-semibold"
                      : "text-content-secondary hover:bg-surface-hover/70 hover:text-content-primary"
                  )}
                >
                  {isActive ? (
                    <motion.span
                      layoutId={reducedMotion ? undefined : "read-topic-active"}
                      transition={reducedMotion ? { duration: 0 } : MOTION_SPRING.indicator}
                      className="pointer-events-none absolute inset-0 rounded-full border border-accent/55 bg-accent-subtle"
                      aria-hidden="true"
                    />
                  ) : null}
                  <span className="relative z-10">{topic.name}</span>
                </button>
              );
            })}
            <span
              ref={endSentinelRef}
              aria-hidden="true"
              className="h-4 w-px shrink-0"
            />
          </div>

          {showTopicsOverflowMenu ? (
            <div className="shrink-0">
              <button
                ref={topicsMenuTriggerRef}
                type="button"
                aria-haspopup="menu"
                aria-expanded={topicsMenuOpen}
                aria-label="Browse all topics"
                title="Browse all topics"
                onClick={() => setTopicsMenuOpen((open) => !open)}
                className={cn(
                  "inline-flex h-8 w-8 items-center justify-center rounded-full border transition-colors duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--focus-ring)]",
                  topicsMenuOpen
                    ? "border-accent/50 bg-accent-subtle text-content-accent"
                    : "border-subtle bg-surface text-content-muted hover:bg-surface-hover hover:text-content-primary"
                )}
              >
                <MoreHorizontal className="h-4 w-4" aria-hidden="true" />
              </button>

              <FloatingDropdown
                isOpen={topicsMenuOpen}
                onClose={() => setTopicsMenuOpen(false)}
                triggerRef={topicsMenuTriggerRef}
                align="right"
                minWidth="min-w-56"
                contentClassName="border border-subtle shadow-elevated"
              >
                <div
                  ref={topicsMenuListRef}
                  onKeyDown={(event) =>
                    handleMenuArrowNav(
                      event,
                      topicsMenuListRef.current,
                      () => setTopicsMenuOpen(false),
                      topicsMenuTriggerRef.current
                    )
                  }
                  className="grid max-h-72 gap-0.5 overflow-y-auto"
                >
                  <p className="px-2.5 py-1 text-[11px] font-semibold uppercase tracking-[0.08em] text-content-muted">
                    Topics ({topics.length})
                  </p>
                  <button
                    type="button"
                    role="menuitemradio"
                    aria-checked={!activeTag}
                    onClick={() => {
                      onSelectTag("");
                      setTopicsMenuOpen(false);
                      topicsMenuTriggerRef.current?.focus();
                    }}
                    className={cn(
                      "flex min-h-8 w-full items-center justify-between gap-2 rounded-md px-2.5 py-1.5 text-left text-xs font-medium transition-colors hover:bg-surface-hover focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--focus-ring)]",
                      !activeTag ? "bg-surface-hover text-content-accent" : "text-content-secondary"
                    )}
                  >
                    <span>All topics</span>
                    {!activeTag ? <Check className="h-3.5 w-3.5 text-content-accent" aria-hidden="true" /> : null}
                  </button>
                  {topics.map((topic) => {
                    const active = normalizeReadToken(activeTag) === topic.key;
                    return (
                      <button
                        key={topic.key}
                        type="button"
                        role="menuitemradio"
                        aria-checked={active}
                        onClick={() => {
                          onSelectTag(active ? "" : topic.name);
                          setTopicsMenuOpen(false);
                          topicsMenuTriggerRef.current?.focus();
                        }}
                        className={cn(
                          "flex min-h-8 w-full items-center justify-between gap-2 rounded-md px-2.5 py-1.5 text-left text-xs font-medium transition-colors hover:bg-surface-hover focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--focus-ring)]",
                          active ? "bg-surface-hover text-content-accent" : "text-content-secondary"
                        )}
                      >
                        <span className="truncate">{topic.name}</span>
                        <span className="shrink-0 text-[11px] text-content-muted tabular-nums">
                          {topic.count}
                        </span>
                      </button>
                    );
                  })}
                </div>
              </FloatingDropdown>
            </div>
          ) : null}
        </div>
      ) : null}

      {/* Utility Strip: Compact Read Filter + Reading Time + Sort */}
      <div className="flex flex-wrap items-center gap-2.5">
        <form onSubmit={onSearchSubmit} role="search" className="relative min-w-0 flex-1 basis-[14rem] sm:max-w-sm">
          <div className="flex h-9 items-center gap-2 rounded-md border border-subtle bg-surface/75 px-3 transition-[border-color,background-color,box-shadow] duration-150 focus-within:border-accent focus-within:bg-surface focus-within:ring-2 focus-within:ring-[var(--focus-ring)]">
            <Search className="h-3.5 w-3.5 shrink-0 text-content-muted" aria-hidden="true" />
            <input
              ref={searchInputRef}
              type="search"
              value={searchValue}
              onChange={(event) => onSearchValueChange(event.target.value)}
              placeholder="Filter essays, topics, or keywords..."
              aria-label="Filter essays on Read"
              className="h-full w-full min-w-0 bg-transparent text-xs text-content-primary placeholder:text-content-muted focus:outline-none [&::-webkit-search-cancel-button]:hidden"
            />
            {searchPending ? (
              <span
                aria-hidden="true"
                className="h-3 w-3 shrink-0 animate-spin rounded-full border-[1.5px] border-content-muted border-t-accent"
              />
            ) : null}
            {searchValue.length > 0 ? (
              <button
                type="button"
                onClick={onClearSearch}
                aria-label="Clear filter query"
                title="Clear filter"
                className="inline-flex h-5 w-5 shrink-0 items-center justify-center rounded-full text-content-muted transition-colors hover:bg-surface-hover hover:text-content-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--focus-ring)]"
              >
                <X className="h-3 w-3" aria-hidden="true" />
              </button>
            ) : null}
          </div>
          {searchHint ? (
            <p role="status" aria-live="polite" className="mt-1 text-[11px] text-content-muted">
              {searchHint}
            </p>
          ) : null}
        </form>

        <div className="ml-auto flex flex-wrap items-center gap-2">
          {showLengthControls ? (
            <div
              role="group"
              aria-label="Filter by reading time"
              className="inline-flex items-center rounded-md border border-subtle bg-surface/75 p-0.5"
            >
              <button
                type="button"
                aria-pressed={lengthFilter === "all"}
                onClick={() => onSelectLength("all")}
                className={cn(
                  "inline-flex h-7 items-center rounded-sm px-2.5 text-xs font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--focus-ring)]",
                  lengthFilter === "all"
                    ? "bg-surface-elevated text-content-primary shadow-panel"
                    : "text-content-muted hover:text-content-primary"
                )}
              >
                All
              </button>
              {lengthBuckets.map((bucket) => {
                const active = lengthFilter === bucket.value;
                return (
                  <button
                    key={bucket.value}
                    type="button"
                    aria-pressed={active}
                    aria-label={bucket.label}
                    title={bucket.label}
                    onClick={() => onSelectLength(active ? "all" : bucket.value)}
                    className={cn(
                      "inline-flex h-7 items-center rounded-sm px-2 text-xs font-medium tabular-nums transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--focus-ring)]",
                      active
                        ? "bg-accent-subtle text-content-accent font-semibold"
                        : "text-content-muted hover:text-content-primary"
                    )}
                  >
                    {bucket.shortLabel}
                  </button>
                );
              })}
            </div>
          ) : null}

          {sortOptions.length > 1 ? (
            <div className="shrink-0">
              <button
                ref={sortTriggerRef}
                type="button"
                aria-haspopup="menu"
                aria-expanded={sortOpen}
                aria-label={`Sort articles (current: ${READ_SORT_LABELS[sort]})`}
                onClick={() => setSortOpen((open) => !open)}
                className={cn(
                  "inline-flex h-9 items-center gap-2 rounded-md border px-3 text-xs font-medium transition-[background-color,border-color,color] duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--focus-ring)]",
                  sortOpen || sort !== "newest"
                    ? "border-accent/45 bg-surface-elevated text-content-accent"
                    : "border-subtle bg-surface/75 text-content-secondary hover:bg-surface-hover hover:text-content-primary"
                )}
              >
                <ArrowUpDown className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                <span>{READ_SORT_LABELS[sort]}</span>
                <ChevronDown
                  className={cn(
                    "h-3.5 w-3.5 text-content-muted transition-transform duration-150",
                    sortOpen && "rotate-180 text-content-accent"
                  )}
                  aria-hidden="true"
                />
              </button>

              <FloatingDropdown
                isOpen={sortOpen}
                onClose={() => setSortOpen(false)}
                triggerRef={sortTriggerRef}
                align="right"
                minWidth="min-w-44"
                contentClassName="border border-subtle shadow-elevated"
              >
                <div
                  ref={sortListRef}
                  onKeyDown={(event) =>
                    handleMenuArrowNav(
                      event,
                      sortListRef.current,
                      () => setSortOpen(false),
                      sortTriggerRef.current
                    )
                  }
                  className="grid gap-0.5"
                >
                  <p className="px-2.5 py-1 text-[11px] font-semibold uppercase tracking-[0.08em] text-content-muted">
                    Sort essays
                  </p>
                  {sortOptions.map((option) => {
                    const active = sort === option.value;
                    return (
                      <button
                        key={option.value}
                        type="button"
                        role="menuitemradio"
                        aria-checked={active}
                        onClick={() => {
                          onSelectSort(option.value);
                          setSortOpen(false);
                          sortTriggerRef.current?.focus();
                        }}
                        className={cn(
                          "flex min-h-8 w-full items-center justify-between gap-3 rounded-md px-2.5 py-1.5 text-left text-xs font-medium transition-colors hover:bg-surface-hover focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--focus-ring)]",
                          active ? "bg-surface-hover text-content-primary" : "text-content-secondary"
                        )}
                      >
                        <span className="inline-flex items-center gap-2">
                          <option.icon
                            className={cn("h-3.5 w-3.5", active ? "text-content-accent" : "text-content-muted")}
                            aria-hidden="true"
                          />
                          <span>{option.label}</span>
                        </span>
                        {active ? (
                          <motion.span
                            initial={reducedMotion ? false : { scale: 0.7, opacity: 0 }}
                            animate={{ scale: 1, opacity: 1 }}
                            transition={{ duration: MOTION_DURATION.fast, ease: MOTION_EASE }}
                          >
                            <Check className="h-3.5 w-3.5 text-content-accent" aria-hidden="true" />
                          </motion.span>
                        ) : null}
                      </button>
                    );
                  })}
                </div>
              </FloatingDropdown>
            </div>
          ) : null}
        </div>
      </div>
    </section>
  );
};
