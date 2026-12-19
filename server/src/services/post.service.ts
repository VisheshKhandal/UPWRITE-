import { PostModel } from "../models/Post";
import { UserModel } from "../models/User";
import { AppError } from "../utils/AppError";
import { ContentVisibility } from "../types/content";
import { getPagination, paginationMeta } from "../utils/pagination";
import { attachViewerStateToContentList } from "./content.service";
import {
  enrichPostsWithSources,
  validateAndPreparePostSources,
  type PostSourceInput
} from "./postSources.service";
import { buildVisibilityFilter } from "./contentAccess.service";
import { normalizeTags, upsertTags } from "./tag.service";
import type { Request } from "express";

export const postService = {
  async create(authorId: string, input: Record<string, unknown>) {
    const tags = normalizeTags(input.tags as string[] | undefined);
    const sources = await validateAndPreparePostSources(input.sources as PostSourceInput[] | undefined);

    const post = await PostModel.create({
      title: input.title,
      visibility: input.visibility ?? ContentVisibility.PUBLIC,
      type: input.type,
      body: input.body,
      media: input.media,
      tags,
      ...(sources?.length ? { sources } : {}),
      author: authorId
    });

    await Promise.all([
      UserModel.findByIdAndUpdate(authorId, {
        $inc: {
          "stats.postsCount": 1,
          ...(input.type === "achievement" ? { "stats.achievementsCount": 1 } : {})
        }
      }),
      upsertTags(tags)
    ]);

    const populated = await post.populate("author", "name username avatar");
    const [enriched] = await enrichPostsWithSources([populated.toObject()]);
    return enriched;
  },

  async list(req: Request, currentUserId?: string) {
    const { page, limit, skip } = getPagination(req);
    const filter: Record<string, unknown> = { deletedAt: { $exists: false } };

    if (req.query.authorId) {
      filter.author = String(req.query.authorId);
    } else if (req.query.author) {
      const author = await UserModel.findOne({ username: String(req.query.author) }).select("_id").lean();
      if (!author) return { items: [], meta: paginationMeta(page, limit, 0) };
      filter.author = author._id;
    }
        const visibilityFilter = await buildVisibilityFilter(currentUserId);
    const queryFilter: Record<string, unknown> = {
      $and: [filter, visibilityFilter]
    };

    const [rawItems, total] = await Promise.all([
      PostModel.find(queryFilter)
        .sort({ createdAt: -1, _id: -1 })
        .skip(skip)
        .limit(limit)
        .populate("author", "name username avatar bio")
        .lean(),
      PostModel.countDocuments(queryFilter)
    ]);

    const withSources = await enrichPostsWithSources(rawItems);
    const items = await attachViewerStateToContentList("post", withSources, currentUserId);
    return { items, meta: paginationMeta(page, limit, total) };
  },
    async getById(postId: string, currentUserId?: string) {
    const visibilityFilter = await buildVisibilityFilter(currentUserId);

    const post = await PostModel.findOne({
      _id: postId,
      deletedAt: { $exists: false },
      ...visibilityFilter
    })
      .populate("author", "name username avatar bio")
    .lean();

    if (!post) throw new AppError("Post not found", 404);
    const [withSources] = await enrichPostsWithSources([post]);
    const [enriched] = await attachViewerStateToContentList("post", [withSources], currentUserId);
    return enriched;
  },

  async update(postId: string, authorId: string, input: Record<string, unknown>) {
    const existing = await PostModel.findOne({ _id: postId, deletedAt: { $exists: false } });
    if (!existing) throw new AppError("Post not found", 404);
    if (String(existing.author) !== authorId) throw new AppError("You can only update your own post", 403);

    const preparedUpdate: Record<string, unknown> = {};
    if (input.title !== undefined) preparedUpdate.title = input.title;
    if(input.visibility !== undefined) preparedUpdate.visibility = input.visibility;
    if (input.type !== undefined) preparedUpdate.type = input.type;
    if (input.body !== undefined) preparedUpdate.body = input.body;
    if (input.media !== undefined) preparedUpdate.media = input.media;
    if (input.tags !== undefined) preparedUpdate.tags = normalizeTags(input.tags as string[]);

    if (input.sources !== undefined) {
      preparedUpdate.sources = await validateAndPreparePostSources(input.sources as PostSourceInput[]);
    }

    Object.assign(existing, preparedUpdate);
    await existing.save();

    if (preparedUpdate.tags) await upsertTags(preparedUpdate.tags as string[]);

    const populated = await existing.populate("author", "name username avatar");
    const [enriched] = await enrichPostsWithSources([populated.toObject()]);
    return enriched;
  },

  async remove(postId: string, authorId: string) {
    const post = await PostModel.findOne({ _id: postId, deletedAt: { $exists: false } });
    if (!post) throw new AppError("Post not found", 404);
    if (String(post.author) !== authorId) throw new AppError("You can only delete your own post", 403);

    post.deletedAt = new Date();
    await post.save();

    await UserModel.findByIdAndUpdate(authorId, { $inc: { "stats.postsCount": -1 } });
  }
};
