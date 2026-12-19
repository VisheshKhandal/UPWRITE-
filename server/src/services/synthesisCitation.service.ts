import crypto from "crypto";
import { Types } from "mongoose";
import { ArticleModel, ArticleStatus } from "../models/Article";
import { HighlightModel } from "../models/Highlight";
import { ReaderNoteModel } from "../models/ReaderNote";
import { ContentVisibility } from "../types/content";
import { buildVisibilityFilter } from "./contentAccess.service";
import type { HydratedSourceItem } from "./synthesisSource.service";

export interface PassagePositionInput {
  startOffset?: number | null;
  endOffset?: number | null;
  prefix?: string | null;
  suffix?: string | null;
  revision?: string | null;
}

export interface PassagePosition {
  startOffset?: number;
  endOffset?: number;
  prefix?: string;
  suffix?: string;
  revision?: string;
}

export interface SynthesisCitationRecord {
  id: string;
  sourceType: "article";
  sourceId: Types.ObjectId | string;
  highlightId?: Types.ObjectId | string | null;
  noteId?: Types.ObjectId | string | null;
  passagePosition?: PassagePosition | null;
  snapshot?: string | null;
}

export const normalizePassagePosition = (
  pos?: PassagePositionInput | null
): PassagePosition | undefined => {
  if (!pos) return undefined;
  return {
    ...(typeof pos.startOffset === "number" ? { startOffset: pos.startOffset } : {}),
    ...(typeof pos.endOffset === "number" ? { endOffset: pos.endOffset } : {}),
    ...(typeof pos.prefix === "string" ? { prefix: pos.prefix } : {}),
    ...(typeof pos.suffix === "string" ? { suffix: pos.suffix } : {}),
    ...(typeof pos.revision === "string" ? { revision: pos.revision } : {})
  };
};

export interface VerifiedCitationView {
  id: string;
  sourceType: "article";
  sourceId: string;
  highlightId?: string;
  noteId?: string;
  available: boolean;
  articleAvailable: boolean;
  passageAvailable: boolean;
  isPrivateNote: boolean;
  snapshot?: string;
  passagePosition?: {
    startOffset?: number;
    endOffset?: number;
    prefix?: string;
    suffix?: string;
    revision?: string;
  };
  article?: {
    _id: string;
    title: string;
    slug: string;
    author?: {
      _id: string;
      name: string;
      username: string;
    };
  };
}

const truncateSnapshot = (text: string | undefined, max = 360): string => {
  const clean = (text ?? "").replace(/\s+/g, " ").trim();
  if (!clean) return "";
  return clean.length > max ? `${clean.slice(0, max - 1).trimEnd()}…` : clean;
};

const extractAuthorId = (author: unknown): string => {
  if (!author) return "";
  if (typeof author === "object" && "_id" in author) {
    return String((author as { _id: unknown })._id);
  }
  return String(author);
};

export const synthesisCitationService = {
  /**
   * Reuses an existing citation matching the same source item or creates a new traceable citation record.
   */
  upsertCitationForSourceItem(
    sourceItem: HydratedSourceItem,
    existingCitations: SynthesisCitationRecord[]
  ): SynthesisCitationRecord {
    const isHighlight = sourceItem.itemType === "highlight";
    const match = existingCitations.find((cit) => {
      if (String(cit.sourceId) !== sourceItem.sourceId) return false;
      if (isHighlight) return Boolean(cit.highlightId) && String(cit.highlightId) === sourceItem.itemId;
      return Boolean(cit.noteId) && String(cit.noteId) === sourceItem.itemId;
    });

    if (match) return match;

    const created: SynthesisCitationRecord = {
      id: `cit_${crypto.randomUUID().slice(0, 8)}`,
      sourceType: "article",
      sourceId: new Types.ObjectId(sourceItem.sourceId),
      ...(isHighlight
        ? {
            highlightId: new Types.ObjectId(sourceItem.itemId),
            passagePosition: sourceItem.passagePosition,
            snapshot: truncateSnapshot(sourceItem.text)
          }
        : {
            noteId: new Types.ObjectId(sourceItem.itemId),
            snapshot: truncateSnapshot(sourceItem.body)
          })
    };

    existingCitations.push(created);
    return created;
  },

  /**
   * Verifies every citation and section reference for ownership, live availability, and publication readiness.
   */
  async verifyForPreview(
    userId: string,
    synthesis: {
      title?: string | null;
      sections?: ReadonlyArray<{
        id: string;
        heading: string;
        content?: string | null;
        contentOrigin?: string | null;
        citationIds?: ReadonlyArray<string>;
      }>;
      citations?: ReadonlyArray<{
        id: string;
        sourceId: unknown;
        highlightId?: unknown;
        noteId?: unknown;
        passagePosition?: PassagePositionInput | null;
        snapshot?: string | null;
      }>;
      reflection?: string | null;
    }
  ) {
    const citations = synthesis.citations ?? [];
    const sections = synthesis.sections ?? [];
    const referencedCitationIds = new Set(sections.flatMap((s) => s.citationIds ?? []));

    const articleIds = Array.from(new Set(citations.map((c) => String(c.sourceId)).filter(Boolean)));
    const highlightIds = Array.from(
      new Set(citations.map((c) => (c.highlightId ? String(c.highlightId) : "")).filter(Boolean))
    );
    const noteIds = Array.from(
      new Set(citations.map((c) => (c.noteId ? String(c.noteId) : "")).filter(Boolean))
    );

    const visibilityFilter = await buildVisibilityFilter(userId);
    const [articles, highlights, notes] = await Promise.all([
      articleIds.length
        ? ArticleModel.find({
            $and: [{ _id: { $in: articleIds }, deletedAt: { $exists: false } }, visibilityFilter]
          })
            .select("_id title slug status author deletedAt")
            .populate("author", "name username")
            .lean()
        : Promise.resolve([]),
      highlightIds.length
        ? HighlightModel.find({ _id: { $in: highlightIds }, user: userId })
            .select("_id article")
            .lean()
        : Promise.resolve([]),
      noteIds.length
        ? ReaderNoteModel.find({ _id: { $in: noteIds }, user: userId })
            .select("_id article visibility")
            .lean()
        : Promise.resolve([])
    ]);

    const articleMap = new Map(
      articles
        .filter((a) => !a.deletedAt && (a.status === ArticleStatus.PUBLISHED || extractAuthorId(a.author) === userId))
        .map((a) => [String(a._id), a])
    );
    const highlightSet = new Set(highlights.map((h) => String(h._id)));
    const noteMap = new Map(notes.map((n) => [String(n._id), n]));

    const resolvedCitations: VerifiedCitationView[] = citations.map((cit) => {
      const sourceId = String(cit.sourceId);
      const highlightId = cit.highlightId ? String(cit.highlightId) : undefined;
      const noteId = cit.noteId ? String(cit.noteId) : undefined;
      const articleDoc = articleMap.get(sourceId);
      const articleAvailable = Boolean(articleDoc);

      const passageAvailable = highlightId
        ? highlightSet.has(highlightId)
        : noteId
          ? noteMap.has(noteId)
          : articleAvailable;

      const noteDoc = noteId ? noteMap.get(noteId) : undefined;
      const isPrivateNote = Boolean(noteId && (!noteDoc || noteDoc.visibility === "private"));
      const available = articleAvailable && passageAvailable;

      const authorObj =
        articleDoc?.author && typeof articleDoc.author === "object" && "username" in articleDoc.author
          ? (articleDoc.author as { _id?: unknown; name?: string; username?: string })
          : undefined;

      const normalizedPassage = normalizePassagePosition(cit.passagePosition);

      return {
        id: cit.id,
        sourceType: "article",
        sourceId,
        ...(highlightId ? { highlightId } : {}),
        ...(noteId ? { noteId } : {}),
        available,
        articleAvailable,
        passageAvailable,
        isPrivateNote,
        excerptAvailable: Boolean(cit.snapshot),
        ...(articleDoc ? { articleTitle: articleDoc.title, articleSlug: articleDoc.slug } : {}),
        ...(authorObj?._id
          ? {
              authorName: authorObj.name ?? authorObj.username ?? "Upwrite writer",
              authorUsername: authorObj.username ?? ""
            }
          : {}),
        ...(cit.snapshot ? { snapshot: cit.snapshot } : {}),
        ...(normalizedPassage ? { passagePosition: normalizedPassage } : {}),
        ...(articleDoc
          ? {
              article: {
                _id: String(articleDoc._id),
                title: articleDoc.title,
                slug: articleDoc.slug,
                ...(authorObj?._id
                  ? {
                      author: {
                        _id: String(authorObj._id),
                        name: authorObj.name ?? authorObj.username ?? "Upwrite writer",
                        username: authorObj.username ?? ""
                      }
                    }
                  : {})
              }
            }
          : {})
      };
    });

    const blockers: string[] = [];
    const warnings: string[] = [];

    if (!synthesis.title?.trim() || synthesis.title.trim().toLowerCase() === "untitled synthesis") {
      blockers.push("Add a clear, specific title before publishing.");
    }

    const nonEmptySections = sections.filter((s) => Boolean(s.content?.trim()));
    if (!nonEmptySections.length) {
      blockers.push("Write or generate content in at least one section before publishing.");
    }

    const unavailableReferenced = resolvedCitations.filter(
      (cit) => referencedCitationIds.has(cit.id) && !cit.available
    );
    if (unavailableReferenced.length > 0) {
      warnings.push(
        `${unavailableReferenced.length} referenced citation(s) point to removed or unavailable sources.`
      );
    }

    const unsupportedAiSections = nonEmptySections.filter(
      (s) =>
        (s.contentOrigin === "ai" || s.contentOrigin === "mixed") &&
        (s.citationIds?.length ?? 0) === 0
    );
    if (unsupportedAiSections.length > 0) {
      warnings.push(
        `${unsupportedAiSections.length} AI-assisted section(s) have no attached source citations yet.`
      );
    }

    const privateNoteCitations = resolvedCitations.filter(
      (cit) => referencedCitationIds.has(cit.id) && cit.isPrivateNote
    );
    if (privateNoteCitations.length > 0) {
      warnings.push(
        "Private note references will attribute only the parent article publicly; raw private note text stays hidden."
      );
    }

    if (!synthesis.reflection?.trim()) {
      warnings.push("Consider adding a short personal reflection before publishing.");
    }

    const verifiedCitationCount = resolvedCitations.filter((c) => c.available).length;
    const unavailableCitationCount = resolvedCitations.length - verifiedCitationCount;

    return {
      resolvedCitations,
      readiness: {
        readyToPublish: blockers.length === 0,
        blockers,
        warnings,
        citationCount: resolvedCitations.length,
        verifiedCitationCount,
        unavailableCitationCount,
        sectionCount: nonEmptySections.length,
        hasReflection: Boolean(synthesis.reflection?.trim())
      }
    };
  },

  /**
   * Resolves public-safe citations for published synthesis viewing.
   * Strictly omits private note IDs and private note snapshots, and hides private/unpublished article links.
   */
  async resolvePublicCitations(
    citations: ReadonlyArray<{
      id: string;
      sourceId: unknown;
      highlightId?: unknown;
      noteId?: unknown;
      passagePosition?: PassagePositionInput | null;
      snapshot?: string | null;
    }>
  ) {
    if (!citations.length) return [];

    const articleIds = Array.from(new Set(citations.map((c) => String(c.sourceId)).filter(Boolean)));
    const publicArticles = await ArticleModel.find({
      _id: { $in: articleIds },
      status: ArticleStatus.PUBLISHED,
      deletedAt: { $exists: false },
      $or: [
        { visibility: ContentVisibility.PUBLIC },
        { visibility: { $exists: false } }
      ]
    })
      .select("_id title slug author")
      .populate("author", "name username")
      .lean();

    const articleById = new Map(publicArticles.map((a) => [String(a._id), a]));

    return citations.map((cit) => {
      const sourceId = String(cit.sourceId);
      const articleDoc = articleById.get(sourceId);
      const isNoteCitation = Boolean(cit.noteId);
      const authorObj =
        articleDoc?.author && typeof articleDoc.author === "object" && "username" in articleDoc.author
          ? (articleDoc.author as { _id?: unknown; name?: string; username?: string })
          : undefined;

      const normalizedPassage = normalizePassagePosition(cit.passagePosition);

      return {
        id: cit.id,
        sourceType: "article" as const,
        sourceId,
        available: Boolean(articleDoc),
        articleAvailable: Boolean(articleDoc),
        excerptAvailable: Boolean(!isNoteCitation && articleDoc && cit.snapshot),
        // Never expose private note IDs or private note snapshots publicly
        ...(!isNoteCitation && cit.highlightId ? { highlightId: String(cit.highlightId) } : {}),
        ...(!isNoteCitation && articleDoc && normalizedPassage
          ? { passagePosition: normalizedPassage }
          : {}),
        ...(!isNoteCitation && articleDoc && cit.snapshot ? { snapshot: cit.snapshot } : {}),
        ...(articleDoc ? { articleTitle: articleDoc.title, articleSlug: articleDoc.slug } : {}),
        ...(authorObj?._id
          ? {
              authorName: authorObj.name ?? authorObj.username ?? "Upwrite writer",
              authorUsername: authorObj.username ?? ""
            }
          : {}),
        ...(articleDoc
          ? {
              article: {
                _id: String(articleDoc._id),
                title: articleDoc.title,
                slug: articleDoc.slug,
                ...(authorObj?._id
                  ? {
                      author: {
                        _id: String(authorObj._id),
                        name: authorObj.name ?? authorObj.username ?? "Upwrite writer",
                        username: authorObj.username ?? ""
                      }
                    }
                  : {})
              }
            }
          : {})
      };
    });
  },

  /**
   * Resolves distinct published public article metadata for public Synthesis attribution
   * without leaking private notes, private drafts, or raw source item IDs.
   */
  async resolvePublicArticlesForItems(
    items: ReadonlyArray<{ sourceId?: unknown }>
  ) {
    const articleIds = Array.from(
      new Set(items.map((item) => (item.sourceId ? String(item.sourceId) : "")).filter(Boolean))
    );
    if (!articleIds.length) return [];

    const publicArticles = await ArticleModel.find({
      _id: { $in: articleIds },
      status: ArticleStatus.PUBLISHED,
      deletedAt: { $exists: false },
      $or: [
        { visibility: ContentVisibility.PUBLIC },
        { visibility: { $exists: false } }
      ]
    })
      .select("_id title slug author")
      .populate("author", "name username")
      .lean();

    return publicArticles.map((articleDoc) => {
      const authorObj =
        articleDoc.author && typeof articleDoc.author === "object" && "username" in articleDoc.author
          ? (articleDoc.author as { _id?: unknown; name?: string; username?: string })
          : undefined;
      return {
        _id: String(articleDoc._id),
        title: articleDoc.title,
        slug: articleDoc.slug,
        ...(authorObj?._id
          ? {
              author: {
                _id: String(authorObj._id),
                name: authorObj.name ?? authorObj.username ?? "Upwrite writer",
                username: authorObj.username ?? ""
              }
            }
          : {})
      };
    });
  }
};
