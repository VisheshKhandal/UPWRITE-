import type { Article } from "../../types/models";

export type StudioPublishedSort = "latest" | "most-read";

export interface StudioMetrics {
  totalReads: number;
  totalLikes: number;
  totalShares: number;
  totalComments: number;
  totalEngagement: number;
  publishedCount: number;
  draftsCount: number;
  inboxCount: number;
  followersCount: number;
}

export const countArticleWords = (content?: string): number => {
  if (!content) return 0;
  const plain = content.replace(/<[^>]*>/g, " ").trim();
  if (!plain) return 0;
  return plain.split(/\s+/).filter(Boolean).length;
};

export const estimateReadMinutes = (words: number): number =>
  Math.max(1, Math.round(words / 200));

export const computeStudioMetrics = (params: {
  published: Article[];
  drafts: Article[];
  inboxCount: number;
  followersCount: number;
}): StudioMetrics => {
  let totalReads = 0;
  let totalLikes = 0;
  let totalShares = 0;
  let totalComments = 0;

  for (const article of params.published) {
    totalReads += article.stats?.viewsCount ?? 0;
    totalLikes += article.stats?.likesCount ?? 0;
    totalShares += article.stats?.sharesCount ?? 0;
    totalComments += article.stats?.commentsCount ?? 0;
  }

  return {
    totalReads,
    totalLikes,
    totalShares,
    totalComments,
    totalEngagement: totalLikes + totalShares + totalComments,
    publishedCount: params.published.length,
    draftsCount: params.drafts.length,
    inboxCount: params.inboxCount,
    followersCount: params.followersCount
  };
};

const articleResonanceScore = (article: Article): number =>
  (article.stats?.viewsCount ?? 0) +
  (article.stats?.likesCount ?? 0) * 3 +
  (article.stats?.sharesCount ?? 0) * 4 +
  (article.stats?.commentsCount ?? 0) * 3;

export const selectTopResonatingArticle = (published: Article[]): Article | null => {
  if (!published.length) return null;
  return [...published].sort((a, b) => {
    const scoreDiff = articleResonanceScore(b) - articleResonanceScore(a);
    if (scoreDiff !== 0) return scoreDiff;
    const viewsDiff = (b.stats?.viewsCount ?? 0) - (a.stats?.viewsCount ?? 0);
    if (viewsDiff !== 0) return viewsDiff;
    return new Date(b.publishedAt ?? b.createdAt).getTime() - new Date(a.publishedAt ?? a.createdAt).getTime();
  })[0] ?? null;
};

export const sortPublishedArticles = (
  published: Article[],
  sortBy: StudioPublishedSort
): Article[] => {
  return [...published].sort((a, b) => {
    if (sortBy === "most-read") {
      const viewsDiff = (b.stats?.viewsCount ?? 0) - (a.stats?.viewsCount ?? 0);
      if (viewsDiff !== 0) return viewsDiff;
      const scoreDiff = articleResonanceScore(b) - articleResonanceScore(a);
      if (scoreDiff !== 0) return scoreDiff;
    }
    return new Date(b.publishedAt ?? b.createdAt).getTime() - new Date(a.publishedAt ?? a.createdAt).getTime();
  });
};
