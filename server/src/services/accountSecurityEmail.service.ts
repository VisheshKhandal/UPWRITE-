import bcrypt from "bcryptjs";
import { emailConfig } from "../config/email";
import { AuthTokenModel, AuthTokenPurpose } from "../models/AuthToken";
import { RefreshTokenModel } from "../models/RefreshToken";
import { SecurityEventModel, SecurityEventType } from "../models/SecurityEvent";
import { UserModel } from "../models/User";
import { AppError } from "../utils/AppError";
import {
  generateNumericOtp,
  generatePasswordResetToken,
  hashEmailLoginOtp,
  hashEmailOtp,
  hashPasswordResetToken,
  timingSafeHexEqual,
  verifyEmailLoginChallengeToken
} from "../utils/tokens";
import { emailService as defaultEmailService } from "./email.service";

export const OTP_EXPIRY_MINUTES = 15;
export const OTP_RESEND_COOLDOWN_SECONDS = 60;
export const OTP_MAX_ATTEMPTS = 5;
export const OTP_HOURLY_LIMIT = 5;
export const EMAIL_LOGIN_OTP_EXPIRY_MINUTES = 10;
export const EMAIL_LOGIN_COOLDOWN_SECONDS = 60;
export const EMAIL_LOGIN_HOURLY_LIMIT = 5;
export const EMAIL_LOGIN_MAX_ATTEMPTS = 5;
export const PASSWORD_RESET_EXPIRY_MINUTES = 30;
export const PASSWORD_RESET_COOLDOWN_SECONDS = 60;

const asOptionalString = (value: unknown): string | undefined =>
  typeof value === "string" ? value : value != null ? String(value) : undefined;

const maskEmailForLog = (email: string): string => {
  const normalized = email.trim().toLowerCase();
  const [local, domain] = normalized.split("@");
  if (!local || !domain) return "***";
  return `${local.slice(0, Math.min(2, local.length))}***@${domain}`;
};

export interface ClientContext {
  userAgent?: string;
  ipAddress?: string;
}

export const parseUserAgent = (userAgent = "Unknown") => {
  const browser =
    userAgent.match(/Edg\/[\d.]+/)?.[0].replace("/", " ") ??
    userAgent.match(/Chrome\/[\d.]+/)?.[0].replace("/", " ") ??
    userAgent.match(/Firefox\/[\d.]+/)?.[0].replace("/", " ") ??
    userAgent.match(/Safari\/[\d.]+/)?.[0].replace("/", " ") ??
    "Unknown browser";
  const os = /Windows/i.test(userAgent)
    ? "Windows"
    : /Mac OS|Macintosh/i.test(userAgent)
      ? "macOS"
      : /Android/i.test(userAgent)
        ? "Android"
        : /iPhone|iPad/i.test(userAgent)
          ? "iOS"
          : /Linux/i.test(userAgent)
            ? "Linux"
            : "Unknown OS";
  const device = /Mobile|Android|iPhone/i.test(userAgent) ? "Mobile device" : "Desktop device";
  return { browser, os, device };
};

export const recordSecurityEvent = async (
  type: SecurityEventType,
  context: ClientContext,
  userId?: unknown,
  emailOrUsername?: string,
  metadata: Record<string, unknown> = {}
) =>
  SecurityEventModel.create({
    user: userId,
    emailOrUsername,
    type,
    ...parseUserAgent(context.userAgent),
    ipAddress: context.ipAddress,
    location: context.ipAddress ? "Location unavailable" : undefined,
    metadata
  });

type AccountMailer = Pick<
  typeof defaultEmailService,
  | "sendVerificationOtp"
  | "sendEmailLoginOtp"
  | "sendWelcomeEmail"
  | "sendPasswordResetEmail"
  | "sendPasswordChangedEmail"
  | "sendSecurityNotificationEmail"
>;

export const createAccountSecurityEmailService = (
  mailer: AccountMailer = defaultEmailService,
  appUrl: string = emailConfig.appUrl
) => {
  const sendWelcomeEmailIfEligible = async (userId: string) => {
    const claimed = await UserModel.findOneAndUpdate(
      {
        _id: userId,
        emailVerified: true,
        $or: [{ welcomeEmailSentAt: { $exists: false } }, { welcomeEmailSentAt: null }],
        deletedAt: { $exists: false }
      },
      { $set: { welcomeEmailSentAt: new Date() } },
      { new: true }
    );

    if (!claimed) {
      return { sent: false, skipped: true as const };
    }

    try {
      const result = await mailer.sendWelcomeEmail({
        to: String(claimed.email),
        userId: String(claimed._id),
        name: asOptionalString(claimed.name),
        username: asOptionalString(claimed.username)
      });
      return { sent: true, skipped: false as const, emailId: result.id };
    } catch (error) {
      console.warn("[auth-email] Welcome email failed; user activation preserved", {
        userId: String(claimed._id),
        reason: error instanceof Error ? error.message : "Unknown error"
      });
      await UserModel.updateOne({ _id: claimed._id }, { $unset: { welcomeEmailSentAt: 1 } }).catch(() => undefined);
      return { sent: false, skipped: false as const };
    }
  };

  const sendVerificationOtpForUser = async (params: {
    userId: string;
    context: ClientContext;
    enforceCooldown?: boolean;
    throwOnEmailError?: boolean;
  }) => {
    const now = new Date();
    const enforceCooldown = params.enforceCooldown ?? true;
    let user: { _id: unknown; name?: unknown; email: unknown; emailVerified?: unknown } | null = null;

    if (enforceCooldown) {
      const cooldownCutoff = new Date(now.getTime() - OTP_RESEND_COOLDOWN_SECONDS * 1000);
      user = await UserModel.findOneAndUpdate(
        {
          _id: params.userId,
          deletedAt: { $exists: false },
          emailVerified: false,
          $or: [
            { lastVerificationEmailSentAt: { $exists: false } },
            { lastVerificationEmailSentAt: null },
            { lastVerificationEmailSentAt: { $lte: cooldownCutoff } }
          ]
        },
        { $set: { lastVerificationEmailSentAt: now } },
        { new: true }
      ).select("name email emailVerified lastVerificationEmailSentAt");

      if (!user) {
        const existing = await UserModel.findOne({ _id: params.userId, deletedAt: { $exists: false } }).select(
          "emailVerified lastVerificationEmailSentAt"
        );
        if (!existing) {
          console.warn("[auth-email] Verification OTP skipped: user not found", {
            userId: params.userId
          });
          throw new AppError("User not found", 404);
        }
        if (existing.emailVerified) {
          console.info("[auth-email] Verification OTP skipped: already verified", {
            userId: params.userId
          });
          throw new AppError("Your email address is already verified", 400);
        }
        const rawLastSent = existing.lastVerificationEmailSentAt;
        const lastSent =
          rawLastSent instanceof Date
            ? rawLastSent.getTime()
            : typeof rawLastSent === "string" || typeof rawLastSent === "number"
              ? new Date(rawLastSent).getTime()
              : now.getTime();
        const remainingMs = Math.max(1000, lastSent + OTP_RESEND_COOLDOWN_SECONDS * 1000 - now.getTime());
        const retryAfterSeconds = Math.ceil(remainingMs / 1000);
        console.info("[auth-email] Verification OTP throttled by cooldown", {
          userId: params.userId,
          retryAfterSeconds
        });
        throw new AppError(
          `Please wait ${retryAfterSeconds} seconds before requesting another verification code.`,
          429,
          { retryAfterSeconds }
        );
      }

      const oneHourAgo = new Date(now.getTime() - 60 * 60 * 1000);
      const sentLastHour = await AuthTokenModel.countDocuments({
        user: user._id,
        purpose: AuthTokenPurpose.EMAIL_VERIFICATION,
        createdAt: { $gte: oneHourAgo }
      });

      if (sentLastHour >= OTP_HOURLY_LIMIT) {
        await UserModel.updateOne({ _id: user._id }, { $unset: { lastVerificationEmailSentAt: 1 } }).catch(() => undefined);
        console.warn("[auth-email] Verification OTP blocked by hourly limit", {
          userId: String(user._id),
          sentLastHour
        });
        throw new AppError("Too many verification emails requested. Please try again later.", 429, {
          retryAfterSeconds: 300
        });
      }
    } else {
      user = await UserModel.findOneAndUpdate(
        { _id: params.userId, deletedAt: { $exists: false }, emailVerified: false },
        { $set: { lastVerificationEmailSentAt: now } },
        { new: true }
      ).select("name email emailVerified");

      if (!user) {
        const existing = await UserModel.findOne({ _id: params.userId, deletedAt: { $exists: false } }).select(
          "emailVerified"
        );
        if (!existing) throw new AppError("User not found", 404);
        throw new AppError("Your email address is already verified", 400);
      }
    }

    const email = String(user.email).toLowerCase();

    await AuthTokenModel.updateMany(
      {
        user: user._id,
        purpose: AuthTokenPurpose.EMAIL_VERIFICATION,
        consumedAt: { $exists: false },
        invalidatedAt: { $exists: false }
      },
      { $set: { invalidatedAt: now } }
    );

    const otp = generateNumericOtp(6);
    const tokenHash = hashEmailOtp(otp, String(user._id), email);
    const expiresAt = new Date(now.getTime() + OTP_EXPIRY_MINUTES * 60 * 1000);

    const tokenDoc = await AuthTokenModel.create({
      user: user._id,
      email,
      purpose: AuthTokenPurpose.EMAIL_VERIFICATION,
      tokenHash,
      attempts: 0,
      maxAttempts: OTP_MAX_ATTEMPTS,
      lastSentAt: now,
      expiresAt
    });

    try {
      const result = await mailer.sendVerificationOtp({
        to: email,
        name: asOptionalString(user.name),
        otp,
        expiresMinutes: OTP_EXPIRY_MINUTES,
        tokenId: String(tokenDoc._id)
      });

      await recordSecurityEvent(SecurityEventType.VERIFICATION_EMAIL_SENT, params.context, user._id, email, {
        emailId: result.id
      });

      console.info("[auth-email] Verification OTP accepted by Resend", {
        userId: String(user._id),
        recipient: maskEmailForLog(email),
        emailId: result.id,
        tokenId: String(tokenDoc._id)
      });

      return {
        sent: true,
        emailId: result.id,
        cooldownSeconds: OTP_RESEND_COOLDOWN_SECONDS,
        expiresMinutes: OTP_EXPIRY_MINUTES
      };
    } catch (error) {
      await Promise.all([
        AuthTokenModel.updateOne({ _id: tokenDoc._id }, { $set: { invalidatedAt: new Date() } }).catch(() => undefined),
        UserModel.updateOne({ _id: user._id }, { $unset: { lastVerificationEmailSentAt: 1 } }).catch(() => undefined)
      ]);

      const errorDetails = {
        userId: String(user._id),
        recipient: maskEmailForLog(email),
        statusCode: error instanceof AppError ? error.statusCode : undefined,
        reason: error instanceof Error ? error.message : "Unknown error"
      };

      if (params.throwOnEmailError ?? true) {
        console.error("[auth-email] Verification OTP email delivery failed", errorDetails);
        throw error;
      }

      console.warn("[auth-email] Initial verification email could not be sent", errorDetails);

      return {
        sent: false,
        cooldownSeconds: 0,
        expiresMinutes: OTP_EXPIRY_MINUTES
      };
    }
  };

  const ensureVerificationOtpOnLogin = async (params: { userId: string; context: ClientContext }) => {
    const now = new Date();
    const activeToken = await AuthTokenModel.findOne({
      user: params.userId,
      purpose: AuthTokenPurpose.EMAIL_VERIFICATION,
      consumedAt: { $exists: false },
      invalidatedAt: { $exists: false }
    }).sort({ createdAt: -1 });

    if (activeToken && activeToken.expiresAt > now) {
      const lastSentMs = activeToken.lastSentAt ? new Date(activeToken.lastSentAt).getTime() : 0;
      const remainingSeconds =
        lastSentMs > 0
          ? Math.max(0, Math.ceil((lastSentMs + OTP_RESEND_COOLDOWN_SECONDS * 1000 - now.getTime()) / 1000))
          : 0;
      return { sent: true, reusedExisting: true, cooldownSeconds: remainingSeconds };
    }

    try {
      const dispatched = await sendVerificationOtpForUser({
        userId: params.userId,
        context: params.context,
        enforceCooldown: true,
        throwOnEmailError: false
      });
      return {
        sent: dispatched.sent,
        reusedExisting: false,
        cooldownSeconds: dispatched.cooldownSeconds
      };
    } catch (error) {
      if (error instanceof AppError && error.statusCode === 429) {
        const retryAfter =
          typeof (error.details as { retryAfterSeconds?: unknown } | undefined)?.retryAfterSeconds === "number"
            ? Number((error.details as { retryAfterSeconds: number }).retryAfterSeconds)
            : OTP_RESEND_COOLDOWN_SECONDS;
        return { sent: false, reusedExisting: false, cooldownSeconds: retryAfter };
      }
      console.warn("[auth-email] Login verification OTP dispatch check failed", {
        userId: params.userId,
        reason: error instanceof Error ? error.message : "Unknown error"
      });
      return { sent: false, reusedExisting: false, cooldownSeconds: 0 };
    }
  };

  const verifyEmailOtpForUser = async (params: { userId: string; code: string; context: ClientContext }) => {
    const normalizedCode = params.code.replace(/\s+/g, "");
    if (!/^\d{6}$/.test(normalizedCode)) {
      throw new AppError("Enter the 6-digit verification code sent to your email.", 400);
    }

    const user = await UserModel.findOne({ _id: params.userId, deletedAt: { $exists: false } });
    if (!user) throw new AppError("User not found", 404);

    if (user.emailVerified) {
      return { user, alreadyVerified: true as const };
    }

    const email = String(user.email).toLowerCase();
    const now = new Date();

    const activeToken = await AuthTokenModel.findOne({
      user: user._id,
      email,
      purpose: AuthTokenPurpose.EMAIL_VERIFICATION,
      consumedAt: { $exists: false },
      invalidatedAt: { $exists: false }
    }).sort({ createdAt: -1 });

    if (!activeToken || activeToken.expiresAt <= now) {
      throw new AppError("This verification code has expired or is no longer valid. Request a new code.", 400);
    }

    if (activeToken.attempts >= activeToken.maxAttempts) {
      await AuthTokenModel.updateOne({ _id: activeToken._id }, { $set: { invalidatedAt: now } });
      throw new AppError("Too many incorrect attempts. Please request a new verification code.", 429);
    }

    const candidateHash = hashEmailOtp(normalizedCode, String(user._id), email);
    const matches = timingSafeHexEqual(candidateHash, activeToken.tokenHash);

    if (!matches) {
      const updated = await AuthTokenModel.findOneAndUpdate(
        {
          _id: activeToken._id,
          consumedAt: { $exists: false },
          invalidatedAt: { $exists: false },
          attempts: { $lt: activeToken.maxAttempts }
        },
        { $inc: { attempts: 1 } },
        { new: true }
      );

      if (!updated) {
        throw new AppError("Too many incorrect verification attempts. Please request a new code.", 429);
      }

      const remaining = Math.max(0, activeToken.maxAttempts - updated.attempts);

      if (remaining === 0) {
        await AuthTokenModel.updateOne({ _id: activeToken._id }, { $set: { invalidatedAt: new Date() } });
        throw new AppError("Too many incorrect verification attempts. Please request a new code.", 429);
      }

      throw new AppError(
        `Invalid verification code. ${remaining} ${remaining === 1 ? "attempt" : "attempts"} remaining.`,
        400
      );
    }

    const consumed = await AuthTokenModel.findOneAndUpdate(
      {
        _id: activeToken._id,
        consumedAt: { $exists: false },
        invalidatedAt: { $exists: false },
        expiresAt: { $gt: now },
        attempts: { $lt: activeToken.maxAttempts }
      },
      { $set: { consumedAt: now } },
      { new: true }
    );

    if (!consumed) {
      throw new AppError("This verification code has already been used or expired. Request a new code.", 400);
    }

    await AuthTokenModel.updateMany(
      {
        user: user._id,
        purpose: AuthTokenPurpose.EMAIL_VERIFICATION,
        _id: { $ne: consumed._id },
        consumedAt: { $exists: false },
        invalidatedAt: { $exists: false }
      },
      { $set: { invalidatedAt: now } }
    );

    const verifiedUser = await UserModel.findOneAndUpdate(
      { _id: user._id, deletedAt: { $exists: false } },
      { $set: { emailVerified: true, emailVerificationRequired: false, emailVerifiedAt: now } },
      { new: true }
    );

    if (!verifiedUser) throw new AppError("User not found", 404);

    await recordSecurityEvent(SecurityEventType.EMAIL_VERIFIED, params.context, verifiedUser._id, email);
    await sendWelcomeEmailIfEligible(String(verifiedUser._id));

    return { user: verifiedUser, alreadyVerified: false as const };
  };

  const requestPasswordReset = async (emailInput: string, context: ClientContext, appUrlOverride?: string) => {
    const email = emailInput.trim().toLowerCase();
    const now = new Date();
    const cooldownCutoff = new Date(now.getTime() - PASSWORD_RESET_COOLDOWN_SECONDS * 1000);

    const user = await UserModel.findOneAndUpdate(
      {
        email,
        deletedAt: { $exists: false },
        $or: [
          { lastPasswordResetEmailSentAt: { $exists: false } },
          { lastPasswordResetEmailSentAt: null },
          { lastPasswordResetEmailSentAt: { $lte: cooldownCutoff } }
        ]
      },
      { $set: { lastPasswordResetEmailSentAt: now } },
      { new: true }
    ).select("name email");

    if (!user) {
      const existing = await UserModel.findOne({ email })
        .select("_id deletedAt lastPasswordResetEmailSentAt")
        .catch(() => null);
      const reason = !existing
        ? "account_not_found"
        : existing.deletedAt
          ? "account_deleted"
          : "cooldown_active";
      console.info("[auth-email] Password reset email skipped", {
        recipient: maskEmailForLog(email),
        reason
      });
      return { accepted: true as const, dispatched: false as const };
    }

    await AuthTokenModel.updateMany(
      {
        user: user._id,
        purpose: AuthTokenPurpose.PASSWORD_RESET,
        consumedAt: { $exists: false },
        invalidatedAt: { $exists: false }
      },
      { $set: { invalidatedAt: now } }
    );

    const rawToken = generatePasswordResetToken();
    const tokenHash = hashPasswordResetToken(rawToken);
    const expiresAt = new Date(now.getTime() + PASSWORD_RESET_EXPIRY_MINUTES * 60 * 1000);

    const tokenDoc = await AuthTokenModel.create({
      user: user._id,
      email,
      purpose: AuthTokenPurpose.PASSWORD_RESET,
      tokenHash,
      attempts: 0,
      maxAttempts: 1,
      lastSentAt: now,
      expiresAt
    });

    const targetAppUrl = (appUrlOverride || appUrl).trim().replace(/\/+$/, "");
    const resetUrl = `${targetAppUrl}/reset-password?token=${encodeURIComponent(rawToken)}`;

    try {
      const sent = await mailer.sendPasswordResetEmail({
        to: email,
        name: asOptionalString(user.name),
        resetUrl,
        expiresMinutes: PASSWORD_RESET_EXPIRY_MINUTES,
        tokenId: String(tokenDoc._id)
      });

      await recordSecurityEvent(SecurityEventType.PASSWORD_RESET_REQUESTED, context, user._id, email, {
        emailId: sent.id
      });

      return { accepted: true as const, dispatched: true as const, emailId: sent.id };
    } catch (error) {
      await Promise.all([
        AuthTokenModel.updateOne({ _id: tokenDoc._id }, { $set: { invalidatedAt: new Date() } }).catch(() => undefined),
        UserModel.updateOne({ _id: user._id }, { $unset: { lastPasswordResetEmailSentAt: 1 } }).catch(() => undefined)
      ]);
      console.error("[auth-email] Password reset email failed", {
        userId: String(user._id),
        reason: error instanceof Error ? error.message : "Unknown error"
      });
      return { accepted: true as const, dispatched: false as const };
    }
  };

  const resetPasswordWithToken = async (
    params: { token: string; newPassword: string },
    context: ClientContext
  ) => {
    const tokenHash = hashPasswordResetToken(params.token);
    const now = new Date();

    const consumed = await AuthTokenModel.findOneAndUpdate(
      {
        purpose: AuthTokenPurpose.PASSWORD_RESET,
        tokenHash,
        consumedAt: { $exists: false },
        invalidatedAt: { $exists: false },
        expiresAt: { $gt: now }
      },
      { $set: { consumedAt: now } },
      { new: true }
    );

    if (!consumed) {
      throw new AppError("This password reset link is invalid or has expired. Please request a new one.", 400);
    }

    const user = await UserModel.findOne({ _id: consumed.user, deletedAt: { $exists: false } }).select("+passwordHash");
    if (!user) {
      throw new AppError("Account not found", 404);
    }

    user.passwordHash = await bcrypt.hash(params.newPassword, 12);
    await user.save();

    await AuthTokenModel.updateMany(
      {
        user: user._id,
        purpose: AuthTokenPurpose.PASSWORD_RESET,
        _id: { $ne: consumed._id },
        consumedAt: { $exists: false },
        invalidatedAt: { $exists: false }
      },
      { $set: { invalidatedAt: now } }
    );

    await RefreshTokenModel.updateMany(
      { user: user._id, revokedAt: { $exists: false } },
      { $set: { revokedAt: now } }
    );

    const event = await recordSecurityEvent(
      SecurityEventType.PASSWORD_CHANGED,
      context,
      user._id,
      String(user.email),
      { method: "password_reset" }
    );

    await sendPasswordChangedNotification({
      userId: String(user._id),
      email: String(user.email),
      name: asOptionalString(user.name),
      context,
      eventId: String(event._id),
      occurredAt: now
    });

    return { reset: true as const };
  };

  const sendPasswordChangedNotification = async (params: {
    userId: string;
    email: string;
    name?: string;
    context: ClientContext;
    eventId: string;
    occurredAt?: Date;
  }) => {
    const parsed = parseUserAgent(params.context.userAgent);
    try {
      await mailer.sendPasswordChangedEmail({
        to: params.email,
        userId: params.userId,
        name: params.name,
        changedAt: params.occurredAt ?? new Date(),
        device: parsed.device,
        browser: parsed.browser,
        os: parsed.os,
        ipAddress: params.context.ipAddress,
        eventId: params.eventId
      });
    } catch (error) {
      console.warn("[auth-email] Password changed confirmation failed", {
        userId: params.userId,
        reason: error instanceof Error ? error.message : "Unknown error"
      });
    }
  };

  const sendSecurityAlertSafe = async (params: {
    userId: string;
    email: string;
    name?: string;
    emailAlertsEnabled?: boolean;
    eventId: string;
    type:
      | SecurityEventType.TWO_FACTOR_ENABLED
      | SecurityEventType.TWO_FACTOR_DISABLED
      | SecurityEventType.NEW_DEVICE_LOGIN
      | SecurityEventType.RECOVERY_EMAIL_UPDATED;
    context: ClientContext;
    occurredAt?: Date;
    details?: Array<[string, unknown]>;
  }) => {
    if (params.emailAlertsEnabled === false) return;

    const parsed = parseUserAgent(params.context.userAgent);
    const occurredAt = params.occurredAt ?? new Date();

    const copyByType = {
      [SecurityEventType.TWO_FACTOR_ENABLED]: {
        subject: "Two-factor authentication enabled on Upwrite",
        heading: "Two-factor authentication enabled",
        summary:
          "Authenticator app two-factor protection (2FA) was enabled on your Upwrite account. Keep your backup codes stored safely offline.",
        tone: "info" as const
      },
      [SecurityEventType.TWO_FACTOR_DISABLED]: {
        subject: "Two-factor authentication disabled on Upwrite",
        heading: "Two-factor authentication disabled",
        summary:
          "Two-factor authentication (2FA) was removed from your Upwrite account. If you did not authorize this change, change your password immediately.",
        tone: "warning" as const
      },
      [SecurityEventType.NEW_DEVICE_LOGIN]: {
        subject: "New sign-in to your Upwrite account",
        heading: "New browser or device sign-in",
        summary:
          "A sign-in to your Upwrite account occurred from a browser session without a matching active refresh token. Browser updates, private windows, or cleared cookies can also trigger this notice.",
        tone: "info" as const
      },
      [SecurityEventType.RECOVERY_EMAIL_UPDATED]: {
        subject: "Recovery email updated on Upwrite",
        heading: "Account recovery email changed",
        summary:
          "The backup recovery email setting on your Upwrite account was updated.",
        tone: "warning" as const
      }
    }[params.type];

    try {
      await mailer.sendSecurityNotificationEmail({
        to: params.email,
        userId: params.userId,
        eventId: params.eventId,
        name: params.name,
        subject: copyByType.subject,
        heading: copyByType.heading,
        summary: copyByType.summary,
        occurredAt,
        device: parsed.device,
        browser: parsed.browser,
        os: parsed.os,
        ipAddress: params.context.ipAddress,
        details: params.details,
        tone: copyByType.tone
      });
    } catch (error) {
      console.warn("[auth-email] Security notification failed", {
        userId: params.userId,
        type: params.type,
        reason: error instanceof Error ? error.message : "Unknown error"
      });
    }
  };

  const requestEmailLoginOtp = async (emailInput: string, context: ClientContext) => {
    const email = emailInput.trim().toLowerCase();
    const now = new Date();
    const cooldownCutoff = new Date(now.getTime() - EMAIL_LOGIN_COOLDOWN_SECONDS * 1000);

    // Passwordless login eligibility: active (not deleted, not suspended) and verified email only.
    const user = await UserModel.findOneAndUpdate(
      {
        email,
        deletedAt: { $exists: false },
        suspendedAt: { $exists: false },
        emailVerified: true,
        $or: [
          { lastEmailLoginSentAt: { $exists: false } },
          { lastEmailLoginSentAt: null },
          { lastEmailLoginSentAt: { $lte: cooldownCutoff } }
        ]
      },
      { $set: { lastEmailLoginSentAt: now } },
      { new: true }
    ).select("name email emailVerified");

    if (!user) {
      const existing = await UserModel.findOne({ email })
        .select("_id deletedAt suspendedAt emailVerified lastEmailLoginSentAt")
        .catch(() => null);
      const reason = !existing
        ? "account_not_found"
        : existing.deletedAt
          ? "account_deleted"
          : existing.suspendedAt
            ? "account_suspended"
            : !existing.emailVerified
              ? "email_unverified"
              : "cooldown_active";
      console.info("[auth-email] Passwordless login OTP skipped", {
        recipient: maskEmailForLog(email),
        userId: existing ? String(existing._id) : undefined,
        reason
      });
      return { accepted: true as const, dispatched: false as const };
    }

    const oneHourAgo = new Date(now.getTime() - 60 * 60 * 1000);
    const sentLastHour = await AuthTokenModel.countDocuments({
      user: user._id,
      purpose: AuthTokenPurpose.EMAIL_LOGIN,
      createdAt: { $gte: oneHourAgo }
    });

    if (sentLastHour >= EMAIL_LOGIN_HOURLY_LIMIT) {
      console.warn("[auth-email] Passwordless login OTP blocked: hourly limit reached", {
        userId: String(user._id),
        recipient: maskEmailForLog(email),
        sentLastHour
      });
      return { accepted: true as const, dispatched: false as const };
    }

    await AuthTokenModel.updateMany(
      {
        user: user._id,
        purpose: AuthTokenPurpose.EMAIL_LOGIN,
        consumedAt: { $exists: false },
        invalidatedAt: { $exists: false }
      },
      { $set: { invalidatedAt: now } }
    );

    const otp = generateNumericOtp(6);
    const tokenHash = hashEmailLoginOtp(otp, String(user._id), email);
    const expiresAt = new Date(now.getTime() + EMAIL_LOGIN_OTP_EXPIRY_MINUTES * 60 * 1000);

    const tokenDoc = await AuthTokenModel.create({
      user: user._id,
      email,
      purpose: AuthTokenPurpose.EMAIL_LOGIN,
      tokenHash,
      attempts: 0,
      maxAttempts: EMAIL_LOGIN_MAX_ATTEMPTS,
      lastSentAt: now,
      expiresAt
    });

    const parsedUa = parseUserAgent(context.userAgent);

    try {
      const sent = await mailer.sendEmailLoginOtp({
        to: email,
        name: asOptionalString(user.name),
        otp,
        expiresMinutes: EMAIL_LOGIN_OTP_EXPIRY_MINUTES,
        tokenId: String(tokenDoc._id),
        requestedAt: now,
        device: parsedUa.device,
        browser: parsedUa.browser,
        os: parsedUa.os
      });

      await recordSecurityEvent(SecurityEventType.EMAIL_LOGIN_OTP_SENT, context, user._id, email, {
        emailId: sent.id
      });

      console.info("[auth-email] Passwordless login OTP accepted by Resend", {
        userId: String(user._id),
        recipient: maskEmailForLog(email),
        emailId: sent.id,
        tokenId: String(tokenDoc._id)
      });

      return { accepted: true as const, dispatched: true as const, emailId: sent.id };
    } catch (error) {
      await Promise.all([
        AuthTokenModel.updateOne({ _id: tokenDoc._id }, { $set: { invalidatedAt: new Date() } }).catch(() => undefined),
        UserModel.updateOne({ _id: user._id }, { $unset: { lastEmailLoginSentAt: 1 } }).catch(() => undefined)
      ]);
      console.error("[auth-email] Passwordless login OTP email failed", {
        userId: String(user._id),
        recipient: maskEmailForLog(email),
        statusCode: error instanceof AppError ? error.statusCode : undefined,
        reason: error instanceof Error ? error.message : "Unknown error"
      });
      return { accepted: true as const, dispatched: false as const };
    }
  };

  const verifyEmailLoginOtp = async (
    params: { challengeToken: string; code: string },
    context: ClientContext
  ) => {
    let challenge: ReturnType<typeof verifyEmailLoginChallengeToken>;
    try {
      challenge = verifyEmailLoginChallengeToken(params.challengeToken);
    } catch {
      throw new AppError("Your sign-in session expired. Please request a new code.", 401);
    }

    const normalizedCode = params.code.replace(/\s+/g, "");
    if (!/^\d{6}$/.test(normalizedCode)) {
      throw new AppError("Enter the 6-digit sign-in code sent to your email.", 400);
    }

    const email = challenge.email.toLowerCase();
    const user = await UserModel.findOne({
      email,
      deletedAt: { $exists: false },
      suspendedAt: { $exists: false }
    }).select("+securitySettings.twoFactorSecret +securitySettings.backupCodes");

    if (!user || !user.emailVerified) {
      throw new AppError("This sign-in code is invalid or has expired. Request a new code.", 400);
    }

    const now = new Date();
    const activeToken = await AuthTokenModel.findOne({
      user: user._id,
      email,
      purpose: AuthTokenPurpose.EMAIL_LOGIN,
      consumedAt: { $exists: false },
      invalidatedAt: { $exists: false }
    }).sort({ createdAt: -1 });

    if (!activeToken || activeToken.expiresAt <= now) {
      throw new AppError("This sign-in code is invalid or has expired. Request a new code.", 400);
    }

    if (activeToken.attempts >= activeToken.maxAttempts) {
      await AuthTokenModel.updateOne({ _id: activeToken._id }, { $set: { invalidatedAt: now } });
      throw new AppError("Too many incorrect attempts. Please request a new sign-in code.", 429);
    }

    const candidateHash = hashEmailLoginOtp(normalizedCode, String(user._id), email);
    const matches = timingSafeHexEqual(candidateHash, activeToken.tokenHash);

    if (!matches) {
      const updated = await AuthTokenModel.findOneAndUpdate(
        {
          _id: activeToken._id,
          consumedAt: { $exists: false },
          invalidatedAt: { $exists: false },
          attempts: { $lt: activeToken.maxAttempts }
        },
        { $inc: { attempts: 1 } },
        { new: true }
      );

      await recordSecurityEvent(SecurityEventType.LOGIN_FAILED, context, user._id, email, { method: "email_otp" });

      if (!updated) {
        throw new AppError("Too many incorrect attempts. Please request a new sign-in code.", 429);
      }

      const remaining = Math.max(0, activeToken.maxAttempts - updated.attempts);
      if (remaining === 0) {
        await AuthTokenModel.updateOne({ _id: activeToken._id }, { $set: { invalidatedAt: new Date() } });
        throw new AppError("Too many incorrect sign-in attempts. Please request a new code.", 429);
      }

      throw new AppError(
        `Invalid sign-in code. ${remaining} ${remaining === 1 ? "attempt" : "attempts"} remaining.`,
        400
      );
    }

    const consumed = await AuthTokenModel.findOneAndUpdate(
      {
        _id: activeToken._id,
        consumedAt: { $exists: false },
        invalidatedAt: { $exists: false },
        expiresAt: { $gt: now },
        attempts: { $lt: activeToken.maxAttempts }
      },
      { $set: { consumedAt: now } },
      { new: true }
    );

    if (!consumed) {
      throw new AppError("This sign-in code has already been used or expired. Request a new code.", 400);
    }

    await AuthTokenModel.updateMany(
      {
        user: user._id,
        purpose: AuthTokenPurpose.EMAIL_LOGIN,
        _id: { $ne: consumed._id },
        consumedAt: { $exists: false },
        invalidatedAt: { $exists: false }
      },
      { $set: { invalidatedAt: now } }
    );

    return { user };
  };

  return {
    sendWelcomeEmailIfEligible,
    sendVerificationOtpForUser,
    ensureVerificationOtpOnLogin,
    verifyEmailOtpForUser,
    requestEmailLoginOtp,
    verifyEmailLoginOtp,
    requestPasswordReset,
    resetPasswordWithToken,
    sendPasswordChangedNotification,
    sendSecurityAlertSafe
  };
};

export const accountSecurityEmailService = createAccountSecurityEmailService();
