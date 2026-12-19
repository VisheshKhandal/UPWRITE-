export type ArticleLoadingPhase =
  | "initial-pending"
  | "short-loading"
  | "slow-loading"
  | "extended-loading"
  | "ready"
  | "error";

export const ARTICLE_LOADING_TIMING = {
  shortWaitMs: 250,
  slowWaitMs: 3000,
  extendedWaitMs: 10000,
  transitionMs: 180,
  requestTimeoutMs: 20000
} as const;

export interface ArticleLoadingInputs {
  queryKey: string;
  isFetching: boolean;
  hasUsableData: boolean;
  hasError: boolean;
  enableSlowCard?: boolean;
}

export interface ArticleLoadingSnapshot {
  phase: ArticleLoadingPhase;
  queryKey: string;
  isBackgroundRefreshing: boolean;
}

export interface TimerAdapter {
  setTimeout: (callback: () => void, delayMs: number) => unknown;
  clearTimeout: (handle: unknown) => void;
}

const defaultTimerAdapter: TimerAdapter = {
  setTimeout: (callback, delayMs) => globalThis.setTimeout(callback, delayMs),
  clearTimeout: (handle) => globalThis.clearTimeout(handle as ReturnType<typeof setTimeout>)
};

export function isSlowCardPhase(phase: ArticleLoadingPhase): boolean {
  return phase === "slow-loading" || phase === "extended-loading";
}

export function isPendingPhase(phase: ArticleLoadingPhase): boolean {
  return (
    phase === "initial-pending" ||
    phase === "short-loading" ||
    phase === "slow-loading" ||
    phase === "extended-loading"
  );
}

/**
 * Synchronously resolves the effective phase for the current render so
 * completed data, errors, or query/route changes take effect immediately
 * without waiting for an effect cycle or leaving a stale loading card visible.
 */
export function deriveImmediateArticleLoadingSnapshot(
  inputs: ArticleLoadingInputs,
  snapshot: ArticleLoadingSnapshot
): ArticleLoadingSnapshot {
  const isBackgroundRefreshing = Boolean(inputs.hasUsableData && inputs.isFetching);

  if (inputs.hasUsableData) {
    return {
      phase: "ready",
      queryKey: inputs.queryKey,
      isBackgroundRefreshing
    };
  }

  if (inputs.hasError && !inputs.isFetching) {
    return {
      phase: "error",
      queryKey: inputs.queryKey,
      isBackgroundRefreshing: false
    };
  }

  if (snapshot.queryKey !== inputs.queryKey) {
    return {
      phase: "initial-pending",
      queryKey: inputs.queryKey,
      isBackgroundRefreshing: false
    };
  }

  if (!inputs.isFetching) {
    return {
      phase: "initial-pending",
      queryKey: inputs.queryKey,
      isBackgroundRefreshing: false
    };
  }

  const enableSlowCard = inputs.enableSlowCard !== false;
  const phase =
    !enableSlowCard && isSlowCardPhase(snapshot.phase)
      ? "short-loading"
      : snapshot.phase === "ready" || snapshot.phase === "error"
        ? "initial-pending"
        : snapshot.phase;

  return {
    phase,
    queryKey: inputs.queryKey,
    isBackgroundRefreshing: false
  };
}

export interface ArticleLoadingController {
  sync: (inputs: ArticleLoadingInputs) => ArticleLoadingSnapshot;
  getSnapshot: () => ArticleLoadingSnapshot;
  getActiveTimerCount: () => number;
  dispose: () => void;
}

export function createArticleLoadingController(
  onChange: (snapshot: ArticleLoadingSnapshot) => void,
  timers: TimerAdapter = defaultTimerAdapter,
  timing: Pick<typeof ARTICLE_LOADING_TIMING, "shortWaitMs" | "slowWaitMs" | "extendedWaitMs"> = ARTICLE_LOADING_TIMING
): ArticleLoadingController {
  let epoch = 0;
  let disposed = false;
  let sessionPending = false;
  let sessionEnableSlowCard = true;
  let lastInputs: ArticleLoadingInputs | null = null;
  const activeTimers = new Set<unknown>();

  let snapshot: ArticleLoadingSnapshot = {
    phase: "initial-pending",
    queryKey: "",
    isBackgroundRefreshing: false
  };

  const clearAllTimers = () => {
    epoch += 1;
    for (const handle of activeTimers) {
      timers.clearTimeout(handle);
    }
    activeTimers.clear();
  };

  const updateSnapshot = (next: ArticleLoadingSnapshot) => {
    if (
      snapshot.phase === next.phase &&
      snapshot.queryKey === next.queryKey &&
      snapshot.isBackgroundRefreshing === next.isBackgroundRefreshing
    ) {
      return;
    }
    snapshot = next;
    onChange(snapshot);
  };

  const schedulePhase = (
    delayMs: number,
    targetPhase: ArticleLoadingPhase,
    scheduledEpoch: number,
    scheduledKey: string
  ) => {
    let handle: unknown;
    handle = timers.setTimeout(() => {
      activeTimers.delete(handle);
      if (disposed) return;
      if (scheduledEpoch !== epoch) return;
      if (!lastInputs) return;
      if (lastInputs.queryKey !== scheduledKey) return;
      const effectiveError = lastInputs.hasError && !lastInputs.isFetching;
      if (!lastInputs.isFetching || lastInputs.hasUsableData || effectiveError) return;

      updateSnapshot({
        phase: targetPhase,
        queryKey: scheduledKey,
        isBackgroundRefreshing: false
      });
    }, delayMs);
    activeTimers.add(handle);
  };

  const sync = (inputs: ArticleLoadingInputs): ArticleLoadingSnapshot => {
    disposed = false;
    lastInputs = { ...inputs };
    const enableSlowCard = inputs.enableSlowCard !== false;

    if (inputs.hasUsableData) {
      clearAllTimers();
      sessionPending = false;
      updateSnapshot({
        phase: "ready",
        queryKey: inputs.queryKey,
        isBackgroundRefreshing: inputs.isFetching
      });
      return snapshot;
    }

    if (inputs.hasError && !inputs.isFetching) {
      clearAllTimers();
      sessionPending = false;
      updateSnapshot({
        phase: "error",
        queryKey: inputs.queryKey,
        isBackgroundRefreshing: false
      });
      return snapshot;
    }

    if (!inputs.isFetching) {
      clearAllTimers();
      sessionPending = false;
      updateSnapshot({
        phase: "initial-pending",
        queryKey: inputs.queryKey,
        isBackgroundRefreshing: false
      });
      return snapshot;
    }

    const needsNewTimerSession =
      !sessionPending ||
      snapshot.queryKey !== inputs.queryKey ||
      sessionEnableSlowCard !== enableSlowCard;

    if (needsNewTimerSession) {
      clearAllTimers();
      sessionPending = true;
      sessionEnableSlowCard = enableSlowCard;
      const scheduledEpoch = epoch;
      const scheduledKey = inputs.queryKey;

      updateSnapshot({
        phase: "initial-pending",
        queryKey: scheduledKey,
        isBackgroundRefreshing: false
      });

      schedulePhase(timing.shortWaitMs, "short-loading", scheduledEpoch, scheduledKey);
      if (enableSlowCard) {
        schedulePhase(timing.slowWaitMs, "slow-loading", scheduledEpoch, scheduledKey);
        schedulePhase(timing.extendedWaitMs, "extended-loading", scheduledEpoch, scheduledKey);
      }
    }

    return snapshot;
  };

  const dispose = () => {
    disposed = true;
    sessionPending = false;
    clearAllTimers();
  };

  return {
    sync,
    getSnapshot: () => snapshot,
    getActiveTimerCount: () => activeTimers.size,
    dispose
  };
}

export function buildFeedLoadingKey(params: {
  userId?: string | null;
  contentFilter: "articles" | "logs";
  feedSort: "latest" | "trending";
  page: number;
}): string {
  const userScope = params.userId ? String(params.userId) : "guest";
  return `today:${userScope}:${params.contentFilter}:${params.feedSort}:${params.page}`;
}

export function buildReadLoadingKey(params: {
  userId?: string | null;
  query: string;
}): string {
  const userScope = params.userId ? String(params.userId) : "guest";
  const trimmed = params.query.trim();
  if (trimmed.length >= 2) {
    return `read:${userScope}:search:${trimmed}`;
  }
  return `read:${userScope}:articles:48`;
}

export interface GroundedTopicSources {
  articles?: ReadonlyArray<{ tags?: ReadonlyArray<string> | null } | null> | null;
  trendingTags?: ReadonlyArray<{ name?: string | null; usageCount?: number | null } | null> | null;
  knowledgeAreas?: ReadonlyArray<{ name?: string | null; articleCount?: number | null } | null> | null;
}

/**
 * Collects real, deduplicated topic labels from already-available published
 * articles, trending tags, or configured knowledge areas. Never fabricates
 * placeholder topics or triggers network requests.
 */
export function selectGroundedTopics(
  sources: GroundedTopicSources,
  maxCount = 8
): string[] {
  const limit = Math.max(0, Math.floor(maxCount));
  if (limit === 0) return [];

  const counts = new Map<string, { label: string; score: number }>();

  const register = (rawName: string | null | undefined, weight: number) => {
    if (typeof rawName !== "string") return;
    const trimmed = rawName.trim();
    if (!trimmed) return;
    const key = trimmed.toLowerCase();
    const existing = counts.get(key);
    if (existing) {
      existing.score += weight;
    } else {
      counts.set(key, { label: trimmed, score: weight });
    }
  };

  if (sources.articles) {
    for (const article of sources.articles) {
      if (!article?.tags) continue;
      for (const tag of article.tags) {
        register(tag, 2);
      }
    }
  }

  if (sources.trendingTags) {
    for (const tag of sources.trendingTags) {
      if (!tag) continue;
      if (typeof tag.usageCount === "number" && tag.usageCount <= 0) continue;
      register(tag.name, Math.max(1, tag.usageCount ?? 1));
    }
  }

  if (sources.knowledgeAreas) {
    for (const area of sources.knowledgeAreas) {
      if (!area) continue;
      if (typeof area.articleCount === "number" && area.articleCount <= 0) continue;
      register(area.name, Math.max(1, area.articleCount ?? 1));
    }
  }

  return [...counts.values()]
    .sort((a, b) => b.score - a.score || a.label.localeCompare(b.label))
    .slice(0, limit)
    .map((entry) => entry.label);
}
