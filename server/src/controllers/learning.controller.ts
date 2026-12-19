import { ArticleModel, ArticleStatus } from "../models/Article";
import {
  flashcardCreateInput,
  flashcardUpdateInput,
  highlightInput,
  noteInput,
  noteUpdate,
  progressInput,
  studyPackCreateInput,
  studyPackUpdateInput
} from "../validations/reader.validation";import { isValidObjectId } from "mongoose";
import type { Request } from "express";
import { FlashcardModel } from "../models/Flashcard";
import { CollectionModel } from "../models/Collection";
import { HighlightModel } from "../models/Highlight";
import { KnowledgeAreaModel } from "../models/KnowledgeArea";
import { ReaderNoteModel } from "../models/ReaderNote";
import { ReadingProgressModel } from "../models/ReadingProgress";
import { StudyPackModel } from "../models/StudyPack";
import { AppError } from "../utils/AppError";
import { asyncHandler } from "../utils/asyncHandler";
import { sendSuccess } from "../utils/apiResponse";
import { routeParam } from "../utils/request";

const requireId = (value: string, label = "id") => {
  if (!isValidObjectId(value)) throw new AppError(`Invalid ${label}`, 400);
  return value;
};
const requireOwnedCollection = async (collectionId: string | null | undefined, userId: string) => {
  if (!collectionId) return;
  const exists = await CollectionModel.exists({ _id: collectionId, owner: userId, deletedAt: { $exists: false } });
  if (!exists) throw new AppError("Collection not found", 404);
};

const requireOwnedFlashcards = async (flashcardIds: string[] | undefined, userId: string) => {
  if (!flashcardIds?.length) return;
  const uniqueIds = Array.from(new Set(flashcardIds));
  const ownedCount = await FlashcardModel.countDocuments({ _id: { $in: uniqueIds }, user: userId });
  if (ownedCount !== uniqueIds.length) throw new AppError("One or more flashcards are unavailable", 404);
};
const userArticle = (req: Request) => ({ user: req.user!.id, article: requireId(String(req.query.article ?? req.body.article), "article") });

export const requireReadableArticle = async (articleId: string, userId: string) => {
  const article = await ArticleModel.findOne({ _id: requireId(articleId, "article"), deletedAt: { $exists: false } }).select("author status").lean();
  if (!article || (article.status !== ArticleStatus.PUBLISHED && String(article.author) !== userId)) throw new AppError("Article unavailable", 404);
};
const requireHighlight = async (highlight: string | undefined, article: string, user: string) => {
  if (highlight && !await HighlightModel.exists({ _id: highlight, article, user })) throw new AppError("Highlight unavailable", 404);
};

interface PopulatedArticleRef {
  title?: string;
  slug?: string;
  tags?: string[];
  status?: string;
  deletedAt?: Date | null;
  author?: unknown;
}

const readableArticlePopulate = {
  path: "article",
  select: "title slug tags status visibility author deletedAt readingTimeMinutes",
  populate: { path: "author", select: "name username avatar" }
};

const isReadableArticleDoc = (article: PopulatedArticleRef | null | undefined, userId: string) => {
  if (!article || article.deletedAt) return false;
  const authorId =
    typeof article.author === "object" && article.author && "_id" in article.author
      ? String((article.author as { _id: unknown })._id)
      : String(article.author ?? "");
  return article.status === ArticleStatus.PUBLISHED || authorId === userId;
};

const matchesLibrarySearch = (
  article: PopulatedArticleRef | null | undefined,
  search: string,
  extraFields: Array<string | undefined>
) => {
  if (!search) return true;
  const author =
    typeof article?.author === "object" && article.author
      ? (article.author as { name?: string; username?: string })
      : undefined;
  return [...extraFields, article?.title, author?.name, author?.username, ...(article?.tags ?? [])].some(
    (value) => typeof value === "string" && value.toLowerCase().includes(search)
  );
};

export const highlightsController = {
  create: asyncHandler(async (req, res) => {
    const input = highlightInput.parse(req.body);
    await requireReadableArticle(input.article, req.user!.id);
    return sendSuccess(res, await HighlightModel.create({ ...input, user: req.user!.id }), "Highlight saved", 201);
  }),
  byArticle: asyncHandler(async (req, res) => {
    if (req.query.article) {
      const filter = userArticle(req);
      await requireReadableArticle(filter.article, req.user!.id);
      return sendSuccess(res, await HighlightModel.find(filter).sort({ createdAt: -1 }).lean(), "Highlights");
    }

    const search = typeof req.query.q === "string" ? req.query.q.trim().toLowerCase() : "";
    const docs = await HighlightModel.find({ user: req.user!.id })
      .sort({ createdAt: -1 })
      .limit(200)
      .populate(readableArticlePopulate)
      .lean();

    const items = docs.filter((item) => {
      const article = item.article as unknown as PopulatedArticleRef | null;
      return isReadableArticleDoc(article, req.user!.id) && matchesLibrarySearch(article, search, [item.text]);
    });

    return sendSuccess(res, items, "Highlights");
  }),
  remove: asyncHandler(async (req, res) => {
    const item = await HighlightModel.findOneAndDelete({ _id: requireId(routeParam(req, "id")), user: req.user!.id });
    if (!item) throw new AppError("Highlight not found", 404);
    await ReaderNoteModel.updateMany({ user: req.user!.id, highlight: item._id }, { $unset: { highlight: 1 } });
    return sendSuccess(res, null, "Highlight deleted");
  })
};

export const notesController = {
  create: asyncHandler(async (req, res) => {
    const input = noteInput.parse(req.body);
    await requireReadableArticle(input.article, req.user!.id);
    await requireHighlight(input.highlight, input.article, req.user!.id);
    const note = await ReaderNoteModel.create({ ...input, visibility: "private", user: req.user!.id });
    if (note.highlight) await HighlightModel.findByIdAndUpdate(note.highlight, { $inc: { noteCount: 1 } });
    return sendSuccess(res, note, "Note saved", 201);
  }),
  byArticle: asyncHandler(async (req, res) => {
    if (req.query.article) {
      const filter = userArticle(req);
      await requireReadableArticle(filter.article, req.user!.id);
      return sendSuccess(res, await ReaderNoteModel.find(filter).sort({ createdAt: -1 }).lean(), "Notes");
    }

    const search = typeof req.query.q === "string" ? req.query.q.trim().toLowerCase() : "";
    const docs = await ReaderNoteModel.find({ user: req.user!.id })
      .sort({ updatedAt: -1, createdAt: -1 })
      .limit(200)
      .populate(readableArticlePopulate)
      .populate({ path: "highlight", select: "text color" })
      .lean();

    const items = docs
      .filter((item) => {
        const article = item.article as unknown as PopulatedArticleRef | null;
        const highlightDoc = item.highlight as unknown as { text?: string } | null;
        return (
          isReadableArticleDoc(article, req.user!.id) &&
          matchesLibrarySearch(article, search, [item.body, highlightDoc?.text])
        );
      })
      .map((item) => {
        const highlightDoc = item.highlight as unknown as { _id?: unknown; text?: string; color?: string } | null;
        return {
          ...item,
          highlight: highlightDoc?._id ? String(highlightDoc._id) : undefined,
          highlightQuote: highlightDoc?.text,
          highlightColor: highlightDoc?.color
        };
      });

    return sendSuccess(res, items, "Notes");
  }),
  update: asyncHandler(async (req, res) => {
    const input = noteUpdate.parse(req.body);
    const existing = await ReaderNoteModel.findOne({ _id: requireId(routeParam(req, "id")), user: req.user!.id });
    if (!existing) throw new AppError("Note not found", 404);
    await requireReadableArticle(String(existing.article), req.user!.id);
    const item = await ReaderNoteModel.findOneAndUpdate({ _id: existing._id, user: req.user!.id }, { $set: input }, { new: true, runValidators: true });
    if (!item) throw new AppError("Note not found", 404);
    return sendSuccess(res, item, "Note updated");
  }),
  remove: asyncHandler(async (req, res) => {
    const item = await ReaderNoteModel.findOneAndDelete({ _id: requireId(routeParam(req, "id")), user: req.user!.id });
    if (!item) throw new AppError("Note not found", 404);
    if (item.highlight) {
      await HighlightModel.updateOne(
        { _id: item.highlight, noteCount: { $gt: 0 } },
        { $inc: { noteCount: -1 } }
      );
    }
    return sendSuccess(res, null, "Note deleted");
  })
};

export const flashcardsController = {
  create: asyncHandler(async (req, res) => {
    const input = flashcardCreateInput.parse(req.body);
    if (input.article) await requireReadableArticle(input.article, req.user!.id);
    await requireOwnedCollection(input.collection, req.user!.id);

    let topics = input.topics ?? [];
    if (input.article && !topics.length) {
      const linked = await ArticleModel.findById(input.article).select("tags").lean();
      topics = Array.from(
        new Set((linked?.tags ?? []).map((tag) => String(tag).trim().toLowerCase()).filter(Boolean))
      ).slice(0, 10);
    }

    return sendSuccess(
      res,
      await FlashcardModel.create({ ...input, topics, user: req.user!.id }),
      "Flashcard created",
      201
    );
  }),
  list: asyncHandler(async (req, res) => {
    const filter: Record<string, unknown> = { user: req.user!.id };
    if (req.query.article) filter.article = requireId(String(req.query.article), "article");
    if (req.query.due === "true") filter.dueAt = { $lte: new Date() };

    const rawTopic = typeof req.query.topic === "string" ? req.query.topic.trim().toLowerCase() : "";
    if (rawTopic && rawTopic !== "all") {
      const taggedArticleIds = await ArticleModel.find({
        tags: rawTopic,
        deletedAt: { $exists: false }
      }).distinct("_id");
      filter.$or = [
        { topics: rawTopic },
        ...(taggedArticleIds.length ? [{ article: { $in: taggedArticleIds } }] : [])
      ];
    }

    const cards = await FlashcardModel.find(filter)
      .sort({ dueAt: 1, createdAt: -1 })
      .limit(200)
      .populate({ path: "article", select: "title slug tags author", populate: { path: "author", select: "username" } })
      .lean();

    const items = cards.map((card) => {
      const populatedArticle =
        card.article && typeof card.article === "object" && "title" in card.article
          ? (card.article as unknown as {
              _id?: unknown;
              title?: string;
              slug?: string;
              tags?: string[];
              author?: { username?: string };
            })
          : null;
      const mergedTopics = Array.from(
        new Set(
          [
            ...((card.topics ?? []) as string[]).map((t) => String(t).trim().toLowerCase()),
            ...(populatedArticle?.tags ?? []).map((t) => String(t).trim().toLowerCase())
          ].filter(Boolean)
        )
      );
      return {
        ...card,
        repetitions: card.repetitions ?? 0,
        lapses: card.lapses ?? 0,
        topics: mergedTopics,
        article: populatedArticle?._id ? String(populatedArticle._id) : card.article,
        ...(populatedArticle
          ? {
              articleMeta: {
                title: populatedArticle.title,
                slug: populatedArticle.slug,
                tags: populatedArticle.tags ?? [],
                authorUsername: populatedArticle.author?.username
              }
            }
          : {})
      };
    });

    return sendSuccess(res, items, "Flashcards");
  }),
  update: asyncHandler(async (req, res) => {
    const { collection, dueAt, lastReviewedAt, ...rest } = flashcardUpdateInput.parse(req.body);
    await requireOwnedCollection(collection, req.user!.id);
    const setPayload: Record<string, unknown> = {
      ...rest,
      ...(dueAt ? { dueAt: new Date(dueAt) } : {}),
      ...(lastReviewedAt ? { lastReviewedAt: new Date(lastReviewedAt) } : {}),
      ...(typeof collection === "string" ? { collection } : {})
    };
    const updateQuery: Record<string, unknown> = {};
    if (Object.keys(setPayload).length > 0) updateQuery.$set = setPayload;
    if (collection === null) updateQuery.$unset = { collection: 1 };

    const item = await FlashcardModel.findOneAndUpdate(
      { _id: requireId(routeParam(req, "id")), user: req.user!.id },
      updateQuery,
      { new: true, runValidators: true }
    );
    if (!item) throw new AppError("Flashcard not found", 404);
    return sendSuccess(res, item, "Flashcard updated");
  }),
  remove: asyncHandler(async (req, res) => {
    const item = await FlashcardModel.findOneAndDelete({ _id: requireId(routeParam(req, "id")), user: req.user!.id });
    if (!item) throw new AppError("Flashcard not found", 404);
    await StudyPackModel.updateMany(
      { user: req.user!.id, flashcards: item._id },
      { $pull: { flashcards: item._id } }
    );
    return sendSuccess(res, null, "Flashcard deleted");
  })
};

export const studyPacksController = {
  create: asyncHandler(async (req, res) => {
    const input = studyPackCreateInput.parse(req.body);
    await requireReadableArticle(input.article, req.user!.id);
    await requireOwnedFlashcards(input.flashcards, req.user!.id);
    const { article, ...rest } = input;
    const item = await StudyPackModel.findOneAndUpdate(
      { user: req.user!.id, article },
      { $set: rest, $setOnInsert: { user: req.user!.id, article } },
      { upsert: true, new: true, runValidators: true }
    );
    return sendSuccess(res, item, "Study pack saved", 201);
  }),
  list: asyncHandler(async (req, res) => {
    const filter: Record<string, unknown> = { user: req.user!.id };
    if (req.query.article) filter.article = requireId(String(req.query.article), "article");
    return sendSuccess(res, await StudyPackModel.find(filter).sort({ updatedAt: -1 }).populate("flashcards").lean(), "Study packs");
  }),
  update: asyncHandler(async (req, res) => {
    const input = studyPackUpdateInput.parse(req.body);
    await requireOwnedFlashcards(input.flashcards, req.user!.id);
    const item = await StudyPackModel.findOneAndUpdate(
      { _id: requireId(routeParam(req, "id")), user: req.user!.id },
      { $set: input },
      { new: true, runValidators: true }
    );
    if (!item) throw new AppError("Study pack not found", 404);
    return sendSuccess(res, item, "Study pack updated");
  })
};

export const readingProgressController = {
  upsert: asyncHandler(async (req, res) => {
    const input = progressInput.parse(req.body);
    await requireReadableArticle(input.article, req.user!.id);
    const progressPercent = input.progressPercent;
    const updatePayload: Record<string, unknown> = { ...input };
    if (progressPercent >= 100 && !updatePayload.completedAt) {
      updatePayload.completedAt = new Date();
    }
    const identity = { user: req.user!.id, article: input.article };
    const filter = input.clientUpdatedAt ? { ...identity, $or: [{ clientUpdatedAt: { $lte: input.clientUpdatedAt } }, { clientUpdatedAt: { $exists: false } }] } : identity;
    let item;
    try {
      item = await ReadingProgressModel.findOneAndUpdate(filter, {
        $set: updatePayload,
        ...(progressPercent < 100 && !input.completedAt ? { $unset: { completedAt: 1 } } : {})
      }, { upsert: true, new: true, runValidators: true });
    } catch (error) {
      // A unique-key collision means a newer write won the race. Never replace it.
      if ((error as { code?: number }).code !== 11000) throw error;
      item = await ReadingProgressModel.findOne(identity);
    }
    return sendSuccess(res, item, "Reading progress synced");
  }),
  list: asyncHandler(async (req, res) => {
    const records = await ReadingProgressModel.find({ user: req.user!.id })
      .sort({ updatedAt: -1 })
      .populate({
        path: "article",
        match: { deletedAt: { $exists: false }, status: "published" },
        select: "-content",
        populate: { path: "author", select: "name username avatar" }
      })
      .limit(100)
      .lean();
    const validRecords = records.filter((record) => {
      const article = record.article as { _id?: unknown; slug?: string; status?: string; deletedAt?: unknown } | null;
      return Boolean(article && article._id && article.slug && !article.deletedAt && (!article.status || article.status === "published"));
    });
    return sendSuccess(res, validRecords, "Reading progress");
  })
};

export const knowledgeAreasController = {
  list: asyncHandler(async (_req, res) => sendSuccess(res, await KnowledgeAreaModel.find().sort({ articleCount: -1, name: 1 }).lean(), "Knowledge areas")),
  bySlug: asyncHandler(async (req, res) => {
    const item = await KnowledgeAreaModel.findOne({ slug: routeParam(req, "slug") }).lean();
    if (!item) throw new AppError("Knowledge area not found", 404);
    return sendSuccess(res, item, "Knowledge area");
  }),
  create: asyncHandler(async (req, res) => sendSuccess(res, await KnowledgeAreaModel.create(req.body), "Knowledge area created", 201))
};
