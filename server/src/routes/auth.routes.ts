import { Router } from "express";
import rateLimit from "express-rate-limit";
import { authController } from "../controllers/auth.controller";
import { requireAuth } from "../middleware/auth";
import { validateRequest } from "../middleware/validateRequest";
import {
  forgotPasswordSchema,
  loginSchema,
  registerSchema,
  resetPasswordSchema,
  verifyTwoFactorLoginSchema
} from "../validations/auth.validation";

const router = Router();

const twoFactorVerifyLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 10,
  standardHeaders: true,
  legacyHeaders: false,
  message: {
    success: false,
    message: "Too many two-factor verification attempts. Please try again later."
  }
});

router.post("/register", validateRequest(registerSchema), authController.register);
router.post("/login", validateRequest(loginSchema), authController.login);
router.post(
  "/2fa/verify",
  twoFactorVerifyLimiter,
  validateRequest(verifyTwoFactorLoginSchema),
  authController.verifyTwoFactorLogin
);
router.get("/google", authController.googleStart);
router.get("/google/callback", authController.googleCallback);
router.get("/github", authController.githubStart);
router.get("/github/callback", authController.githubCallback);
router.post("/refresh", authController.refresh);
router.post("/logout", authController.logout);
router.post("/logout-all", requireAuth, authController.logoutAll);
router.get("/me", requireAuth, authController.me);
router.post("/intro", requireAuth, authController.completeIntro);
router.post("/forgot-password", validateRequest(forgotPasswordSchema), authController.forgotPassword);
router.post("/reset-password", validateRequest(resetPasswordSchema), authController.resetPassword);

export default router;
