import { z } from "zod";
import { ArticleStatus } from "../models/Article";
import { idParamsSchema, paginationQuerySchema } from "./common.validation";
import { ContentVisibility } from "../types/content";
const coverImageSchema = z.object({
  url: z.string().url(),
  publicId: z.string().min(1)
});
  
export const createArticleSchema = z.object({
  body: z.object({
    title: z
      .string()
      .trim()
      .min(3, "Title must be at least 3 characters")
      .max(200, "Title must be 200 characters or fewer"),
    content: z.string().min(1, "Article content cannot be empty"),
    excerpt: z.string().trim().max(500, "Excerpt must be 500 characters or fewer").optional(),
    status: z.nativeEnum(ArticleStatus).optional(),
    tags: z
      .array(z.string().trim().min(1, "Tag cannot be empty").max(50, "Each tag must be 50 characters or fewer"))
      .max(15, "You can add up to 15 knowledge areas")
      .optional(),
    visibility: z.nativeEnum(ContentVisibility).optional(),
    coverImage: coverImageSchema.optional()
  })
});

export const updateArticleSchema = z.object({
  params: idParamsSchema,
  body: z.object({
    title: z
      .string()
      .trim()
      .min(3, "Title must be at least 3 characters")
      .max(200, "Title must be 200 characters or fewer")
      .optional(),
    content: z.string().min(1, "Article content cannot be empty").optional(),
    excerpt: z.string().trim().max(500, "Excerpt must be 500 characters or fewer").optional(),
    visibility: z.nativeEnum(ContentVisibility).optional(),
    status: z.nativeEnum(ArticleStatus).optional(),
    tags: z
      .array(z.string().trim().min(1, "Tag cannot be empty").max(50, "Each tag must be 50 characters or fewer"))
      .max(15, "You can add up to 15 knowledge areas")
      .optional(),
    coverImage: coverImageSchema.optional()
  })
});

export const articleIdParamsSchema = z.object({
  params: idParamsSchema
});

export const articleSlugParamsSchema = z.object({
  params: z.object({
    slug: z.string().trim().min(1)
  })
});

export const articleUsernameSlugParamsSchema = z.object({
  params: z.object({
    username: z.string().trim().min(3).max(30),
    slug: z.string().trim().min(1)
  })
});

export const articleListQuerySchema = z.object({
  query: paginationQuerySchema.extend({
    tag: z.string().trim().optional(),
    status: z.nativeEnum(ArticleStatus).optional(),
    author: z.string().trim().optional(),
    authorId: z.string().trim().optional()
  })
});
