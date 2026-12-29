import type { Request, Response } from "express";
import { asyncHandler } from "../utils/asyncHandler";
import { sendSuccess } from "../utils/apiResponse";
import { routeParam } from "../utils/request";
import { adminInboundEmailsService } from "../services/adminInboundEmails.service";
import type { InboundEmailCategory } from "../models/InboundEmail";

export const adminInboundEmailsController = {
  list: asyncHandler(async (req: Request, res: Response) => {
    const query = req.query as unknown as {
      page: number;
      limit: number;
      category?: InboundEmailCategory;
      isRead?: boolean;
      isArchived?: boolean;
      search?: string;
    };
    const result = await adminInboundEmailsService.listEmails(query);
    return sendSuccess(res, result, "Inbound emails");
  }),

  summary: asyncHandler(async (_req: Request, res: Response) => {
    const summary = await adminInboundEmailsService.getSummary();
    return sendSuccess(res, summary, "Inbound email summary");
  }),

  detail: asyncHandler(async (req: Request, res: Response) => {
    const email = await adminInboundEmailsService.getEmailById(routeParam(req, "id"));
    return sendSuccess(res, email, "Inbound email details");
  }),

  markRead: asyncHandler(async (req: Request, res: Response) => {
    const updated = await adminInboundEmailsService.markRead(
      routeParam(req, "id"),
      Boolean(req.body.isRead),
      req.user!.id
    );
    return sendSuccess(res, updated, updated.isRead ? "Marked as read" : "Marked as unread");
  }),

  archive: asyncHandler(async (req: Request, res: Response) => {
    const updated = await adminInboundEmailsService.setArchived(
      routeParam(req, "id"),
      Boolean(req.body.isArchived),
      req.user!.id
    );
    return sendSuccess(res, updated, updated.isArchived ? "Archived email" : "Restored email");
  })
};
