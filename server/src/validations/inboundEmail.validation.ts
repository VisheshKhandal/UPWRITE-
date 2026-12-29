import { z } from "zod";
import { InboundEmailCategory } from "../models/InboundEmail";

const objectIdRegex = /^[a-fA-F0-9]{24}$/;

const optionalBooleanQuery = z.preprocess((val) => {
  if (val === undefined || val === "") return undefined;
  if (val === "true" || val === true) return true;
  if (val === "false" || val === false) return false;
  return val;
}, z.boolean().optional());

export const listInboundEmailsSchema = z.object({
  query: z.object({
    page: z.coerce.number().int().min(1).max(1000).default(1),
    limit: z.coerce.number().int().min(1).max(100).default(20),
    category: z.nativeEnum(InboundEmailCategory).optional(),
    isRead: optionalBooleanQuery,
    isArchived: optionalBooleanQuery,
    search: z.string().trim().max(120).optional()
  })
});

export const inboundEmailParamsSchema = z.object({
  params: z.object({
    id: z.string().regex(objectIdRegex, "Invalid inbound email id")
  })
});

export const markInboundEmailReadSchema = z.object({
  params: z.object({
    id: z.string().regex(objectIdRegex, "Invalid inbound email id")
  }),
  body: z.object({
    isRead: z.boolean()
  })
});

export const archiveInboundEmailSchema = z.object({
  params: z.object({
    id: z.string().regex(objectIdRegex, "Invalid inbound email id")
  }),
  body: z.object({
    isArchived: z.boolean()
  })
});
