import type { ReadingProgress } from "../../features/readingProgress/readingProgressApi";
import type { Article } from "../../types/models";

export type ReadSort = "newest" | "popular" | "liked";
export type ReadLengthFilter = "all" | "quick" | "standard" | "deep";

export interface ReadLengthBucketOption {
  value: Exclude<ReadLengthFilter, "all">;
  label: string;
  shortLabel: string;
  count: number;
}

export interface ReadArticleProgressSummary {
  progressPercent: number;
  completed: boolean;
}

export interface TopicArea {
  key: string;
  name: string;
  count: number;
}

export const READ_SORT_LABELS: Record<ReadSort, string> = {
  newest: "Newest",
  popular: "Popular",
  liked: "Most liked"
};

export const READ_LENGTH_LABELS: Record<Exclude<ReadLengthFilter, "all">, { label: string; shortLabel: string }> = {
  quick: { label: "Quick (<5m)", shortLabel: "<5m" },
  standard: { label: "Standard (5–10m)", shortLabel: "5–10m" },
  deep: { label: "Deep dive (10m+)", shortLabel: "10m+" }
};

export const normalizeReadToken = (value: string): string => value.trim().toLowerCase();

export const getArticleStableId = (article: Pick<Article, "_id" | "slug" | "author">): string => {
  const id = article._id?.trim();
  if (id) return id;
  const username = article.author?.username?.trim().toLowerCase();
  const slug = article.slug?.trim().toLowerCase();
  if (username && slug) return `${username}/${slug}`;
  return "";
};

export const getArticleHref = (article: Pick<Article, "slug" | "author">): string => {
  const username = article.author?.username?.trim();
  const slug = article.slug?.trim();
  return username && slug ? `/articles/${username}/${slug}` : "/read";
};

export const hasArticleRoute = (article: Pick<Article, "slug" | "author">): boolean =>
  Boolean(article.author?.username?.trim() && article.slug?.trim());

/**
 * Deduplicates articles strictly by stable identifier (`_id`, or `author/slug`
 * only if `_id` is absent). Never deduplicates solely because two articles share a title.
 */
export const dedupeArticlesById = (articles: readonly Article[]): Article[] => {
  const seen = new Set<string>();
  const result: Article[] = [];

  for (const article of articles) {
    if (!article) continue;
    const stableId = getArticleStableId(article);
    if (!stableId) {
      result.push(article);
      continue;
    }
    if (seen.has(stableId)) continue;
    seen.add(stableId);
    result.push(article);
  }

  return result;
};

export const newestFirst = (a: Article, b: Article): number =>
  new Date(b.publishedAt ?? b.createdAt).getTime() - new Date(a.publishedAt ?? a.createdAt).getTime();

export const parseReadSearchParams = (
  params: URLSearchParams
): {
  query: string;
  activeTag: string;
  sort: ReadSort;
  length: ReadLengthFilter;
} => {
  const query = params.get("q")?.trim() ?? "";
  const activeTag = params.get("tag")?.trim() ?? "";
  const rawSort = params.get("sort");
  const sort: ReadSort =
    rawSort === "popular" ? "popular" : rawSort === "liked" ? "liked" : "newest";

  const rawLength = params.get("length");
  const length: ReadLengthFilter =
    rawLength === "quick" || rawLength === "standard" || rawLength === "deep"
      ? rawLength
      : "all";

  return { query, activeTag, sort, length };
};

export const getReadingLengthBucket = (
  minutes: number | undefined | null
): Exclude<ReadLengthFilter, "all"> | null => {
  if (typeof minutes !== "number" || !Number.isFinite(minutes) || minutes <= 0) {
    return null;
  }
  if (minutes < 5) return "quick";
  if (minutes <= 10) return "standard";
  return "deep";
};

export const getAvailableLengthBuckets = (articles: readonly Article[]): ReadLengthBucketOption[] => {
  const counts: Record<Exclude<ReadLengthFilter, "all">, number> = {
    quick: 0,
    standard: 0,
    deep: 0
  };

  for (const article of articles) {
    const bucket = getReadingLengthBucket(article.readingTimeMinutes);
    if (bucket) counts[bucket] += 1;
  }

  return (["quick", "standard", "deep"] as const)
    .filter((value) => counts[value] > 0)
    .map((value) => ({
      value,
      label: READ_LENGTH_LABELS[value].label,
      shortLabel: READ_LENGTH_LABELS[value].shortLabel,
      count: counts[value]
    }));
};

export const matchesReadLength = (article: Article, filter: ReadLengthFilter): boolean => {
  if (filter === "all") return true;
  return getReadingLengthBucket(article.readingTimeMinutes) === filter;
};

export const sortReadArticles = (articles: readonly Article[], sort: ReadSort): Article[] =>
  [...articles].sort((a, b) => {
    if (sort === "popular") {
      const aScore =
        (a.stats?.viewsCount ?? 0) +
        (a.stats?.likesCount ?? 0) * 2 +
        (a.stats?.bookmarksCount ?? 0) * 3;
      const bScore =
        (b.stats?.viewsCount ?? 0) +
        (b.stats?.likesCount ?? 0) * 2 +
        (b.stats?.bookmarksCount ?? 0) * 3;
      return bScore - aScore || newestFirst(a, b);
    }
    if (sort === "liked") {
      return (b.stats?.likesCount ?? 0) - (a.stats?.likesCount ?? 0) || newestFirst(a, b);
    }
    return newestFirst(a, b);
  });

export const extractTopicAreas = (articles: readonly Article[], limit = 16): TopicArea[] => {
  const counts = new Map<string, { name: string; count: number }>();

  for (const article of articles) {
    for (const rawTag of article.tags ?? []) {
      const trimmed = rawTag?.trim();
      const key = trimmed ? normalizeReadToken(trimmed) : "";
      if (!key) continue;
      const current = counts.get(key);
      counts.set(key, {
        name: current?.name ?? trimmed,
        count: (current?.count ?? 0) + 1
      });
    }
  }

  return [...counts.entries()]
    .map(([key, value]) => ({ key, ...value }))
    .sort((a, b) => b.count - a.count || a.name.localeCompare(b.name))
    .slice(0, limit);
};

export const selectFeaturedEdition = (
  topArticles: readonly Article[],
  streamCatalog: readonly Article[]
): {
  leads: Article[];
  picks: Article[];
  featuredIds: Set<string>;
} => {
  const catalogById = new Map<string, Article>();
  for (const item of streamCatalog) {
    const id = getArticleStableId(item);
    if (id) catalogById.set(id, item);
  }

  const eligibleTop = dedupeArticlesById(topArticles)
    .filter((article) => {
      const score =
        (article.stats?.viewsCount ?? 0) +
        (article.stats?.likesCount ?? 0) +
        (article.stats?.bookmarksCount ?? 0);
      return score > 0;
    })
    .map((article) => {
      const id = getArticleStableId(article);
      const liveMatch = id ? catalogById.get(id) : undefined;
      return liveMatch
        ? {
            ...article,
            viewerLiked: liveMatch.viewerLiked ?? article.viewerLiked,
            viewerSaved: liveMatch.viewerSaved ?? article.viewerSaved,
            stats: liveMatch.stats ?? article.stats
          }
        : article;
    });

  if (!eligibleTop.length || streamCatalog.length <= 2) {
    return { leads: [], picks: [], featuredIds: new Set() };
  }

  // Leave at least two non-featured articles in the main stream when catalog is small.
  let remainingInCatalog = streamCatalog.length;
  const selected: Article[] = [];

  for (const candidate of eligibleTop) {
    if (selected.length >= 5) break;
    const id = getArticleStableId(candidate);
    const inCatalog = id ? catalogById.has(id) : false;
    if (inCatalog && remainingInCatalog - 1 < 2) {
      continue;
    }
    selected.push(candidate);
    if (inCatalog) remainingInCatalog -= 1;
  }

  if (!selected.length) {
    return { leads: [], picks: [], featuredIds: new Set() };
  }

  const featuredIds = new Set(
    selected.map((item) => getArticleStableId(item)).filter(Boolean)
  );

  // Showcase up to two top-ranked essays side-by-side; remaining picks move to More top picks.
  const leadCount = selected.length >= 2 ? 2 : 1;

  return {
    leads: selected.slice(0, leadCount),
    picks: selected.slice(leadCount),
    featuredIds
  };
};

export const buildArticleProgressMap = (
  records: readonly ReadingProgress[] | undefined | null
): Map<string, ReadArticleProgressSummary> => {
  const map = new Map<string, ReadArticleProgressSummary>();
  if (!records?.length) return map;

  for (const entry of records) {
    const articleId =
      typeof entry.article === "string" ? entry.article : entry.article?._id;
    if (!articleId) continue;

    const pct = Number(entry.progressPercent ?? 0);
    if (!Number.isFinite(pct) || pct <= 0) continue;

    const completed = Boolean(entry.completedAt) || pct >= 100;
    map.set(articleId, {
      progressPercent: completed ? 100 : Math.min(99, Math.max(1, Math.round(pct))),
      completed
    });
  }

  return map;
};
