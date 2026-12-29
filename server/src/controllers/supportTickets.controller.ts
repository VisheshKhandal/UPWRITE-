import { supportTickets } from "../services/supportTickets.service";
import { asyncHandler } from "../utils/asyncHandler";
import { sendSuccess } from "../utils/apiResponse";
import { routeParam } from "../utils/request";
import type { TicketListInput } from "../validations/supportTicket.validation";

export const supportTicketsController = {
  list: asyncHandler(async (req, res) => sendSuccess(res, await supportTickets.list(req.query as unknown as TicketListInput))),
  summary: asyncHandler(async (_req, res) => sendSuccess(res, await supportTickets.summary())),
  assignees: asyncHandler(async (_req, res) => sendSuccess(res, await supportTickets.assignees())),
  byEmail: asyncHandler(async (req, res) => sendSuccess(res, await supportTickets.byEmail(routeParam(req, "id")))),
  detail: asyncHandler(async (req, res) => sendSuccess(res, await supportTickets.detail(routeParam(req, "id")))),
  create: asyncHandler(async (req, res) => {
    const { ticket, created } = await supportTickets.create(req.body.emailId, req.user!.id);
    return sendSuccess(res, ticket, created ? "Ticket created" : "Email already belongs to a ticket", created ? 201 : 200);
  }),
  status: asyncHandler(async (req, res) =>
    sendSuccess(res, await supportTickets.setStatus(routeParam(req, "id"), req.body.revision, req.body.status, req.user!.id))),
  priority: asyncHandler(async (req, res) =>
    sendSuccess(res, await supportTickets.setPriority(routeParam(req, "id"), req.body.revision, req.body.priority, req.user!.id))),
  assignment: asyncHandler(async (req, res) =>
    sendSuccess(res, await supportTickets.assign(routeParam(req, "id"), req.body.revision, req.body.assignedTo, req.user!.id))),
  notes: asyncHandler(async (req, res) =>
    sendSuccess(res, await supportTickets.notes(routeParam(req, "id"), Number(req.query.page), Number(req.query.limit)))),
  addNote: asyncHandler(async (req, res) =>
    sendSuccess(res, await supportTickets.addNote(routeParam(req, "id"), req.body.revision, req.body.body, req.user!.id), "Private note added", 201)),
  activity: asyncHandler(async (req, res) =>
    sendSuccess(res, await supportTickets.activity(routeParam(req, "id"), Number(req.query.page), Number(req.query.limit)))),
  conversation: asyncHandler(async (req, res) => sendSuccess(res, await supportTickets.conversation(routeParam(req, "id")))),
  linkEmail: asyncHandler(async (req, res) =>
    sendSuccess(res, await supportTickets.linkEmail(routeParam(req, "id"), req.body.revision, req.body.emailId, req.user!.id)))
};
