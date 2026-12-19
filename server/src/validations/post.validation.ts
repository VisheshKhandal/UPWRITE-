import { z } from "zod";
import {
  POST_BODY_MAX_LENGTH,
  POST_MAX_SOURCES,
  POST_TITLE_MAX_LENGTH,
  PostSourceKind,
  PostType
} from "../models/Post";
import { idParamsSchema, objectIdSchema, paginationQuerySchema } from "./common.validation";
import { ContentVisibility } from "../types/content";
const upwriteArticleSourceInputSchema = z.object({
  sourceId: z.string().trim().min(1).max(64).optional(),
  kind: z.literal(PostSourceKind.UPWRITE_ARTICLE),
  articleId: objectIdSchema
});

const externalLinkSourceInputSchema = z.object({
  sourceId: z.string().trim().min(1).max(64).optional(),
  kind: z.literal(PostSourceKind.EXTERNAL_LINK),
  url: z.string().trim().min(1).max(2048),
  title: z.string().trim().max(160).optional(),
  siteName: z.string().trim().max(80).optional(),
  authorName: z.string().trim().max(80).optional(),
  excerpt: z.string().trim().max(280).optional()
});

export const postSourceInputSchema = z.discriminatedUnion("kind", [
  upwriteArticleSourceInputSchema,
  externalLinkSourceInputSchema
]);

const mediaItemSchema = z.object({
  url: z.string().url(),
  publicId: z.string().min(1),
  resourceType: z.string().default("image")
});

export const createPostSchema = z.object({
  body: z.object({
    title: z.string().trim().min(1).max(POST_TITLE_MAX_LENGTH).optional(),
    type: z.nativeEnum(PostType).optional(),
    visibility: z.nativeEnum(ContentVisibility).optional(),
    body: z.string().trim().min(1).max(POST_BODY_MAX_LENGTH),
    tags: z.array(z.string().trim().min(1).max(40)).max(10).optional(),
    media: z.array(mediaItemSchema).max(4).optional(),
    sources: z.array(postSourceInputSchema).max(POST_MAX_SOURCES).optional()
  })
});

export const updatePostSchema = z.object({
  params: idParamsSchema,
  body: z.object({
    title: z.string().trim().min(1).max(POST_TITLE_MAX_LENGTH).optional(),
    type: z.nativeEnum(PostType).optional(),
    visibility: z.nativeEnum(ContentVisibility).optional(),
    body: z.string().trim().min(1).max(POST_BODY_MAX_LENGTH).optional(),
    tags: z.array(z.string().trim().min(1).max(40)).max(10).optional(),
    media: z.array(mediaItemSchema).max(4).optional(),
    sources: z.array(postSourceInputSchema).max(POST_MAX_SOURCES).optional()
  })
});

export const postIdParamsSchema = z.object({
  params: idParamsSchema
});

export const postListQuerySchema = z.object({
  query: paginationQuerySchema.extend({
    author: z.string().trim().optional(),
    authorId: z.string().trim().optional()
  })
});

export const previewSourceSchema = z.object({
  body: z.object({
    url: z.string().trim().min(1).max(2048)
  })
});

export const resolveArticleSourceSchema = z.object({
  query: z
    .object({
      articleId: objectIdSchema.optional(),
      url: z.string().trim().min(1).max(2048).optional()
    })
    .refine((value) => Boolean(value.articleId || value.url), {
      message: "Provide articleId or url"
    })
});
