import { Router } from "express";
import { validateRequest } from "../middleware/validateRequest";
import { studioAccess } from "../middleware/studioAccess";
import { adminInboundEmailsController } from "../controllers/adminInboundEmails.controller";
import {
  archiveInboundEmailSchema,
  inboundEmailParamsSchema,
  listInboundEmailsSchema,
  markInboundEmailReadSchema
} from "../validations/inboundEmail.validation";

const router = Router();

router.use(...studioAccess);

router.get("/", validateRequest(listInboundEmailsSchema), adminInboundEmailsController.list);
router.get("/summary", adminInboundEmailsController.summary);
router.get("/:id", validateRequest(inboundEmailParamsSchema), adminInboundEmailsController.detail);
router.patch("/:id/read", validateRequest(markInboundEmailReadSchema), adminInboundEmailsController.markRead);
router.patch("/:id/archive", validateRequest(archiveInboundEmailSchema), adminInboundEmailsController.archive);

export default router;
