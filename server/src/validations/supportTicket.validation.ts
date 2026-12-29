import { z } from "zod";
import { TicketPriority, TicketStatus, ticketLimits } from "../models/SupportTicket";
import { InboundEmailCategory } from "../models/InboundEmail";

const id = z.string().regex(/^[a-f\d]{24}$/i, "Invalid identifier").transform((value) => value.toLowerCase());
const params = z.object({ id });
const revision = z.number().int().nonnegative().max(Number.MAX_SAFE_INTEGER);
const paging = z.object({
  page: z.coerce.number().int().min(1).max(1000).default(1),
  limit: z.coerce.number().int().min(1).max(50).default(20)
});

export const ticketListSchema = z.object({
  query: paging.extend({
    status: z.nativeEnum(TicketStatus).optional(),
    priority: z.nativeEnum(TicketPriority).optional(),
    category: z.enum([InboundEmailCategory.SUPPORT, InboundEmailCategory.FEEDBACK, InboundEmailCategory.BUG_REPORTS]).optional(),
    assignedTo: z.union([id, z.literal("unassigned")]).optional(),
    search: z.string().trim().max(120).optional()
  })
});

export const ticketIdSchema = z.object({ params });
export const ticketHistorySchema = z.object({ params, query: paging });
export const createTicketSchema = z.object({ body: z.object({ emailId: id }).strict() });
export const ticketStatusSchema = z.object({ params, body: z.object({ status: z.nativeEnum(TicketStatus), revision }).strict() });
export const ticketPrioritySchema = z.object({ params, body: z.object({ priority: z.nativeEnum(TicketPriority), revision }).strict() });
export const ticketAssignmentSchema = z.object({ params, body: z.object({ assignedTo: id.nullable(), revision }).strict() });
export const ticketNoteSchema = z.object({ params, body: z.object({ body: z.string().trim().min(1).max(ticketLimits.noteLength), revision }).strict() });
export const ticketLinkSchema = z.object({ params, body: z.object({ emailId: id, revision }).strict() });

export type TicketListInput = z.infer<typeof ticketListSchema>["query"];
