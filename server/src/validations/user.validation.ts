import { z } from "zod";
import { idParamsSchema, objectIdSchema } from "./common.validation";

export const updateProfileSchema = z.object({
  body: z.object({
    name: z.string().trim().min(2).max(80).optional(),
    bio: z.string().trim().max(280).optional(),
    skills: z.array(z.string().trim().min(1).max(40)).max(20).optional(),
    interests: z.array(z.string().trim().min(1).max(40)).max(20).optional(),
    socialLinks: z
      .object({
        website: z.string().url().optional().or(z.literal("")),
        github: z.string().url().optional().or(z.literal("")),
        linkedin: z.string().url().optional().or(z.literal("")),
        twitter: z.string().url().optional().or(z.literal(""))
      })
      .optional()
  })
});

export const usernameParamsSchema = z.object({
  params: z.object({
    username: z.string().trim().min(3).max(30)
  })
});

export const userIdParamsSchema = z.object({
  params: idParamsSchema
});

export const updatePortfolioSchema = z.object({
  body: z.object({
    enabled: z.boolean().optional(),
    description: z.string().trim().max(280).optional(),
    topics: z.array(z.string().trim().min(1).max(40)).max(10).optional(),
    featuredArtifacts: z
      .array(
        z.object({
          kind: z.enum(["article", "synthesis"]),
          id: objectIdSchema
        })
      )
      .max(8)
      .optional()
  })
});

export type UpdatePortfolioInput = z.infer<typeof updatePortfolioSchema>["body"];
export type UpdateProfileInput = z.infer<typeof updateProfileSchema>["body"];
