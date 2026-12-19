import { BookmarkModel } from "../models/Bookmark";
import { CommentModel, ContentType } from "../models/Comment";
import { LikeModel } from "../models/Like";
import { NotificationType } from "../models/Notification";
import { ArticleModel } from "../models/Article";
import { CollectionModel } from "../models/Collection";
import { PostModel } from "../models/Post";
import { AppError } from "../utils/AppError";
import { getPagination, paginationMeta } from "../utils/pagination";
import { getContentOrThrow, getViewerInteractionSets, incrementEngagement } from "./content.service";
import { buildVisibilityFilter } from "./contentAccess.service";
import { notificationService } from "./notification.service";
import { enrichPostsWithSources } from "./postSources.service";
import type { Request } from "express";

export const interactionService = {
  async toggleLike(userId: string, input: { contentType: ContentType; contentId: string }) {
    const content = await getContentOrThrow(input.contentType, input.contentId, userId);
    const existing = await LikeModel.findOne({
      user: userId,
      contentType: input.contentType,
      contentId: input.contentId
    });

    if (existing) {
      await existing.deleteOne();
      const likesCount = await incrementEngagement(input.contentType, input.contentId, "likesCount", -1);
      return { liked: false, likesCount };
    }

    try {
      await LikeModel.create({
        user: userId,
        contentType: input.contentType,
        contentId: input.contentId
      });
    } catch (error) {
      if ((error as { code?: number })?.code === 11000) {
        if (input.contentType === ContentType.ARTICLE) {
          const current = await ArticleModel.findById(input.contentId).select("stats.likesCount").lean();
          return { liked: true, likesCount: Math.max(0, Number(current?.stats?.likesCount ?? 0)) };
        }
        const current = await PostModel.findById(input.contentId).select("engagement.likesCount").lean();
        return { liked: true, likesCount: Math.max(0, Number(current?.engagement?.likesCount ?? 0)) };
      }
      throw error;
    }

    const [likesCount] = await Promise.all([
      incrementEngagement(input.contentType, input.contentId, "likesCount", 1),
      notificationService.create({
        recipient: content.ownerId,
        actor: userId,
        type: NotificationType.LIKE,
        message: input.contentType === ContentType.POST ? "liked your learning log" : "liked your article",
        entityType: input.contentType,
        entityId: input.contentId
      })
    ]);

    return { liked: true, likesCount };
  },

  async createComment(userId: string, input: { contentType: ContentType; contentId: string; body: string; parentComment?: string }) {
    const content = await getContentOrThrow(input.contentType, input.contentId, userId);

    if (input.parentComment) {
      const parent = await CommentModel.findOne({
        _id: input.parentComment,
        contentType: input.contentType,
        contentId: input.contentId,
        deletedAt: { $exists: false }
      });

      if (!parent) throw new AppError("Parent comment not found", 404);
    }

    const comment = await CommentModel.create({
      author: userId,
      contentType: input.contentType,
      contentId: input.contentId,
      body: input.body,
      parentComment: input.parentComment
    });

    await Promise.all([
      incrementEngagement(input.contentType, input.contentId, "commentsCount", 1),
      notificationService.create({
        recipient: content.ownerId,
        actor: userId,
        type: input.parentComment ? NotificationType.REPLY : NotificationType.COMMENT,
        message: input.parentComment ? "replied to a comment" : "commented on your article",
        entityType: input.contentType,
        entityId: input.contentId
      })
    ]);

    return comment.populate("author", "name username avatar");
  },

  async listComments(req: Request, viewerId?: string) {
    await getContentOrThrow(req.query.contentType as ContentType, String(req.query.contentId), viewerId);
    const { page, limit, skip } = getPagination(req);
    const filter = {
      contentType: req.query.contentType,
      contentId: req.query.contentId,
      deletedAt: { $exists: false }
    };

    const [items, total] = await Promise.all([
      CommentModel.find(filter)
        .sort({ createdAt: -1 })
        .skip(skip)
        .limit(limit)
        .populate("author", "name username avatar")
        .lean(),
      CommentModel.countDocuments(filter)
    ]);

    return { items, meta: paginationMeta(page, limit, total) };
  },

  async listCreatorComments(req: Request, userId: string) {
    const { page, limit, skip } = getPagination(req);
    const articles = await ArticleModel.find({ author: userId, deletedAt: { $exists: false } }).select("_id title slug").lean();
    const articleIds = articles.map((article) => article._id);
    const articleMap = new Map(articles.map((article) => [String(article._id), article]));

    const filter = {
      contentType: ContentType.ARTICLE,
      contentId: { $in: articleIds },
      author: { $ne: userId },
      parentComment: { $exists: false },
      deletedAt: { $exists: false }
    };

    const [comments, total] = await Promise.all([
      CommentModel.find(filter)
        .sort({ createdAt: -1 })
        .skip(skip)
        .limit(limit)
        .populate("author", "name username avatar")
        .lean(),
      CommentModel.countDocuments(filter)
    ]);

    const repliedParentIds = await CommentModel.distinct("parentComment", {
      author: userId,
      parentComment: { $in: comments.map((comment) => comment._id) },
      deletedAt: { $exists: false }
    });
    const replied = new Set(repliedParentIds.map(String));

    const items = comments.map((comment) => ({
      ...comment,
      article: articleMap.get(String(comment.contentId))
    })).filter((comment) => !replied.has(String(comment._id)));

    return { items, meta: paginationMeta(page, limit, total) };
  },

  async deleteComment(commentId: string, userId: string) {
    const comment = await CommentModel.findOne({ _id: commentId, deletedAt: { $exists: false } });
    if (!comment) throw new AppError("Comment not found", 404);
    if (String(comment.author) !== userId) throw new AppError("You can only delete your own comment", 403);

    comment.deletedAt = new Date();
    await comment.save();
    await incrementEngagement(comment.contentType as ContentType, String(comment.contentId), "commentsCount", -1);
  },

  async toggleBookmark(
    userId: string,
    input: { contentType: ContentType; contentId: string; collection?: string }
  ) {
    await getContentOrThrow(input.contentType, input.contentId, userId);
    const existing = await BookmarkModel.findOne({
      user: userId,
      contentType: input.contentType,
      contentId: input.contentId
    });

    if (existing) {
      await existing.deleteOne();
      await incrementEngagement(input.contentType, input.contentId, "bookmarksCount", -1);
      return { bookmarked: false };
    }

    await BookmarkModel.create({
      user: userId,
      contentType: input.contentType,
      contentId: input.contentId,
      collection: input.collection
    });
    await incrementEngagement(input.contentType, input.contentId, "bookmarksCount", 1);

    return { bookmarked: true };
  },

  async save(userId: string, input: { contentType: ContentType; contentId: string; collection?: string | null }) {
    await getContentOrThrow(input.contentType, input.contentId, userId);

    const nextCollectionId = input.collection ?? undefined;
    if (nextCollectionId) {
      const collection = await CollectionModel.findOne({
        _id: nextCollectionId,
        owner: userId,
        deletedAt: { $exists: false }
      }).lean();
      if (!collection) throw new AppError("Collection not found", 404);
    }

    const existing = await BookmarkModel.findOne({
      user: userId,
      contentType: input.contentType,
      contentId: input.contentId
    });

    if (existing) {
      const previousCollectionId = existing.collection ? String(existing.collection) : undefined;
      if (previousCollectionId !== nextCollectionId) {
        if (nextCollectionId) {
          existing.set("collection", nextCollectionId);
          await existing.save();
          await CollectionModel.findByIdAndUpdate(nextCollectionId, { $inc: { itemsCount: 1 } });
        } else {
          existing.set("collection", undefined);
          await existing.save();
        }
        if (previousCollectionId) {
          await CollectionModel.updateOne(
            { _id: previousCollectionId, itemsCount: { $gt: 0 } },
            { $inc: { itemsCount: -1 } }
          );
        }
      }
      return { bookmarked: true, bookmark: existing };
    }

    const bookmark = await BookmarkModel.create({
      user: userId,
      contentType: input.contentType,
      contentId: input.contentId,
      ...(nextCollectionId ? { collection: nextCollectionId } : {})
    });
    await incrementEngagement(input.contentType, input.contentId, "bookmarksCount", 1);
    if (nextCollectionId) await CollectionModel.findByIdAndUpdate(nextCollectionId, { $inc: { itemsCount: 1 } });

    return { bookmarked: true, bookmark };
  },

  async listBookmarks(req: Request, userId: string) {
    const { page, limit, skip } = getPagination(req);
    const filter = { user: userId };

    const [items, total] = await Promise.all([
      BookmarkModel.find(filter).sort({ createdAt: -1 }).skip(skip).limit(limit).lean(),
      BookmarkModel.countDocuments(filter)
    ]);

    return { items, meta: paginationMeta(page, limit, total) };
  },

  async listSaved(req: Request, userId: string) {
    const { page, limit, skip } = getPagination(req, 100);
    const collection = req.query.collection ? String(req.query.collection) : undefined;
    const filter: Record<string, unknown> = { user: userId };
    if (collection === "inbox") {
      filter.$or = [{ collection: { $exists: false } }, { collection: null }];
    } else if (collection) {
      filter.collection = collection;
    }

    const [bookmarks, total] = await Promise.all([
      BookmarkModel.find(filter)
        .sort({ createdAt: -1 })
        .skip(skip)
        .limit(limit)
        .populate("collection", "name description isPublic itemsCount")
        .lean(),
      BookmarkModel.countDocuments(filter)
    ]);

    const articleIds = bookmarks.filter((item) => item.contentType === ContentType.ARTICLE).map((item) => item.contentId);
    const postIds = bookmarks.filter((item) => item.contentType === ContentType.POST).map((item) => item.contentId);
    const allContentIds = [...articleIds.map(String), ...postIds.map(String)];
    const visibilityFilter = await buildVisibilityFilter(userId);
    const [articles, posts, { likedKeys }] = await Promise.all([
      ArticleModel.find({
        $and: [{ _id: { $in: articleIds }, deletedAt: { $exists: false } }, visibilityFilter]
      })
        .select("-content")
        .populate("author", "name username avatar bio")
        .lean(),
      PostModel.find({
        $and: [{ _id: { $in: postIds }, deletedAt: { $exists: false } }, visibilityFilter]
      })
        .populate("author", "name username avatar bio")
        .lean(),
      getViewerInteractionSets(userId, allContentIds)
    ]);

    const postsWithSources = await enrichPostsWithSources(posts);
    const articleMap = new Map(
      articles.map((article) => [
        String(article._id),
        { ...article, viewerLiked: likedKeys.has(`article:${String(article._id)}`), viewerSaved: true }
      ])
    );
    const postMap = new Map(
      postsWithSources.map((post) => [
        String(post._id),
        { ...post, viewerLiked: likedKeys.has(`post:${String(post._id)}`), viewerSaved: true }
      ])
    );
    const items = bookmarks
      .map((bookmark) => ({
        ...bookmark,
        item:
          bookmark.contentType === ContentType.ARTICLE
            ? articleMap.get(String(bookmark.contentId))
            : postMap.get(String(bookmark.contentId))
      }))
      .filter((bookmark) => bookmark.item);

    return { items, meta: paginationMeta(page, limit, total) };
  },

  async listCollectionItems(req: Request, userId: string, collectionId: string) {
    const collection = await CollectionModel.findOne({
      _id: collectionId,
      owner: userId,
      deletedAt: { $exists: false }
    }).lean();

    if (!collection) throw new AppError("Collection not found", 404);
    req.query.collection = collectionId;
    return this.listSaved(req, userId);
  },

  async removeFromCollection(userId: string, collectionId: string, bookmarkId: string) {
    const bookmark = await BookmarkModel.findOne({ _id: bookmarkId, user: userId, collection: collectionId });
    if (!bookmark) throw new AppError("Saved item not found", 404);

    bookmark.set("collection", undefined);
    await bookmark.save();
    await CollectionModel.updateOne(
      { _id: collectionId, itemsCount: { $gt: 0 } },
      { $inc: { itemsCount: -1 } }
    );
  }
};
