import { Router } from "express";
import { supportTicketsController as controller } from "../controllers/supportTickets.controller";
import { studioAccess } from "../middleware/studioAccess";
import { validateRequest } from "../middleware/validateRequest";
import {
  createTicketSchema, ticketAssignmentSchema, ticketHistorySchema, ticketIdSchema,
  ticketLinkSchema, ticketListSchema, ticketNoteSchema, ticketPrioritySchema, ticketStatusSchema
} from "../validations/supportTicket.validation";

const router = Router();
router.use(...studioAccess);

router.get("/", validateRequest(ticketListSchema), controller.list);
router.post("/", validateRequest(createTicketSchema), controller.create);
router.get("/summary", controller.summary);
router.get("/assignees", controller.assignees);
router.get("/by-email/:id", validateRequest(ticketIdSchema), controller.byEmail);
router.get("/:id", validateRequest(ticketIdSchema), controller.detail);
router.patch("/:id/status", validateRequest(ticketStatusSchema), controller.status);
router.patch("/:id/priority", validateRequest(ticketPrioritySchema), controller.priority);
router.patch("/:id/assignment", validateRequest(ticketAssignmentSchema), controller.assignment);
router.get("/:id/notes", validateRequest(ticketHistorySchema), controller.notes);
router.post("/:id/notes", validateRequest(ticketNoteSchema), controller.addNote);
router.get("/:id/activity", validateRequest(ticketHistorySchema), controller.activity);
router.get("/:id/conversation", validateRequest(ticketIdSchema), controller.conversation);
router.post("/:id/conversation", validateRequest(ticketLinkSchema), controller.linkEmail);

export default router;
