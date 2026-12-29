import { z } from "zod";
import { InboundEmailCategory } from "../models/InboundEmail";
import { OutboundDeliveryStatus } from "../models/OutboundEmail";

const objectIdRegex = /^[a-fA-F0-9]{24}$/;

const emailArraySchema = z.array(z.string().trim().email().max(320)).max(10);

export const communicationIdParamsSchema = z.object({
  params: z.object({
    id: z.string().regex(objectIdRegex, "Invalid identifier")
  })
});

export const listConversationsSchema = z.object({
  query: z.object({
    page: z.coerce.number().int().min(1).max(1000).default(1),
    limit: z.coerce.number().int().min(1).max(100).default(20),
    category: z.nativeEnum(InboundEmailCategory).optional(),
    isArchived: z
      .preprocess((v) => (v === "true" || v === true ? true : v === "false" || v === false ? false : undefined), z.boolean().optional()),
    search: z.string().trim().max(120).optional()
  })
});

export const conversationDetailSchema = z.object({
  params: z.object({
    id: z.string().regex(objectIdRegex, "Invalid conversation id")
  }),
  query: z.object({
    page: z.coerce.number().int().min(1).max(1000).default(1),
    limit: z.coerce.number().int().min(1).max(100).default(50)
  })
});

export const listSentEmailsSchema = z.object({
  query: z.object({
    page: z.coerce.number().int().min(1).max(1000).default(1),
    limit: z.coerce.number().int().min(1).max(100).default(20),
    status: z.nativeEnum(OutboundDeliveryStatus).optional(),
    search: z.string().trim().max(120).optional()
  })
});

export const listDraftsSchema = z.object({
  query: z.object({
    page: z.coerce.number().int().min(1).max(1000).default(1),
    limit: z.coerce.number().int().min(1).max(100).default(20)
  })
});

export const composeSupportEmailSchema = z.object({
  body: z.object({
    from: z.string().trim().email().max(320),
    to: emailArraySchema.min(1, "At least one recipient is required"),
    cc: emailArraySchema.optional().default([]),
    bcc: emailArraySchema.optional().default([]),
    subject: z.string().trim().min(1, "Subject is required").max(500),
    htmlBody: z.string().max(120_000).optional(),
    textBody: z.string().max(60_000).optional(),
    draftId: z.string().regex(objectIdRegex).optional(),
    conversationId: z.string().regex(objectIdRegex).optional(),
    supportTicketId: z.string().regex(objectIdRegex).optional(),
    replyToInboundEmailId: z.string().regex(objectIdRegex).optional()
  })
});

export const replySupportEmailSchema = z.object({
  body: z.object({
    from: z.string().trim().email().max(320).optional(),
    to: emailArraySchema.optional(),
    cc: emailArraySchema.optional().default([]),
    bcc: emailArraySchema.optional().default([]),
    subject: z.string().trim().max(500).optional(),
    htmlBody: z.string().max(120_000).optional(),
    textBody: z.string().max(60_000).optional(),
    draftId: z.string().regex(objectIdRegex).optional(),
    inboundEmailId: z.string().regex(objectIdRegex).optional(),
    conversationId: z.string().regex(objectIdRegex).optional(),
    supportTicketId: z.string().regex(objectIdRegex).optional()
  }).refine(
    (data) => Boolean(data.inboundEmailId || data.conversationId || data.supportTicketId),
    { message: "Reply target (inboundEmailId, conversationId, or supportTicketId) is required" }
  )
});

export const saveDraftSchema = z.object({
  body: z.object({
    draftId: z.string().regex(objectIdRegex).optional(),
    from: z.string().trim().email().max(320).optional(),
    to: emailArraySchema.optional().default([]),
    cc: emailArraySchema.optional().default([]),
    bcc: emailArraySchema.optional().default([]),
    subject: z.string().max(500).optional().default(""),
    htmlBody: z.string().max(120_000).optional(),
    textBody: z.string().max(60_000).optional(),
    conversationId: z.string().regex(objectIdRegex).optional(),
    supportTicketId: z.string().regex(objectIdRegex).optional(),
    replyToInboundEmailId: z.string().regex(objectIdRegex).optional()
  })
});
