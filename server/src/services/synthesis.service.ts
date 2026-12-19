import crypto from "crypto";
import { Types } from "mongoose";
import { ArticleModel, ArticleStatus } from "../models/Article";
import { HighlightModel } from "../models/Highlight";
import { ReaderNoteModel } from "../models/ReaderNote";
import { UserModel } from "../models/User";
import { ContentVisibility } from "../types/content";
import {
  SYNTHESIS_MAX_SOURCE_ITEMS,
  SynthesisContentOrigin,
  SynthesisModel,
  SynthesisSourceItemType,
  SynthesisStatus,
  SynthesisVisibility
} from "../models/Synthesis";
import { SynthesisCollectionModel } from "../models/SynthesisCollection";
import { AppError } from "../utils/AppError";
import { paginationMeta } from "../utils/pagination";
import type {
  PublishSynthesisInput,
  SourceSelectionInputItem,
  UpdateSynthesisInput
} from "../validations/synthesis.validation";
import { buildVisibilityFilter } from "./contentAccess.service";
import { synthesisCitationService } from "./synthesisCitation.service";
import { synthesisSourceService, type PreparedSourceItem } from "./synthesisSource.service";
import { normalizeTags, upsertTags } from "./tag.service";

interface SynthesisSummaryRow {
  _id: unknown;
  title: string;
  description?: string;
  status: string;
  visibility: string;
  sourceItems?: Array<{ sourceId?: unknown; itemId?: unknown }>;
  concepts?: unknown[];
  sections?: Array<{ id?: string; heading?: string; contentOrigin?: string }>;
  tags?: string[];
  reflection?: string;
  revision?: number;
  createdAt?: Date;
  updatedAt?: Date;
  publishedAt?: Date;
}

const toDashboardItem = (doc: SynthesisSummaryRow) => {
  const uniqueSourceIds = new Set(
    (doc.sourceItems ?? []).map((item) => String(item.sourceId))
  );
  return {
    _id: String(doc._id),
    title: doc.title,
    description: doc.description ?? "",
    status: doc.status,
    visibility: doc.visibility,
    sourceCount: uniqueSourceIds.size,
    sourcesCount: uniqueSourceIds.size,
    sourceItemsCount: doc.sourceItems?.length ?? 0,
    conceptsCount: doc.concepts?.length ?? 0,
    sectionsCount: doc.sections?.length ?? 0,
    tags: Array.isArray(doc.tags) ? doc.tags : [],
    hasReflection: Boolean(doc.reflection?.trim()),
    revision: doc.revision ?? 1,
    createdAt: doc.createdAt,
    updatedAt: doc.updatedAt,
    publishedAt: doc.publishedAt
  };
};

export const synthesisService = {
  async getDashboard(
    userId: string,
    query: { status?: SynthesisStatus; page?: number; limit?: number }
  ) {
    const page = Math.max(query.page ?? 1, 1);
    const limit = Math.min(Math.max(query.limit ?? 20, 1), 50);
    const skip = (page - 1) * limit;

    const baseFilter: Record<string, unknown> = {
      user: userId,
      deletedAt: { $exists: false }
    };
    const listFilter: Record<string, unknown> = {
      ...baseFilter,
      ...(query.status ? { status: query.status } : {})
    };

    const [
      rawItems,
      total,
      continueWorkingRaw,
      collections,
      totalDocuments,
      draftCount,
      publishedCount,
      archivedCount,
      availableHighlightsCount,
      availableNotesCount,
      allSourceRefs,
      recentHighlightDocs,
      recentNoteDocs
    ] = await Promise.all([
      SynthesisModel.find(listFilter)
        .sort({ updatedAt: -1, _id: -1 })
        .skip(skip)
        .limit(limit)
        .select("-sections.content -citations -reflectionAnswers")
        .lean(),
      SynthesisModel.countDocuments(listFilter),
      SynthesisModel.find({ ...baseFilter, status: SynthesisStatus.DRAFT })
        .sort({ updatedAt: -1, _id: -1 })
        .limit(4)
        .select("-sections.content -citations -reflectionAnswers")
        .lean(),
      SynthesisCollectionModel.find({ user: userId, deletedAt: { $exists: false } })
        .sort({ updatedAt: -1, _id: -1 })
        .limit(20)
        .lean(),
      SynthesisModel.countDocuments(baseFilter),
      SynthesisModel.countDocuments({ ...baseFilter, status: SynthesisStatus.DRAFT }),
      SynthesisModel.countDocuments({ ...baseFilter, status: SynthesisStatus.PUBLISHED }),
      SynthesisModel.countDocuments({ ...baseFilter, status: SynthesisStatus.ARCHIVED }),
      HighlightModel.countDocuments({ user: userId }),
      ReaderNoteModel.countDocuments({ user: userId }),
      SynthesisModel.find(baseFilter).select("sourceItems.sourceId").lean(),
      HighlightModel.find({ user: userId })
        .sort({ createdAt: -1 })
        .limit(12)
        .select("article createdAt")
        .lean(),
      ReaderNoteModel.find({ user: userId })
        .sort({ createdAt: -1 })
        .limit(12)
        .select("article createdAt")
        .lean()
    ]);

    const uniqueUsedSources = new Set<string>();
    for (const doc of allSourceRefs) {
      for (const item of doc.sourceItems ?? []) {
        if (item.sourceId) uniqueUsedSources.add(String(item.sourceId));
      }
    }

    const recentArticleActivity = new Map<string, number>();
    for (const h of recentHighlightDocs) {
      const id = String(h.article);
      const ts = h.createdAt ? new Date(h.createdAt).getTime() : 0;
      recentArticleActivity.set(id, Math.max(recentArticleActivity.get(id) ?? 0, ts));
    }
    for (const n of recentNoteDocs) {
      const id = String(n.article);
      const ts = n.createdAt ? new Date(n.createdAt).getTime() : 0;
      recentArticleActivity.set(id, Math.max(recentArticleActivity.get(id) ?? 0, ts));
    }

    const recentArticleIds = Array.from(recentArticleActivity.entries())
      .sort((a, b) => b[1] - a[1])
      .slice(0, 6)
      .map(([id]) => id);

    let recentSources: Array<{
      _id: string;
      title: string;
      slug: string;
      tags: string[];
      readingTimeMinutes?: number;
      author?: { name?: string; username?: string };
    }> = [];

    if (recentArticleIds.length) {
      const visibilityFilter = await buildVisibilityFilter(userId);
      const recentArticles = await ArticleModel.find({
        $and: [{ _id: { $in: recentArticleIds }, deletedAt: { $exists: false } }, visibilityFilter]
      })
        .select("title slug tags readingTimeMinutes status author")
        .populate("author", "name username")
        .lean();

      const byId = new Map(
        recentArticles
          .filter((a) => {
            const authorId =
              a.author && typeof a.author === "object" && "_id" in a.author
                ? String((a.author as { _id: unknown })._id)
                : String(a.author ?? "");
            return a.status === ArticleStatus.PUBLISHED || authorId === userId;
          })
          .map((a) => [String(a._id), a])
      );

      recentSources = recentArticleIds
        .map((id) => byId.get(id))
        .filter((a): a is NonNullable<typeof a> => Boolean(a))
        .map((a) => {
          const authorObj =
            a.author && typeof a.author === "object" && "username" in a.author
              ? (a.author as { name?: string; username?: string })
              : undefined;
          return {
            _id: String(a._id),
            title: a.title,
            slug: a.slug,
            tags: Array.isArray(a.tags) ? a.tags : [],
            readingTimeMinutes: a.readingTimeMinutes,
            author: authorObj
          };
        });
    }

    return {
      items: (rawItems as SynthesisSummaryRow[]).map(toDashboardItem),
      continueWorking: (continueWorkingRaw as SynthesisSummaryRow[]).map(toDashboardItem),
      collections: collections.map((collection) => ({
        _id: String(collection._id),
        name: collection.name,
        description: collection.description ?? "",
        itemsCount: collection.items?.length ?? 0,
        uniqueSourcesCount: new Set((collection.items ?? []).map((i) => String(i.sourceId))).size,
        updatedAt: collection.updatedAt,
        createdAt: collection.createdAt
      })),
      recentSources,
      summary: {
        totalDocuments,
        draftCount,
        publishedCount,
        archivedCount,
        totalSourcesUsed: uniqueUsedSources.size,
        availableHighlightsCount,
        availableNotesCount
      },
      meta: paginationMeta(page, limit, total)
    };
  },

  async create(
    userId: string,
    input: {
      title?: string;
      description?: string;
      collectionId?: string;
      sourceItems?: SourceSelectionInputItem[];
      sections?: Array<{
        id: string;
        heading: string;
        content: string;
        contentOrigin: SynthesisContentOrigin;
        citationIds: string[];
        position: number;
      }>;
    }
  ) {
    let rawItems: SourceSelectionInputItem[] = [...(input.sourceItems ?? [])];
    let linkedCollectionId: Types.ObjectId | undefined;
    let fallbackTitle = input.title;

    if (input.collectionId) {
      const collection = await SynthesisCollectionModel.findOne({
        _id: input.collectionId,
        user: userId,
        deletedAt: { $exists: false }
      }).lean();

      if (!collection) {
        throw new AppError("Source collection not found.", 404);
      }

      linkedCollectionId = new Types.ObjectId(String(collection._id));
      if (!fallbackTitle && collection.name) {
        fallbackTitle = collection.name;
      }

      const collectionItems: SourceSelectionInputItem[] = (collection.items ?? []).map((item) => ({
        itemType: item.itemType as SynthesisSourceItemType,
        itemId: String(item.itemId),
        sourceId: String(item.sourceId)
      }));

      rawItems = [...collectionItems, ...rawItems];
    }

    const preparedItems = await synthesisSourceService.validateAndPrepareSourceItems(
      userId,
      rawItems
    );

    const sections = input.sections?.length
      ? input.sections.map((section, index) => ({ ...section, position: index }))
      : [
          {
            id: crypto.randomUUID(),
            heading: "Overview",
            content: "",
            contentOrigin: SynthesisContentOrigin.USER,
            citationIds: [],
            position: 0
          }
        ];

    const created = await SynthesisModel.create({
      user: userId,
      title: fallbackTitle?.trim() || "Untitled synthesis",
      description: input.description?.trim() ?? "",
      status: SynthesisStatus.DRAFT,
      visibility: SynthesisVisibility.PRIVATE,
      ...(linkedCollectionId ? { collectionId: linkedCollectionId } : {}),
      sourceItems: preparedItems,
      concepts: [],
      sections,
      citations: [],
      reflection: "",
      reflectionAnswers: [],
      revision: 1
    });

    const doc = created.toObject();
    const hydrated = await synthesisSourceService.hydrateSourceMaterial(userId, doc.sourceItems);
    return {
      synthesis: doc,
      ...hydrated
    };
  },

  async getById(id: string, userId: string) {
    const doc = await SynthesisModel.findOne({
      _id: id,
      user: userId,
      deletedAt: { $exists: false }
    }).lean();

    if (!doc) {
      throw new AppError("Synthesis document not found.", 404);
    }

    const hydrated = await synthesisSourceService.hydrateSourceMaterial(userId, doc.sourceItems ?? []);
    return {
      synthesis: doc,
      ...hydrated
    };
  },

  async updateSources(
    id: string,
    userId: string,
    input: {
      mode: "replace" | "add" | "remove";
      items: SourceSelectionInputItem[];
      expectedRevision?: number;
    }
  ) {
    const existing = await SynthesisModel.findOne({
      _id: id,
      user: userId,
      deletedAt: { $exists: false }
    }).lean();

    if (!existing) {
      throw new AppError("Synthesis document not found.", 404);
    }
    if (existing.status === SynthesisStatus.ARCHIVED) {
      throw new AppError("Restore this archived synthesis before editing sources.", 400);
    }
    if (
      input.expectedRevision !== undefined &&
      (existing.revision ?? 1) !== input.expectedRevision
    ) {
      throw new AppError("This synthesis was updated elsewhere. Reload the latest version.", 409, {
        code: "SYNTHESIS_REVISION_CONFLICT",
        currentRevision: existing.revision ?? 1
      });
    }

    let nextPrepared: PreparedSourceItem[];

    if (input.mode === "replace") {
      nextPrepared = await synthesisSourceService.validateAndPrepareSourceItems(userId, input.items);
    } else if (input.mode === "add") {
      const mergedRaw: SourceSelectionInputItem[] = [
        ...(existing.sourceItems ?? []).map((item) => ({
          itemType: item.itemType as SynthesisSourceItemType,
          itemId: String(item.itemId),
          sourceId: String(item.sourceId)
        })),
        ...input.items
      ];
      const validated = await synthesisSourceService.validateAndPrepareSourceItems(userId, mergedRaw);
      const existingSelectedAt = new Map(
        (existing.sourceItems ?? []).map((item) => [
          `${item.itemType}:${String(item.itemId)}`,
          item.selectedAt
        ])
      );
      nextPrepared = validated.map((item) => ({
        ...item,
        selectedAt:
          existingSelectedAt.get(`${item.itemType}:${String(item.itemId)}`) ?? item.selectedAt
      }));
    } else {
      const removeKeys = new Set(input.items.map((item) => `${item.itemType}:${item.itemId}`));
      nextPrepared = (existing.sourceItems ?? [])
        .filter((item) => !removeKeys.has(`${item.itemType}:${String(item.itemId)}`))
        .map((item) => ({
          itemType: item.itemType as SynthesisSourceItemType,
          itemId: new Types.ObjectId(String(item.itemId)),
          sourceType: "article" as const,
          sourceId: new Types.ObjectId(String(item.sourceId)),
          selectedAt: item.selectedAt ? new Date(item.selectedAt) : new Date()
        }));
    }

    if (nextPrepared.length > SYNTHESIS_MAX_SOURCE_ITEMS) {
      throw new AppError(
        `A synthesis can include at most ${SYNTHESIS_MAX_SOURCE_ITEMS} selected highlights and notes.`,
        400
      );
    }

    const activeItemIds = new Set(nextPrepared.map((item) => String(item.itemId)));
    const activeSourceIds = new Set(nextPrepared.map((item) => String(item.sourceId)));
    const prunedConcepts = (existing.concepts ?? []).map((concept) => ({
      ...concept,
      sourceItemIds: (concept.sourceItemIds ?? []).filter((itemId) => activeItemIds.has(itemId))
    }));

    // Prune citations that referenced removed highlight/note items or removed articles,
    // and keep section citationIds consistent without corrupting section text.
    const prunedCitations = (existing.citations ?? []).filter((citation) => {
      if (citation.highlightId) return activeItemIds.has(String(citation.highlightId));
      if (citation.noteId) return activeItemIds.has(String(citation.noteId));
      return activeSourceIds.has(String(citation.sourceId));
    });
    const allowedCitationIds = new Set(prunedCitations.map((citation) => citation.id));
    const prunedSections = (existing.sections ?? []).map((section) => ({
      ...section,
      citationIds: (section.citationIds ?? []).filter((cid) => allowedCitationIds.has(cid))
    }));

    const filter: Record<string, unknown> = {
      _id: id,
      user: userId,
      deletedAt: { $exists: false },
      ...(input.expectedRevision !== undefined ? { revision: input.expectedRevision } : {})
    };

    const updated = await SynthesisModel.findOneAndUpdate(
      filter,
      {
        $set: {
          sourceItems: nextPrepared,
          concepts: prunedConcepts,
          citations: prunedCitations,
          sections: prunedSections
        },
        $inc: { revision: 1 }
      },
      { new: true, runValidators: true }
    ).lean();

    if (!updated) {
      const latest = await SynthesisModel.findOne({
        _id: id,
        user: userId,
        deletedAt: { $exists: false }
      })
        .select("revision")
        .lean();
      if (!latest) throw new AppError("Synthesis document not found.", 404);
      throw new AppError("This synthesis was updated elsewhere. Reload the latest version.", 409, {
        code: "SYNTHESIS_REVISION_CONFLICT",
        currentRevision: latest.revision ?? 1
      });
    }

    const hydrated = await synthesisSourceService.hydrateSourceMaterial(
      userId,
      updated.sourceItems ?? []
    );
    return {
      synthesis: updated,
      ...hydrated
    };
  },

  async updateDocument(id: string, userId: string, input: UpdateSynthesisInput) {
    const existing = await SynthesisModel.findOne({
      _id: id,
      user: userId,
      deletedAt: { $exists: false }
    }).lean();

    if (!existing) {
      throw new AppError("Synthesis document not found.", 404);
    }
    if (existing.status === SynthesisStatus.ARCHIVED) {
      throw new AppError("Restore this archived synthesis before editing.", 400);
    }

    const updateFields: Record<string, unknown> = {};
    if (input.title !== undefined) updateFields.title = input.title.trim();
    if (input.description !== undefined) updateFields.description = input.description.trim();
    if (input.reflection !== undefined) updateFields.reflection = input.reflection;
    if (input.reflectionPublic !== undefined) updateFields.reflectionPublic = input.reflectionPublic;
    if (input.reflectionAnswers !== undefined) {
      updateFields.reflectionAnswers = input.reflectionAnswers;
    }
    if (input.takeaways !== undefined) updateFields.takeaways = input.takeaways;
    if (input.openQuestions !== undefined) updateFields.openQuestions = input.openQuestions;
    if (input.contradictions !== undefined) updateFields.contradictions = input.contradictions;
    if (input.missingContext !== undefined) updateFields.missingContext = input.missingContext;
    if (input.tags !== undefined) updateFields.tags = normalizeTags(input.tags);

    let effectiveConcepts = (existing.concepts ?? []) as Array<{ id: string }>;

    if (input.concepts !== undefined) {
      const validItemIds = new Set((existing.sourceItems ?? []).map((item) => String(item.itemId)));
      const normalizedConcepts = input.concepts.map((concept, index) => ({
        ...concept,
        sourceItemIds: concept.sourceItemIds.filter((itemId) => validItemIds.has(itemId)),
        position: index
      }));
      updateFields.concepts = normalizedConcepts;
      effectiveConcepts = normalizedConcepts;
    }

    if (input.connections !== undefined || input.concepts !== undefined) {
      const validConceptIds = new Set(effectiveConcepts.map((c) => c.id));
      const baseConnections = input.connections ?? (existing.connections ?? []);
      updateFields.connections = baseConnections.filter(
        (conn) =>
          conn.fromConceptId !== conn.toConceptId &&
          validConceptIds.has(conn.fromConceptId) &&
          validConceptIds.has(conn.toConceptId)
      );
    }

    const allowedCitationIds = new Set(
      (input.citations ?? existing.citations ?? []).map((citation) => citation.id)
    );

    if (input.citations !== undefined) {
      const validHighlightIds = new Set(
        (existing.sourceItems ?? [])
          .filter((item) => item.itemType === SynthesisSourceItemType.HIGHLIGHT)
          .map((item) => String(item.itemId))
      );
      const validNoteIds = new Set(
        (existing.sourceItems ?? [])
          .filter((item) => item.itemType === SynthesisSourceItemType.NOTE)
          .map((item) => String(item.itemId))
      );
      const validSourceIds = new Set(
        (existing.sourceItems ?? []).map((item) => String(item.sourceId))
      );
      const existingCitationById = new Map(
        (existing.citations ?? []).map((c) => [c.id, c])
      );

      for (const citation of input.citations) {
        const prev = existingCitationById.get(citation.id);
        const matchesExistingProvenance =
          prev &&
          String(prev.sourceId) === citation.sourceId &&
          (prev.highlightId ? String(prev.highlightId) : undefined) === citation.highlightId &&
          (prev.noteId ? String(prev.noteId) : undefined) === citation.noteId;

        if (matchesExistingProvenance) continue;

        if (!validSourceIds.has(citation.sourceId)) {
          throw new AppError("Citation references a source not attached to this synthesis.", 400);
        }
        if (citation.highlightId && !validHighlightIds.has(citation.highlightId)) {
          throw new AppError("Citation references a highlight not attached to this synthesis.", 400);
        }
        if (citation.noteId && !validNoteIds.has(citation.noteId)) {
          throw new AppError("Citation references a note not attached to this synthesis.", 400);
        }
      }

      updateFields.citations = input.citations;
    }

    if (input.sections !== undefined) {
      updateFields.sections = input.sections.map((section, index) => ({
        ...section,
        citationIds: section.citationIds.filter((cid) => allowedCitationIds.has(cid)),
        position: index
      }));
    }

    const filter: Record<string, unknown> = {
      _id: id,
      user: userId,
      deletedAt: { $exists: false },
      ...(input.expectedRevision !== undefined ? { revision: input.expectedRevision } : {})
    };

    const updated = await SynthesisModel.findOneAndUpdate(
      filter,
      {
        $set: updateFields,
        $inc: { revision: 1 }
      },
      { new: true, runValidators: true }
    ).lean();

    if (!updated) {
      const latest = await SynthesisModel.findOne({
        _id: id,
        user: userId,
        deletedAt: { $exists: false }
      })
        .select("revision")
        .lean();
      if (!latest) throw new AppError("Synthesis document not found.", 404);
      throw new AppError("Autosave conflict: newer edits exist on the server.", 409, {
        code: "SYNTHESIS_REVISION_CONFLICT",
        currentRevision: latest.revision ?? 1
      });
    }

    return updated;
  },

  async preview(id: string, userId: string) {
    const doc = await SynthesisModel.findOne({
      _id: id,
      user: userId,
      deletedAt: { $exists: false }
    }).lean();

    if (!doc) throw new AppError("Synthesis document not found.", 404);

    const { resolvedCitations, readiness } = await synthesisCitationService.verifyForPreview(
      userId,
      doc
    );
    const referencedArticles = await synthesisCitationService.resolvePublicArticlesForItems([
      ...(doc.sourceItems ?? []),
      ...(doc.citations ?? [])
    ]);

    return {
      previewDocument: {
        _id: String(doc._id),
        title: doc.title,
        description: doc.description ?? "",
        status: doc.status,
        visibility: doc.visibility,
        tags: doc.tags ?? [],
        concepts: (doc.concepts ?? []).filter((c) => c.status !== "rejected"),
        sections: doc.sections ?? [],
        takeaways: doc.takeaways ?? [],
        openQuestions: doc.openQuestions ?? [],
        reflection: doc.reflection ?? "",
        reflectionPublic: doc.reflectionPublic !== false,
        citations: resolvedCitations,
        referencedArticles,
        revision: doc.revision ?? 1,
        updatedAt: doc.updatedAt,
        publishedAt: doc.publishedAt
      },
      readiness
    };
  },

  async publish(id: string, userId: string, input: PublishSynthesisInput) {
    const existing = await SynthesisModel.findOne({
      _id: id,
      user: userId,
      deletedAt: { $exists: false }
    }).lean();

    if (!existing) throw new AppError("Synthesis document not found.", 404);
    if (existing.status === SynthesisStatus.ARCHIVED) {
      throw new AppError("Restore this archived synthesis before publishing.", 400);
    }

    const { resolvedCitations, readiness } = await synthesisCitationService.verifyForPreview(
      userId,
      existing
    );

    if (!readiness.readyToPublish) {
      throw new AppError(
        readiness.blockers[0] ?? "Synthesis is not ready to publish.",
        400,
        { blockers: readiness.blockers, warnings: readiness.warnings }
      );
    }

    const tags =
      input.tags !== undefined
        ? normalizeTags(input.tags)
        : normalizeTags(existing.tags ?? []);

    const publishedAt = existing.publishedAt ?? new Date();
    const filter: Record<string, unknown> = {
      _id: id,
      user: userId,
      deletedAt: { $exists: false },
      ...(input.expectedRevision !== undefined ? { revision: input.expectedRevision } : {})
    };
    const updated = await SynthesisModel.findOneAndUpdate(
      filter,
      {
        $set: {
          status: SynthesisStatus.PUBLISHED,
          visibility: SynthesisVisibility.PUBLIC,
          tags,
          reflectionPublic: input.includeReflection,
          publishedAt
        },
        $inc: { revision: 1 }
      },
      { new: true, runValidators: true }
    ).lean();

    if (!updated) {
      const latest = await SynthesisModel.findOne({
        _id: id,
        user: userId,
        deletedAt: { $exists: false }
      })
        .select("revision")
        .lean();
      if (!latest) throw new AppError("Synthesis document not found.", 404);
      throw new AppError("This synthesis was updated elsewhere before publishing. Reload the latest version.", 409, {
        code: "SYNTHESIS_REVISION_CONFLICT",
        currentRevision: latest.revision ?? 1
      });
    }
    if (tags.length) await upsertTags(tags);

    return {
      synthesis: updated,
      citations: resolvedCitations,
      readiness
    };
  },

  async unpublish(id: string, userId: string) {
    const updated = await SynthesisModel.findOneAndUpdate(
      { _id: id, user: userId, deletedAt: { $exists: false } },
      {
        $set: {
          status: SynthesisStatus.DRAFT,
          visibility: SynthesisVisibility.PRIVATE
        },
        $inc: { revision: 1 }
      },
      { new: true }
    ).lean();

    if (!updated) throw new AppError("Synthesis document not found.", 404);
    return updated;
  },

  async listPublic(query: { author?: string; topic?: string; page?: number; limit?: number }) {
    const page = Math.max(query.page ?? 1, 1);
    const limit = Math.min(Math.max(query.limit ?? 20, 1), 50);
    const skip = (page - 1) * limit;

    const filter: Record<string, unknown> = {
      status: SynthesisStatus.PUBLISHED,
      visibility: SynthesisVisibility.PUBLIC,
      deletedAt: { $exists: false }
    };

    if (query.topic?.trim()) {
      filter.tags = query.topic.trim().toLowerCase();
    }

    if (query.author?.trim()) {
      const authorDoc = await UserModel.findOne({ username: query.author.trim() })
        .select("_id")
        .lean();
      if (!authorDoc) return { items: [], meta: paginationMeta(page, limit, 0) };
      filter.user = authorDoc._id;
    }

    const [docs, total] = await Promise.all([
      SynthesisModel.find(filter)
        .sort({ publishedAt: -1, updatedAt: -1, _id: -1 })
        .skip(skip)
        .limit(limit)
        .select(
          "_id user title description tags sections.id sections.heading sourceItems.sourceId citations.sourceId reflectionPublic reflection publishedAt updatedAt createdAt"
        )
        .populate("user", "name username avatar bio")
        .lean(),
      SynthesisModel.countDocuments(filter)
    ]);

    const items = docs.map((doc) => {
      const uniqueSourceIds = new Set<string>(
        [
          ...(doc.sourceItems ?? []).map((item) => String(item.sourceId)),
          ...(doc.citations ?? []).map((c) => String(c.sourceId))
        ].filter(Boolean)
      );
      const sourceItemsCount = doc.sourceItems?.length ?? 0;
      return {
        _id: String(doc._id),
        title: doc.title,
        description: doc.description ?? "",
        tags: doc.tags ?? [],
        author: doc.user,
        sectionsCount: doc.sections?.length ?? 0,
        sourcesCount: sourceItemsCount > 0 ? sourceItemsCount : uniqueSourceIds.size,
        uniqueSourcesCount: uniqueSourceIds.size,
        sourceItemsCount,
        hasReflection: Boolean(doc.reflectionPublic && doc.reflection?.trim()),
        publishedAt: doc.publishedAt,
        updatedAt: doc.updatedAt
      };
    });

    return { items, meta: paginationMeta(page, limit, total) };
  },

  async getPublicById(id: string) {
    const doc = await SynthesisModel.findOne({
      _id: id,
      status: SynthesisStatus.PUBLISHED,
      visibility: SynthesisVisibility.PUBLIC,
      deletedAt: { $exists: false }
    })
      .populate("user", "name username avatar bio")
      .lean();

    if (!doc) throw new AppError("Published synthesis not found.", 404);

    const [citations, referencedArticles] = await Promise.all([
      synthesisCitationService.resolvePublicCitations(doc.citations ?? []),
      synthesisCitationService.resolvePublicArticlesForItems([
        ...(doc.sourceItems ?? []),
        ...(doc.citations ?? [])
      ])
    ]);

    // Strictly omit private sourceItems, reflectionAnswers, generationMetadata, and private reflections
    return {
      _id: String(doc._id),
      title: doc.title,
      description: doc.description ?? "",
      tags: doc.tags ?? [],
      author: doc.user,
      concepts: (doc.concepts ?? [])
        .filter((c) => c.status !== "rejected")
        .map(({ id: cId, name, description, position }) => ({
          id: cId,
          name,
          description,
          position
        })),
      sections: (doc.sections ?? []).map(({ id: sId, heading, content, contentOrigin, citationIds, position }) => ({
        id: sId,
        heading,
        content,
        contentOrigin,
        citationIds,
        position
      })),
      takeaways: doc.takeaways ?? [],
      openQuestions: doc.openQuestions ?? [],
      reflection: doc.reflectionPublic ? doc.reflection ?? "" : "",
      citations,
      referencedArticles,
      publishedAt: doc.publishedAt,
      updatedAt: doc.updatedAt
    };
  },

  async archive(id: string, userId: string) {
    const updated = await SynthesisModel.findOneAndUpdate(
      { _id: id, user: userId, deletedAt: { $exists: false } },
      {
        $set: {
          status: SynthesisStatus.ARCHIVED,
          visibility: SynthesisVisibility.PRIVATE
        },
        $inc: { revision: 1 }
      },
      { new: true }
    ).lean();

    if (!updated) throw new AppError("Synthesis document not found.", 404);
    return updated;
  },

  async restore(id: string, userId: string) {
    const updated = await SynthesisModel.findOneAndUpdate(
      { _id: id, user: userId, deletedAt: { $exists: false } },
      {
        $set: {
          status: SynthesisStatus.DRAFT,
          visibility: SynthesisVisibility.PRIVATE
        },
        $inc: { revision: 1 }
      },
      { new: true }
    ).lean();

    if (!updated) throw new AppError("Synthesis document not found.", 404);
    return updated;
  },

  async remove(id: string, userId: string) {
    const deleted = await SynthesisModel.findOneAndUpdate(
      { _id: id, user: userId, deletedAt: { $exists: false } },
      {
        $set: {
          deletedAt: new Date(),
          visibility: SynthesisVisibility.PRIVATE
        }
      },
      { new: true }
    ).lean();

    if (!deleted) throw new AppError("Synthesis document not found.", 404);
  },

  async listCollections(userId: string) {
    const collections = await SynthesisCollectionModel.find({
      user: userId,
      deletedAt: { $exists: false }
    })
      .sort({ updatedAt: -1, _id: -1 })
      .limit(50)
      .lean();

    return collections.map((collection) => ({
      ...collection,
      _id: String(collection._id),
      itemsCount: collection.items?.length ?? 0,
      uniqueSourcesCount: new Set((collection.items ?? []).map((i) => String(i.sourceId))).size
    }));
  },

  async getCollectionById(id: string, userId: string) {
    const collection = await SynthesisCollectionModel.findOne({
      _id: id,
      user: userId,
      deletedAt: { $exists: false }
    }).lean();

    if (!collection) throw new AppError("Source collection not found.", 404);

    const hydrated = await synthesisSourceService.hydrateSourceMaterial(
      userId,
      collection.items ?? []
    );

    return {
      collection: {
        ...collection,
        _id: String(collection._id)
      },
      ...hydrated
    };
  },

  async createCollection(
    userId: string,
    input: { name: string; description?: string; items: SourceSelectionInputItem[] }
  ) {
    const preparedItems = await synthesisSourceService.validateAndPrepareSourceItems(
      userId,
      input.items
    );

    const created = await SynthesisCollectionModel.create({
      user: userId,
      name: input.name.trim(),
      description: input.description?.trim() ?? "",
      items: preparedItems.map((item) => ({
        itemType: item.itemType,
        itemId: item.itemId,
        sourceId: item.sourceId,
        selectedAt: item.selectedAt
      }))
    });

    return created.toObject();
  },

  async updateCollection(
    id: string,
    userId: string,
    input: { name?: string; description?: string; items?: SourceSelectionInputItem[] }
  ) {
    const updateFields: Record<string, unknown> = {};
    if (input.name !== undefined) updateFields.name = input.name.trim();
    if (input.description !== undefined) updateFields.description = input.description.trim();
    if (input.items !== undefined) {
      const preparedItems = await synthesisSourceService.validateAndPrepareSourceItems(
        userId,
        input.items
      );
      updateFields.items = preparedItems.map((item) => ({
        itemType: item.itemType,
        itemId: item.itemId,
        sourceId: item.sourceId,
        selectedAt: item.selectedAt
      }));
    }

    const updated = await SynthesisCollectionModel.findOneAndUpdate(
      { _id: id, user: userId, deletedAt: { $exists: false } },
      { $set: updateFields },
      { new: true, runValidators: true }
    ).lean();

    if (!updated) throw new AppError("Source collection not found.", 404);
    return updated;
  },

  async deleteCollection(id: string, userId: string) {
    const deleted = await SynthesisCollectionModel.findOneAndUpdate(
      { _id: id, user: userId, deletedAt: { $exists: false } },
      { $set: { deletedAt: new Date() } },
      { new: true }
    ).lean();

    if (!deleted) throw new AppError("Source collection not found.", 404);
  }
};
