import crypto from "node:crypto";
import { env } from "../config/env";
import { ArticleModel, ArticleStatus } from "../models/Article";
import { POST_MAX_SOURCES, PostSourceKind } from "../models/Post";
import { UserModel } from "../models/User";
import { AppError } from "../utils/AppError";
import { buildVisibilityFilter } from "./contentAccess.service";
import {
  matchUpwriteArticleUrl,
  normalizeExternalSourceUrl,
  sanitizePlainText,
  SourceUrlValidationError
} from "../utils/sourceUrl";

export interface UpwriteArticleSourceInput {
  sourceId?: string;
  kind: PostSourceKind.UPWRITE_ARTICLE;
  articleId: string;
}

export interface ExternalLinkSourceInput {
  sourceId?: string;
  kind: PostSourceKind.EXTERNAL_LINK;
  url: string;
  title?: string;
  siteName?: string;
  authorName?: string;
  excerpt?: string;
}

export type PostSourceInput = UpwriteArticleSourceInput | ExternalLinkSourceInput;

export interface StoredPostSource {
  sourceId: string;
  kind: PostSourceKind;
  article?: string;
  url?: string;
  normalizedKey?: string;
  title?: string;
  hostname?: string;
  siteName?: string;
  authorName?: string;
  excerpt?: string;
}

export interface SerializedUpwriteArticleSource {
  sourceId: string;
  kind: PostSourceKind.UPWRITE_ARTICLE;
  articleId: string;
  available: boolean;
  title?: string;
  slug?: string;
  readingTimeMinutes?: number;
  author?: {
    _id: string;
    name: string;
    username: string;
    avatar?: { url?: string; secureUrl?: string };
  };
}

export interface SerializedExternalLinkSource {
  sourceId: string;
  kind: PostSourceKind.EXTERNAL_LINK;
  url: string;
  title: string;
  hostname: string;
  siteName?: string;
  authorName?: string;
  excerpt?: string;
}

export type SerializedPostSource = SerializedUpwriteArticleSource | SerializedExternalLinkSource;

interface PublicArticleRecord {
  _id: unknown;
  title: string;
  slug: string;
  readingTimeMinutes?: number;
  author?: {
    _id: unknown;
    name?: string;
    username?: string;
    avatar?: { url?: string; secureUrl?: string };
  } | null;
}

const makeStableSourceId = (candidate?: string) => {
  const cleaned = sanitizePlainText(candidate, 64)?.replace(/[^a-zA-Z0-9_-]/g, "");
  return cleaned && cleaned.length >= 6 ? cleaned : `src_${crypto.randomUUID().replace(/-/g, "").slice(0, 16)}`;
};

export const getConfiguredUpwriteOrigins = (): string[] => {
  const origins = [...env.CLIENT_ORIGINS, env.CLIENT_URL];
  if (env.isDevelopment) {
    origins.push("http://localhost:5173", "http://127.0.0.1:5173", "http://localhost:4173", "http://127.0.0.1:4173");
  }
  return Array.from(new Set(origins.filter(Boolean)));
};

export const resolvePublicUpwriteArticle = async (input: {
  articleId?: string;
  url?: string;
}): Promise<Omit<SerializedUpwriteArticleSource, "sourceId" | "kind"> | null> => {
  let filter: Record<string, unknown> | null = null;

  if (input.articleId) {
    filter = {
      _id: input.articleId,
      status: ArticleStatus.PUBLISHED,
      deletedAt: { $exists: false }
    };
  } else if (input.url) {
    const matched = matchUpwriteArticleUrl(input.url, getConfiguredUpwriteOrigins());
    if (!matched) return null;
    const author = await UserModel.findOne({
      username: matched.username,
      deletedAt: { $exists: false }
    })
      .select("_id")
      .lean();
    if (!author) return null;
    filter = {
      author: author._id,
      slug: matched.slug,
      status: ArticleStatus.PUBLISHED,
      deletedAt: { $exists: false }
    };
  }

    if (!filter) return null;

  const visibilityFilter = await buildVisibilityFilter();
  const article = await ArticleModel.findOne({ $and: [filter, visibilityFilter] })
    .select("title slug readingTimeMinutes author")
    .populate("author", "name username avatar")
    .lean<PublicArticleRecord | null>();

  if (!article || !article.author?.username) {
    return null;
  }

  return {
    articleId: String(article._id),
    available: true,
    title: article.title,
    slug: article.slug,
    readingTimeMinutes: article.readingTimeMinutes,
    author: {
      _id: String(article.author._id),
      name: article.author.name || article.author.username,
      username: article.author.username,
      avatar: article.author.avatar
    }
  };
};

export const validateAndPreparePostSources = async (
  rawSources?: PostSourceInput[]
): Promise<StoredPostSource[] | undefined> => {
  if (rawSources === undefined) return undefined;
  if (rawSources.length > POST_MAX_SOURCES) {
    throw new AppError(`You can attach up to ${POST_MAX_SOURCES} sources per learning log.`, 400);
  }

  const seenArticles = new Set<string>();
  const seenExternalKeys = new Set<string>();
  const seenSourceIds = new Set<string>();
  const pendingArticleIds: string[] = [];
  const prepared: StoredPostSource[] = [];

  for (const source of rawSources) {
    let sourceId = makeStableSourceId(source.sourceId);
    while (seenSourceIds.has(sourceId)) {
      sourceId = makeStableSourceId();
    }
    seenSourceIds.add(sourceId);

    if (source.kind === PostSourceKind.UPWRITE_ARTICLE) {
      const articleId = String(source.articleId);
      if (seenArticles.has(articleId)) {
        throw new AppError("Duplicate Upwrite article source is not allowed.", 400);
      }
      seenArticles.add(articleId);
      pendingArticleIds.push(articleId);
      prepared.push({
        sourceId,
        kind: PostSourceKind.UPWRITE_ARTICLE,
        article: articleId
      });
      continue;
    }

    let normalized;
    try {
      normalized = normalizeExternalSourceUrl(source.url);
    } catch (error) {
      if (error instanceof SourceUrlValidationError) {
        throw new AppError(error.message, 400);
      }
      throw new AppError("Invalid external source URL.", 400);
    }

    if (seenExternalKeys.has(normalized.dedupeKey)) {
      throw new AppError("Duplicate external source URL is not allowed.", 400);
    }
    seenExternalKeys.add(normalized.dedupeKey);

    prepared.push({
      sourceId,
      kind: PostSourceKind.EXTERNAL_LINK,
      url: normalized.url,
      normalizedKey: normalized.dedupeKey,
      hostname: normalized.hostname,
      title: sanitizePlainText(source.title, 160) ?? normalized.hostname,
      siteName: sanitizePlainText(source.siteName, 80) ?? normalized.hostname,
      authorName: sanitizePlainText(source.authorName, 80),
      excerpt: sanitizePlainText(source.excerpt, 280)
    });
  }

   if (pendingArticleIds.length > 0) {
    const visibilityFilter = await buildVisibilityFilter();
    const publishedCount = await ArticleModel.countDocuments({
      $and: [
        {
          _id: { $in: pendingArticleIds },
          status: ArticleStatus.PUBLISHED,
          deletedAt: { $exists: false }
        },
        visibilityFilter
      ]
    });

    if (publishedCount !== pendingArticleIds.length) {
      throw new AppError("One or more referenced Upwrite articles are unavailable or unpublished.", 400);
    }
  }

  return prepared;
};

export const enrichPostsWithSources = async <T extends { _id?: unknown; sources?: unknown[] | null }>(
  posts: T[]
): Promise<Array<Omit<T, "sources"> & { _id?: unknown; sources?: SerializedPostSource[] }>> => {
  if (!posts.length) return [];

  const articleIds = new Set<string>();
  for (const post of posts) {
    if (!Array.isArray(post.sources)) continue;
    for (const source of post.sources as Array<{ kind?: string; article?: unknown; articleId?: unknown }>) {
      if (source?.kind === PostSourceKind.UPWRITE_ARTICLE) {
        const refId = source.article ?? source.articleId;
        if (refId) articleIds.add(String(refId));
      }
    }
  }

  const articleMap = new Map<string, PublicArticleRecord>();
    if (articleIds.size > 0) {
    const visibilityFilter = await buildVisibilityFilter();
    const articles = await ArticleModel.find({
      $and: [
        {
          _id: { $in: Array.from(articleIds) },
          status: ArticleStatus.PUBLISHED,
          deletedAt: { $exists: false }
        },
        visibilityFilter
      ]
    })
      .select("title slug readingTimeMinutes author")
      .populate("author", "name username avatar")
      .lean<PublicArticleRecord[]>();

    for (const article of articles) {
      articleMap.set(String(article._id), article);
    }
  }

  return posts.map((post) => {
    const rawSources = Array.isArray(post.sources) ? post.sources : undefined;
    if (!rawSources?.length) {
      const { sources: _unused, ...rest } = post;
      return rest as Omit<T, "sources"> & { _id?: unknown; sources?: SerializedPostSource[] };
    }

    const serialized: SerializedPostSource[] = [];
    for (const raw of rawSources as Array<Record<string, unknown>>) {
      const sourceId = String(raw.sourceId ?? "");
      if (raw.kind === PostSourceKind.UPWRITE_ARTICLE) {
        const articleId = String(raw.article ?? raw.articleId ?? "");
        const article = articleMap.get(articleId);
        if (article && article.author?.username) {
          serialized.push({
            sourceId,
            kind: PostSourceKind.UPWRITE_ARTICLE,
            articleId,
            available: true,
            title: article.title,
            slug: article.slug,
            readingTimeMinutes: article.readingTimeMinutes,
            author: {
              _id: String(article.author._id),
              name: article.author.name || article.author.username,
              username: article.author.username,
              avatar: article.author.avatar
            }
          });
        } else {
          // Never return stale snapshot, title, or author when article is unavailable/unpublished/deleted
          serialized.push({
            sourceId,
            kind: PostSourceKind.UPWRITE_ARTICLE,
            articleId,
            available: false
          });
        }
      } else if (raw.kind === PostSourceKind.EXTERNAL_LINK && typeof raw.url === "string") {
        let safeUrl = raw.url;
        let safeHostname = sanitizePlainText(raw.hostname, 255) ?? "";
        try {
          const normalized = normalizeExternalSourceUrl(raw.url);
          safeUrl = normalized.url;
          safeHostname = normalized.hostname;
        } catch {
          continue;
        }

        serialized.push({
          sourceId,
          kind: PostSourceKind.EXTERNAL_LINK,
          url: safeUrl,
          title: sanitizePlainText(raw.title, 160) ?? safeHostname,
          hostname: safeHostname,
          siteName: sanitizePlainText(raw.siteName, 80),
          authorName: sanitizePlainText(raw.authorName, 80),
          excerpt: sanitizePlainText(raw.excerpt, 280)
        });
      }
    }

    return {
      ...post,
      sources: serialized
    };
  });
};
