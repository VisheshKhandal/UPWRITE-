import { Router } from "express";
import rateLimit from "express-rate-limit";
import { webhookController } from "../controllers/webhook.controller";

const router = Router();

const resendWebhookLimiter = rateLimit({
  windowMs: 60 * 1000,
  max: 120,
  standardHeaders: true,
  legacyHeaders: false,
  message: { success: false, message: "Too many webhook deliveries" }
});

router.post("/resend", resendWebhookLimiter, webhookController.handleResendWebhook);

export default router;
