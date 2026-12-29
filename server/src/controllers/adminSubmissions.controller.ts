import type { Request, Response } from "express";
import { asyncHandler } from "../utils/asyncHandler";
import { sendSuccess } from "../utils/apiResponse";
import { routeParam } from "../utils/request";
import { adminSubmissionsService } from "../services/adminSubmissions.service";
import type { ContactSubmissionStatus, ContactSubmissionType } from "../models/ContactSubmission";

export const adminSubmissionsController = {
  summary: asyncHandler(async (_req: Request, res: Response) => {
    const summary = await adminSubmissionsService.getSummary();
    return sendSuccess(res, summary, "Submissions summary");
  }),

  list: asyncHandler(async (req: Request, res: Response) => {
    const query = req.query as unknown as {
      page: number;
      limit: number;
      type?: ContactSubmissionType;
      status?: ContactSubmissionStatus;
      isRead?: boolean;
      isArchived?: boolean;
      search?: string;
    };
    const result = await adminSubmissionsService.list(query);
    return sendSuccess(res, result, "In-app submissions");
  }),

  detail: asyncHandler(async (req: Request, res: Response) => {
    const result = await adminSubmissionsService.detail(routeParam(req, "id"));
    return sendSuccess(res, result, "Submission details");
  }),

  updateStatus: asyncHandler(async (req: Request, res: Response) => {
    const updated = await adminSubmissionsService.updateStatus(routeParam(req, "id"), req.body.status);
    return sendSuccess(res, updated, "Submission status updated");
  }),

  markRead: asyncHandler(async (req: Request, res: Response) => {
    const updated = await adminSubmissionsService.markRead(routeParam(req, "id"), Boolean(req.body.isRead));
    return sendSuccess(res, updated, updated.isRead ? "Marked as read" : "Marked as unread");
  }),

  archive: asyncHandler(async (req: Request, res: Response) => {
    const updated = await adminSubmissionsService.setArchived(routeParam(req, "id"), Boolean(req.body.isArchived));
    return sendSuccess(res, updated, updated.isArchived ? "Archived submission" : "Restored submission");
  }),

  createTicket: asyncHandler(async (req: Request, res: Response) => {
    const ticket = await adminSubmissionsService.createTicketFromSubmission(routeParam(req, "id"), req.user!.id);
    return sendSuccess(res, ticket, "Support ticket created", 201);
  }),

  reply: asyncHandler(async (req: Request, res: Response) => {
    const result = await adminSubmissionsService.replyToSubmission(routeParam(req, "id"), req.user!.id, req.body);
    return sendSuccess(res, result, "Reply submitted", 201);
  })
};
