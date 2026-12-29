import type { Request, Response } from "express";
import { asyncHandler } from "../utils/asyncHandler";
import { sendSuccess } from "../utils/apiResponse";
import { routeParam } from "../utils/request";
import { adminCommunicationsService } from "../services/adminCommunications.service";
import { supportEmailSendingService } from "../services/supportEmailSending.service";
import type { InboundEmailCategory } from "../models/InboundEmail";
import type { OutboundDeliveryStatus } from "../models/OutboundEmail";

export const adminCommunicationsController = {
  senders: asyncHandler(async (_req: Request, res: Response) => {
    return sendSuccess(res, adminCommunicationsService.getSenders(), "Approved support senders");
  }),

  summary: asyncHandler(async (_req: Request, res: Response) => {
    const summary = await adminCommunicationsService.getSummary();
    return sendSuccess(res, summary, "Communications summary");
  }),

  listConversations: asyncHandler(async (req: Request, res: Response) => {
    const query = req.query as unknown as {
      page: number;
      limit: number;
      category?: InboundEmailCategory;
      isArchived?: boolean;
      search?: string;
    };
    const result = await adminCommunicationsService.listConversations(query);
    return sendSuccess(res, result, "Conversations");
  }),

  conversationDetail: asyncHandler(async (req: Request, res: Response) => {
    const query = req.query as unknown as { page?: number; limit?: number };
    const result = await adminCommunicationsService.getConversationDetail(
      routeParam(req, "id"),
      query.page ?? 1,
      query.limit ?? 50
    );
    return sendSuccess(res, result, "Conversation detail");
  }),

  conversationByInbound: asyncHandler(async (req: Request, res: Response) => {
    const result = await adminCommunicationsService.resolveConversationForTarget({
      inboundEmailId: routeParam(req, "id")
    });
    return sendSuccess(res, result, "Conversation by inbound email");
  }),

  conversationByTicket: asyncHandler(async (req: Request, res: Response) => {
    const result = await adminCommunicationsService.resolveConversationForTarget({
      supportTicketId: routeParam(req, "id")
    });
    return sendSuccess(res, result, "Conversation by support ticket");
  }),

  listSent: asyncHandler(async (req: Request, res: Response) => {
    const query = req.query as unknown as {
      page: number;
      limit: number;
      status?: OutboundDeliveryStatus;
      search?: string;
    };
    const result = await adminCommunicationsService.listSent(query);
    return sendSuccess(res, result, "Sent messages");
  }),

  listDrafts: asyncHandler(async (req: Request, res: Response) => {
    const query = req.query as unknown as { page: number; limit: number };
    const result = await adminCommunicationsService.listDrafts(query.page, query.limit);
    return sendSuccess(res, result, "Draft messages");
  }),

  messageDetail: asyncHandler(async (req: Request, res: Response) => {
    const result = await adminCommunicationsService.getMessageDeliveryStatus(routeParam(req, "id"));
    return sendSuccess(res, result, "Outbound message details");
  }),

  compose: asyncHandler(async (req: Request, res: Response) => {
    const result = await supportEmailSendingService.composeAndSend({
      ...req.body,
      adminUserId: req.user!.id
    });
    return sendSuccess(res, result, "Support email submitted", 201);
  }),

  reply: asyncHandler(async (req: Request, res: Response) => {
    const result = await supportEmailSendingService.replyToEmail({
      ...req.body,
      adminUserId: req.user!.id
    });
    return sendSuccess(res, result, "Reply submitted", 201);
  }),

  retry: asyncHandler(async (req: Request, res: Response) => {
    const result = await supportEmailSendingService.retryOutbound(routeParam(req, "id"), req.user!.id);
    return sendSuccess(res, result, "Retry submitted", 200);
  }),

  saveDraft: asyncHandler(async (req: Request, res: Response) => {
    const result = await supportEmailSendingService.saveDraft({
      ...req.body,
      adminUserId: req.user!.id
    });
    return sendSuccess(res, result, "Draft saved", 201);
  }),

  updateDraft: asyncHandler(async (req: Request, res: Response) => {
    const result = await supportEmailSendingService.saveDraft({
      ...req.body,
      draftId: routeParam(req, "id"),
      adminUserId: req.user!.id
    });
    return sendSuccess(res, result, "Draft updated", 200);
  }),

  discardDraft: asyncHandler(async (req: Request, res: Response) => {
    const result = await supportEmailSendingService.discardDraft(routeParam(req, "id"));
    return sendSuccess(res, result, "Draft discarded", 200);
  })
};
