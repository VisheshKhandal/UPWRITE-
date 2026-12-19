import { Types } from "mongoose";
import { ArticleModel, ArticleStatus } from "../models/Article";
import { HighlightModel } from "../models/Highlight";
import { ReaderNoteModel } from "../models/ReaderNote";
import {
  SYNTHESIS_MAX_SOURCE_ITEMS,
  SynthesisSourceItemType
} from "../models/Synthesis";
import { AppError } from "../utils/AppError";
import { paginationMeta } from "../utils/pagination";
import type {
  SourceSelectionInputItem,
  SynthesisSourcesQueryInput
} from "../validations/synthesis.validation";
import { buildVisibilityFilter } from "./contentAccess.service";

export interface PreparedSourceItem {
  itemType: SynthesisSourceItemType;
  itemId: Types.ObjectId;
  sourceType: "article";
  sourceId: Types.ObjectId;
  selectedAt: Date;
}

export interface HydratedSourceArticle {
  _id: string;
  title: string;
  slug: string;
  tags: string[];
  readingTimeMinutes?: number;
  author?: {
    _id: string;
    name: string;
    username: string;
    avatar?: { url?: string; publicId?: string; secureUrl?: string };
  };
}

export interface HydratedSourceItem {
  itemType: SynthesisSourceItemType;
  itemId: string;
  sourceType: "article";
  sourceId: string;
  selectedAt: string;
  available: boolean;
  text?: string;
  body?: string;
  color?: string;
  visibility?: "private" | "public";
  highlightId?: string;
  passagePosition?: {
    startOffset?: number;
    endOffset?: number;
    prefix?: string;
    suffix?: string;
    revision?: string;
  };
  createdAt?: string;
  article?: HydratedSourceArticle;
}

interface RawArticleRef {
  _id: unknown;
  title?: string;
  slug?: string;
  tags?: string[];
  readingTimeMinutes?: number;
  status?: string;
  author?: unknown;
  deletedAt?: Date | null;
}

const escapeRegex = (value: string) => value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

const extractAuthorId = (author: unknown): string => {
  if (!author) return "";
  if (typeof author === "object" && "_id" in author) {
    return String((author as { _id: unknown })._id);
  }
  return String(author);
};

const isReadableArticle = (article: RawArticleRef | null | undefined, userId: string): boolean => {
  if (!article || article.deletedAt) return false;
  return article.status === ArticleStatus.PUBLISHED || extractAuthorId(article.author) === userId;
};

const toHydratedArticle = (article: RawArticleRef): HydratedSourceArticle => {
  const authorObj =
    article.author && typeof article.author === "object" && "username" in article.author
      ? (article.author as {
          _id?: unknown;
          name?: string;
          username?: string;
          avatar?: { url?: string; publicId?: string; secureUrl?: string };
        })
      : undefined;

  return {
    _id: String(article._id),
    title: article.title ?? "Untitled article",
    slug: article.slug ?? "",
    tags: Array.isArray(article.tags) ? article.tags : [],
    readingTimeMinutes: article.readingTimeMinutes,
    ...(authorObj?._id
      ? {
          author: {
            _id: String(authorObj._id),
            name: authorObj.name ?? authorObj.username ?? "Upwrite writer",
            username: authorObj.username ?? "",
            avatar: authorObj.avatar
          }
        }
      : {})
  };
};

const parseEndOfDate = (raw: string): Date => {
  const parsed = new Date(raw);
  // Treat date-only strings (YYYY-MM-DD) as inclusive through end of UTC day
  if (/^\d{4}-\d{2}-\d{2}$/.test(raw.trim())) {
    parsed.setUTCHours(23, 59, 59, 999);
  }
  return parsed;
};

export const synthesisSourceService = {
  /**
   * Validates ownership and source readability for every selected highlight and note.
   * Uses bulk `$in` queries and derives `sourceId` from the authoritative DB record.
   */
  async validateAndPrepareSourceItems(
    userId: string,
    rawItems: readonly SourceSelectionInputItem[]
  ): Promise<PreparedSourceItem[]> {
    if (!rawItems.length) return [];

    const deduped = new Map<string, SourceSelectionInputItem>();
    for (const item of rawItems) {
      const key = `${item.itemType}:${item.itemId}`;
      if (!deduped.has(key)) deduped.set(key, item);
    }

    const uniqueItems = [...deduped.values()];
    if (uniqueItems.length > SYNTHESIS_MAX_SOURCE_ITEMS) {
      throw new AppError(
        `A synthesis can include at most ${SYNTHESIS_MAX_SOURCE_ITEMS} selected highlights and notes.`,
        400
      );
    }

    const highlightIds = uniqueItems
      .filter((item) => item.itemType === SynthesisSourceItemType.HIGHLIGHT)
      .map((item) => item.itemId);
    const noteIds = uniqueItems
      .filter((item) => item.itemType === SynthesisSourceItemType.NOTE)
      .map((item) => item.itemId);

    const [highlights, notes] = await Promise.all([
      highlightIds.length
        ? HighlightModel.find({ _id: { $in: highlightIds }, user: userId })
            .select("_id article")
            .lean()
        : Promise.resolve([]),
      noteIds.length
        ? ReaderNoteModel.find({ _id: { $in: noteIds }, user: userId })
            .select("_id article")
            .lean()
        : Promise.resolve([])
    ]);

    const highlightMap = new Map(highlights.map((h) => [String(h._id), String(h.article)]));
    const noteMap = new Map(notes.map((n) => [String(n._id), String(n.article)]));

    if (highlightMap.size !== highlightIds.length || noteMap.size !== noteIds.length) {
      throw new AppError("One or more selected highlights or notes are unavailable.", 404);
    }

    const authoritativeArticleIds = Array.from(
      new Set([...highlightMap.values(), ...noteMap.values()])
    );

    const visibilityFilter = await buildVisibilityFilter(userId);
    const accessibleArticles = await ArticleModel.find({
      $and: [
        { _id: { $in: authoritativeArticleIds }, deletedAt: { $exists: false } },
        visibilityFilter
      ]
    })
      .select("_id status author deletedAt")
      .lean();

    const readableArticleIds = new Set(
      accessibleArticles
        .filter((article) => isReadableArticle(article as RawArticleRef, userId))
        .map((article) => String(article._id))
    );

    if (readableArticleIds.size !== authoritativeArticleIds.length) {
      throw new AppError("One or more source articles are no longer available.", 404);
    }

    const now = new Date();
    return uniqueItems.map((item) => {
      const articleId =
        item.itemType === SynthesisSourceItemType.HIGHLIGHT
          ? highlightMap.get(item.itemId)!
          : noteMap.get(item.itemId)!;

      return {
        itemType: item.itemType,
        itemId: new Types.ObjectId(item.itemId),
        sourceType: "article" as const,
        sourceId: new Types.ObjectId(articleId),
        selectedAt: now
      };
    });
  },

  /**
   * Lists paginated highlights and personal notes owned by the authenticated user
   * across accessible Upwrite articles, supporting search, topic, sourceId, date range, and type filters.
   */
  async listAvailableSources(userId: string, query: SynthesisSourcesQueryInput) {
    const page = Math.max(query.page ?? 1, 1);
    const limit = Math.min(Math.max(query.limit ?? 24, 1), 50);
    const skip = (page - 1) * limit;

    const visibilityFilter = await buildVisibilityFilter(userId);
    const search = query.search?.trim() ?? "";
    const topic = query.topic?.trim().toLowerCase() ?? "";
    const itemType = query.itemType ?? "all";

    const [ownedHighlightsMeta, ownedNotesMeta] = await Promise.all([
      HighlightModel.find({ user: userId }).select("article").lean(),
      ReaderNoteModel.find({ user: userId }).select("article").lean()
    ]);

    const candidateArticleIds = Array.from(
      new Set([
        ...ownedHighlightsMeta.map((h) => String(h.article)),
        ...ownedNotesMeta.map((n) => String(n.article))
      ])
    );

    if (!candidateArticleIds.length) {
      return {
        items: [] as HydratedSourceItem[],
        availableArticles: [] as HydratedSourceArticle[],
        availableTopics: [] as string[],
        meta: paginationMeta(page, limit, 0)
      };
    }

    const accessibleArticlesRaw = await ArticleModel.find({
      $and: [
        { _id: { $in: candidateArticleIds }, deletedAt: { $exists: false } },
        visibilityFilter
      ]
    })
      .select("title slug tags readingTimeMinutes status author deletedAt")
      .populate("author", "name username avatar")
      .lean();

    const readableArticles = (accessibleArticlesRaw as RawArticleRef[]).filter((article) =>
      isReadableArticle(article, userId)
    );
    const articleById = new Map(readableArticles.map((article) => [String(article._id), article]));

    const availableArticles = readableArticles
      .map(toHydratedArticle)
      .sort((a, b) => a.title.localeCompare(b.title));

    const availableTopics = Array.from(
      new Set(
        availableArticles
          .flatMap((article) => article.tags)
          .map((t) => t.trim().toLowerCase())
          .filter(Boolean)
      )
    ).sort((a, b) => a.localeCompare(b));

    let allowedArticleIds = readableArticles.map((article) => String(article._id));

    if (query.sourceId) {
      if (!articleById.has(query.sourceId)) {
        return {
          items: [] as HydratedSourceItem[],
          availableArticles,
          availableTopics,
          meta: paginationMeta(page, limit, 0)
        };
      }
      allowedArticleIds = [query.sourceId];
    }

    if (topic) {
      allowedArticleIds = allowedArticleIds.filter((id) =>
        (articleById.get(id)?.tags ?? []).some((tag) => tag.toLowerCase() === topic)
      );
    }

    if (!allowedArticleIds.length) {
      return {
        items: [] as HydratedSourceItem[],
        availableArticles,
        availableTopics,
        meta: paginationMeta(page, limit, 0)
      };
    }

    const dateFilter: Record<string, Date> = {};
    if (query.from) dateFilter.$gte = new Date(query.from);
    if (query.to) dateFilter.$lte = parseEndOfDate(query.to);

    const searchPattern = search ? new RegExp(escapeRegex(search), "i") : null;
    const articleIdsMatchingSearch = searchPattern
      ? new Set(
          allowedArticleIds.filter((id) => {
            const art = articleById.get(id);
            if (!art) return false;
            const authorObj =
              art.author && typeof art.author === "object"
                ? (art.author as { name?: string; username?: string })
                : undefined;
            return [art.title, authorObj?.name, authorObj?.username, ...(art.tags ?? [])].some(
              (field) => typeof field === "string" && searchPattern.test(field)
            );
          })
        )
      : null;

    const baseHighlightFilter: Record<string, unknown> = {
      user: userId,
      article: { $in: allowedArticleIds },
      ...(Object.keys(dateFilter).length ? { createdAt: dateFilter } : {})
    };
    const baseNoteFilter: Record<string, unknown> = {
      user: userId,
      article: { $in: allowedArticleIds },
      ...(Object.keys(dateFilter).length ? { createdAt: dateFilter } : {})
    };

    if (searchPattern) {
      const matchedArticleArr = Array.from(articleIdsMatchingSearch ?? []);
      baseHighlightFilter.$or = [
        { text: searchPattern },
        ...(matchedArticleArr.length ? [{ article: { $in: matchedArticleArr } }] : [])
      ];
      baseNoteFilter.$or = [
        { body: searchPattern },
        ...(matchedArticleArr.length ? [{ article: { $in: matchedArticleArr } }] : [])
      ];
    }

    const [highlights, notes] = await Promise.all([
      itemType !== "note"
        ? HighlightModel.find(baseHighlightFilter)
            .sort({ createdAt: -1, _id: -1 })
            .select("_id article text color prefix suffix revision startOffset endOffset createdAt")
            .lean()
        : Promise.resolve([]),
      itemType !== "highlight"
        ? ReaderNoteModel.find(baseNoteFilter)
            .sort({ createdAt: -1, _id: -1 })
            .select("_id article highlight body visibility createdAt")
            .lean()
        : Promise.resolve([])
    ]);

    const combined: Array<{ sortTs: number; item: HydratedSourceItem }> = [];

    for (const h of highlights) {
      const article = articleById.get(String(h.article));
      if (!article) continue;
      const createdIso = h.createdAt ? new Date(h.createdAt).toISOString() : new Date().toISOString();
      combined.push({
        sortTs: h.createdAt ? new Date(h.createdAt).getTime() : 0,
        item: {
          itemType: SynthesisSourceItemType.HIGHLIGHT,
          itemId: String(h._id),
          sourceType: "article",
          sourceId: String(h.article),
          selectedAt: createdIso,
          available: true,
          text: h.text,
          color: h.color,
          passagePosition: {
            startOffset: h.startOffset ?? undefined,
            endOffset: h.endOffset ?? undefined,
            prefix: h.prefix ?? undefined,
            suffix: h.suffix ?? undefined,
            revision: h.revision ?? undefined
          },
          createdAt: createdIso,
          article: toHydratedArticle(article)
        }
      });
    }

    for (const n of notes) {
      const article = articleById.get(String(n.article));
      if (!article) continue;
      const createdIso = n.createdAt ? new Date(n.createdAt).toISOString() : new Date().toISOString();
      combined.push({
        sortTs: n.createdAt ? new Date(n.createdAt).getTime() : 0,
        item: {
          itemType: SynthesisSourceItemType.NOTE,
          itemId: String(n._id),
          sourceType: "article",
          sourceId: String(n.article),
          selectedAt: createdIso,
          available: true,
          body: n.body,
          visibility: n.visibility,
          highlightId: n.highlight ? String(n.highlight) : undefined,
          createdAt: createdIso,
          article: toHydratedArticle(article)
        }
      });
    }

    combined.sort((a, b) => b.sortTs - a.sortTs || b.item.itemId.localeCompare(a.item.itemId));

    const total = combined.length;
    const pageItems = combined.slice(skip, skip + limit).map((entry) => entry.item);

    return {
      items: pageItems,
      availableArticles,
      availableTopics,
      meta: paginationMeta(page, limit, total)
    };
  },

  /**
   * Hydrates a synthesis document's selected `sourceItems` in three bulk queries.
   * Gracefully marks deleted highlights, deleted notes, or deleted/unshared articles as `available: false`.
   */
  async hydrateSourceMaterial(
    userId: string,
    sourceItems: ReadonlyArray<{
      itemType: string;
      itemId: unknown;
      sourceType?: string;
      sourceId: unknown;
      selectedAt?: Date | string;
    }>
  ): Promise<{ hydratedSources: HydratedSourceItem[]; missingSourceCount: number }> {
    if (!sourceItems.length) {
      return { hydratedSources: [], missingSourceCount: 0 };
    }

    const highlightIds = Array.from(
      new Set(
        sourceItems
          .filter((item) => item.itemType === SynthesisSourceItemType.HIGHLIGHT)
          .map((item) => String(item.itemId))
      )
    );
    const noteIds = Array.from(
      new Set(
        sourceItems
          .filter((item) => item.itemType === SynthesisSourceItemType.NOTE)
          .map((item) => String(item.itemId))
      )
    );
    const articleIds = Array.from(
      new Set(sourceItems.map((item) => String(item.sourceId)))
    );

    const visibilityFilter = await buildVisibilityFilter(userId);
    const [highlights, notes, articles] = await Promise.all([
      highlightIds.length
        ? HighlightModel.find({ _id: { $in: highlightIds }, user: userId })
            .select("_id article text color prefix suffix revision startOffset endOffset createdAt")
            .lean()
        : Promise.resolve([]),
      noteIds.length
        ? ReaderNoteModel.find({ _id: { $in: noteIds }, user: userId })
            .select("_id article highlight body visibility createdAt")
            .lean()
        : Promise.resolve([]),
      articleIds.length
        ? ArticleModel.find({
            $and: [{ _id: { $in: articleIds }, deletedAt: { $exists: false } }, visibilityFilter]
          })
            .select("title slug tags readingTimeMinutes status author deletedAt")
            .populate("author", "name username avatar")
            .lean()
        : Promise.resolve([])
    ]);

    const highlightById = new Map(highlights.map((h) => [String(h._id), h]));
    const noteById = new Map(notes.map((n) => [String(n._id), n]));
    const articleById = new Map(
      (articles as RawArticleRef[])
        .filter((a) => isReadableArticle(a, userId))
        .map((a) => [String(a._id), toHydratedArticle(a)])
    );

    let missingSourceCount = 0;

    const hydratedSources: HydratedSourceItem[] = sourceItems.map((entry) => {
      const itemId = String(entry.itemId);
      const sourceId = String(entry.sourceId);
      const selectedAt = entry.selectedAt
        ? new Date(entry.selectedAt).toISOString()
        : new Date().toISOString();

      if (entry.itemType === SynthesisSourceItemType.HIGHLIGHT) {
        const highlight = highlightById.get(itemId);
        const article = highlight ? articleById.get(String(highlight.article)) : articleById.get(sourceId);
        const available = Boolean(highlight && article);
        if (!available) missingSourceCount += 1;

        return {
          itemType: SynthesisSourceItemType.HIGHLIGHT,
          itemId,
          sourceType: "article",
          sourceId: highlight ? String(highlight.article) : sourceId,
          selectedAt,
          available,
          ...(highlight
            ? {
                text: highlight.text,
                color: highlight.color,
                passagePosition: {
                  startOffset: highlight.startOffset ?? undefined,
                  endOffset: highlight.endOffset ?? undefined,
                  prefix: highlight.prefix ?? undefined,
                  suffix: highlight.suffix ?? undefined,
                  revision: highlight.revision ?? undefined
                },
                createdAt: highlight.createdAt ? new Date(highlight.createdAt).toISOString() : undefined
              }
            : {}),
          ...(article ? { article } : {})
        };
      }

      const note = noteById.get(itemId);
      const article = note ? articleById.get(String(note.article)) : articleById.get(sourceId);
      const available = Boolean(note && article);
      if (!available) missingSourceCount += 1;

      return {
        itemType: SynthesisSourceItemType.NOTE,
        itemId,
        sourceType: "article",
        sourceId: note ? String(note.article) : sourceId,
        selectedAt,
        available,
        ...(note
          ? {
              body: note.body,
              visibility: note.visibility,
              highlightId: note.highlight ? String(note.highlight) : undefined,
              createdAt: note.createdAt ? new Date(note.createdAt).toISOString() : undefined
            }
          : {}),
        ...(article ? { article } : {})
      };
    });

    return { hydratedSources, missingSourceCount };
  }
};
