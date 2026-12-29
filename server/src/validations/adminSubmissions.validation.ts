import { z } from "zod";
import { ContactSubmissionStatus, ContactSubmissionType } from "../models/ContactSubmission";

const objectIdRegex = /^[a-fA-F0-9]{24}$/;

const optionalBooleanQuery = z.preprocess((val) => {
  if (val === undefined || val === "") return undefined;
  if (val === "true" || val === true) return true;
  if (val === "false" || val === false) return false;
  return val;
}, z.boolean().optional());

export const submissionIdParamsSchema = z.object({
  params: z.object({
    id: z.string().regex(objectIdRegex, "Invalid submission id")
  })
});

export const listSubmissionsSchema = z.object({
  query: z.object({
    page: z.coerce.number().int().min(1).max(1000).default(1),
    limit: z.coerce.number().int().min(1).max(100).default(20),
    type: z.nativeEnum(ContactSubmissionType).optional(),
    status: z.nativeEnum(ContactSubmissionStatus).optional(),
    isRead: optionalBooleanQuery,
    isArchived: optionalBooleanQuery,
    search: z.string().trim().max(120).optional()
  })
});

export const updateSubmissionStatusSchema = z.object({
  params: z.object({
    id: z.string().regex(objectIdRegex, "Invalid submission id")
  }),
  body: z.object({
    status: z.nativeEnum(ContactSubmissionStatus)
  })
});

export const updateSubmissionBooleanSchema = (field: "isRead" | "isArchived") =>
  z.object({
    params: z.object({
      id: z.string().regex(objectIdRegex, "Invalid submission id")
    }),
    body: z.object({
      [field]: z.boolean()
    })
  });

export const replyToSubmissionSchema = z.object({
  params: z.object({
    id: z.string().regex(objectIdRegex, "Invalid submission id")
  }),
  body: z.object({
    from: z.string().trim().email().max(320).optional(),
    subject: z.string().trim().max(500).optional(),
    htmlBody: z.string().max(120_000).optional(),
    textBody: z.string().max(60_000).optional()
  })
});
