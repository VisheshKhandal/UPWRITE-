import { Router } from "express";
import rateLimit from "express-rate-limit";
import { env } from "../config/env";
import { studioAccess } from "../middleware/studioAccess";
import { validateRequest } from "../middleware/validateRequest";
import { adminCommunicationsController as controller } from "../controllers/adminCommunications.controller";
import {
  communicationIdParamsSchema,
  composeSupportEmailSchema,
  conversationDetailSchema,
  listConversationsSchema,
  listDraftsSchema,
  listSentEmailsSchema,
  replySupportEmailSchema,
  saveDraftSchema
} from "../validations/adminCommunications.validation";

const router = Router();
router.use(...studioAccess);

const sendRateLimit = rateLimit({
  windowMs: 60 * 1000,
  max: env.isTest ? 500 : 20,
  standardHeaders: true,
  legacyHeaders: false,
  message: {
    success: false,
    message: "Support email sending rate limit reached. Please wait a minute before sending more."
  }
});

router.get("/senders", controller.senders);
router.get("/summary", controller.summary);
router.get("/conversations", validateRequest(listConversationsSchema), controller.listConversations);
router.get("/conversations/:id", validateRequest(conversationDetailSchema), controller.conversationDetail);
router.get("/conversations/by-inbound/:id", validateRequest(communicationIdParamsSchema), controller.conversationByInbound);
router.get("/conversations/by-ticket/:id", validateRequest(communicationIdParamsSchema), controller.conversationByTicket);

router.get("/sent", validateRequest(listSentEmailsSchema), controller.listSent);
router.get("/messages/:id/delivery", validateRequest(communicationIdParamsSchema), controller.messageDetail);
router.post("/messages/:id/retry", sendRateLimit, validateRequest(communicationIdParamsSchema), controller.retry);

router.get("/drafts", validateRequest(listDraftsSchema), controller.listDrafts);
router.post("/drafts", validateRequest(saveDraftSchema), controller.saveDraft);
router.patch("/drafts/:id", validateRequest(communicationIdParamsSchema), validateRequest(saveDraftSchema), controller.updateDraft);
router.delete("/drafts/:id", validateRequest(communicationIdParamsSchema), controller.discardDraft);

router.post("/compose", sendRateLimit, validateRequest(composeSupportEmailSchema), controller.compose);
router.post("/reply", sendRateLimit, validateRequest(replySupportEmailSchema), controller.reply);

export default router;
