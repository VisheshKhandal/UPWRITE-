import { Router, type Request } from "express";
import rateLimit from "express-rate-limit";
import { authController } from "../controllers/auth.controller";
import { requireAuth, requireAuthOrVerificationSession } from "../middleware/auth";
import { validateRequest } from "../middleware/validateRequest";
import {
  forgotPasswordSchema,
  loginSchema,
  registerSchema,
  requestEmailLoginSchema,
  resendEmailLoginSchema,
  resetPasswordSchema,
  verifyEmailLoginSchema,
  verifyEmailOtpSchema,
  verifyTwoFactorLoginSchema
} from "../validations/auth.validation";

const router = Router();

const createLimiter = (
  windowMs: number,
  max: number,
  message: string,
  keyGenerator?: (req: Request) => string
) =>
  rateLimit({
    windowMs,
    max,
    standardHeaders: true,
    legacyHeaders: false,
    ...(keyGenerator ? { keyGenerator } : {}),
    message: { success: false, message }
  });

const userOrIpKey = (req: Request) => (req.user?.id ? `user:${req.user.id}` : req.ip || "unknown");

const registerLimiter = createLimiter(
  15 * 60 * 1000,
  10,
  "Too many registration attempts. Please try again later."
);

const loginLimiter = createLimiter(
  15 * 60 * 1000,
  20,
  "Too many sign-in attempts. Please try again later."
);

const twoFactorVerifyLimiter = createLimiter(
  15 * 60 * 1000,
  10,
  "Too many two-factor verification attempts. Please try again later."
);

const otpVerifyLimiter = createLimiter(
  15 * 60 * 1000,
  10,
  "Too many verification attempts. Please try again later.",
  userOrIpKey
);

const otpResendLimiter = createLimiter(
  15 * 60 * 1000,
  6,
  "Too many verification code requests. Please wait before trying again.",
  userOrIpKey
);

const forgotPasswordLimiter = createLimiter(
  15 * 60 * 1000,
  5,
  "Too many password reset requests. Please try again later."
);

const resetPasswordLimiter = createLimiter(
  15 * 60 * 1000,
  10,
  "Too many password reset attempts. Please try again later."
);

const emailLoginRequestLimiter = createLimiter(
  15 * 60 * 1000,
  8,
  "Too many sign-in code requests. Please try again later."
);

const emailLoginVerifyLimiter = createLimiter(
  15 * 60 * 1000,
  12,
  "Too many sign-in code attempts. Please try again later."
);

router.post("/register", registerLimiter, validateRequest(registerSchema), authController.register);
router.post("/login", loginLimiter, validateRequest(loginSchema), authController.login);
router.post(
  "/email-login/request",
  emailLoginRequestLimiter,
  validateRequest(requestEmailLoginSchema),
  authController.requestEmailLogin
);
router.post(
  "/email-login/resend",
  emailLoginRequestLimiter,
  validateRequest(resendEmailLoginSchema),
  authController.resendEmailLogin
);
router.post(
  "/email-login/verify",
  emailLoginVerifyLimiter,
  validateRequest(verifyEmailLoginSchema),
  authController.verifyEmailLogin
);
router.post(
  "/2fa/verify",
  twoFactorVerifyLimiter,
  validateRequest(verifyTwoFactorLoginSchema),
  authController.verifyTwoFactorLogin
);
router.post(
  "/verify-email",
  requireAuthOrVerificationSession,
  otpVerifyLimiter,
  validateRequest(verifyEmailOtpSchema),
  authController.verifyEmail
);
router.post("/verification/resend", requireAuthOrVerificationSession, otpResendLimiter, authController.resendVerification);
router.get("/google", authController.googleStart);
router.get("/google/callback", authController.googleCallback);
router.get("/github", authController.githubStart);
router.get("/github/callback", authController.githubCallback);
router.post("/refresh", authController.refresh);
router.post("/logout", authController.logout);
router.post("/logout-all", requireAuth, authController.logoutAll);
router.get("/me", requireAuth, authController.me);
router.post("/intro", requireAuth, authController.completeIntro);
router.post(
  "/forgot-password",
  forgotPasswordLimiter,
  validateRequest(forgotPasswordSchema),
  authController.forgotPassword
);
router.post(
  "/reset-password",
  resetPasswordLimiter,
  validateRequest(resetPasswordSchema),
  authController.resetPassword
);

export default router;
