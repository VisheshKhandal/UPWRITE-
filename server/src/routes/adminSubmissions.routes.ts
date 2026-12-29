import { Router } from "express";
import rateLimit from "express-rate-limit";
import { env } from "../config/env";
import { studioAccess } from "../middleware/studioAccess";
import { validateRequest } from "../middleware/validateRequest";
import { adminSubmissionsController as controller } from "../controllers/adminSubmissions.controller";
import {
  listSubmissionsSchema,
  replyToSubmissionSchema,
  submissionIdParamsSchema,
  updateSubmissionBooleanSchema,
  updateSubmissionStatusSchema
} from "../validations/adminSubmissions.validation";

const router = Router();
router.use(...studioAccess);

const replyRateLimit = rateLimit({
  windowMs: 60 * 1000,
  max: env.isTest ? 500 : 20,
  standardHeaders: true,
  legacyHeaders: false,
  message: {
    success: false,
    message: "Support reply rate limit reached. Please wait a minute."
  }
});

router.get("/summary", controller.summary);
router.get("/", validateRequest(listSubmissionsSchema), controller.list);
router.get("/:id", validateRequest(submissionIdParamsSchema), controller.detail);
router.patch("/:id/status", validateRequest(updateSubmissionStatusSchema), controller.updateStatus);
router.patch("/:id/read", validateRequest(updateSubmissionBooleanSchema("isRead")), controller.markRead);
router.patch("/:id/archive", validateRequest(updateSubmissionBooleanSchema("isArchived")), controller.archive);
router.post("/:id/ticket", validateRequest(submissionIdParamsSchema), controller.createTicket);
router.post("/:id/reply", replyRateLimit, validateRequest(replyToSubmissionSchema), controller.reply);

export default router;
