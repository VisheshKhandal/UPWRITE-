import crypto from "node:crypto";
import type { CreateEmailOptions, CreateEmailRequestOptions, CreateEmailResponse, Resend } from "resend";
import { emailConfig, getResendClient } from "../config/email";
import {
  EMAIL_LOGO_CID,
  EMAIL_LOGO_CID_SRC,
  EMAIL_LOGO_FILENAME,
  getEmailLogoPngBuffer
} from "../config/emailLogo";
import { AppError } from "../utils/AppError";
import {
  buildContactAdminNotificationEmail,
  buildContactConfirmationEmail,
  buildEmailLoginOtpEmail,
  buildPasswordChangedEmail,
  buildPasswordResetEmail,
  buildSecurityNotificationEmail,
  buildVerificationOtpEmail,
  buildWelcomeEmail,
  type SubmissionDocument
} from "./emailTemplates";

export type EmailCategory =
  | "email_verification"
  | "email_login"
  | "welcome"
  | "password_reset"
  | "password_changed"
  | "security_alert"
  | "contact_confirmation"
  | "contact_admin"
  | "dev_test";

export interface SendEmailInput {
  to: string;
  subject: string;
  html: string;
  text: string;
  category: EmailCategory;
  idempotencyKey?: string;
  replyTo?: string;
  entityRefId?: string;
  tags?: Array<{ name: string; value: string }>;
}

export interface SendEmailResult {
  id: string;
  accepted: true;
  attempts: number;
  category: EmailCategory;
}

export interface EmailClientLike {
  emails: {
    send(payload: CreateEmailOptions, options?: CreateEmailRequestOptions): Promise<CreateEmailResponse>;
  };
}

export interface EmailServiceOptions {
  getClient?: () => EmailClientLike | null;
  from?: string;
  appUrl?: string;
  timeoutMs?: number;
  maxRetries?: number;
  sleep?: (ms: number) => Promise<void>;
}

const TRANSIENT_ERROR_NAMES = new Set([
  "rate_limit_exceeded",
  "internal_server_error",
  "service_unavailable",
  "application_error",
  "concurrent_idempotent_requests"
]);

const NON_RETRYABLE_ERROR_NAMES = new Set([
  "missing_api_key",
  "invalid_api_key",
  "restricted_api_key",
  "suspended_api_key",
  "validation_error",
  "invalid_from_address",
  "invalid_parameter",
  "missing_required_field",
  "missing_required_parameter",
  "invalid_idempotency_key",
  "invalid_idempotent_request",
  "daily_quota_exceeded",
  "monthly_quota_exceeded",
  "email_above_quota"
]);

const EMAIL_FORMAT_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

const maskEmail = (email: string): string => {
  const [local, domain] = email.split("@");
  if (!local || !domain) return "***";
  const prefix = local.slice(0, Math.min(2, local.length));
  return `${prefix}***@${domain}`;
};

const defaultSleep = (ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms));

const sanitizeTagValue = (value: string) =>
  value
    .replace(/[^A-Za-z0-9_-]/g, "_")
    .slice(0, 256) || "upwrite";

const isTransientResendError = (name?: string, statusCode?: number | null): boolean => {
  if (name && NON_RETRYABLE_ERROR_NAMES.has(name)) return false;
  if (name && TRANSIENT_ERROR_NAMES.has(name)) return true;
  if (statusCode === 429) return true;
  if (typeof statusCode === "number" && statusCode >= 500) return true;
  return false;
};

const isTransientThrownError = (error: unknown): boolean => {
  if (!(error instanceof Error)) return true;
  if (error.name === "AbortError") return true;
  const msg = error.message.toLowerCase();
  return (
    msg.includes("timeout") ||
    msg.includes("aborted") ||
    msg.includes("network") ||
    msg.includes("econnreset") ||
    msg.includes("etimedout") ||
    msg.includes("enotfound") ||
    msg.includes("fetch failed")
  );
};

const mapProviderError = (name: string | undefined, statusCode: number | null | undefined, isTransient: boolean) => {
  if (name === "missing_api_key" || name === "invalid_api_key" || name === "restricted_api_key" || name === "suspended_api_key") {
    return new AppError("Email delivery service is misconfigured", 503);
  }
  if (name === "daily_quota_exceeded" || name === "monthly_quota_exceeded" || name === "email_above_quota") {
    return new AppError("Email sending quota reached. Please try again later.", 503);
  }
  if (name === "rate_limit_exceeded" || statusCode === 429) {
    return new AppError("Email service is temporarily busy. Please try again shortly.", 429);
  }
  if (name === "validation_error" || name === "invalid_parameter" || name === "invalid_from_address") {
    return new AppError("Email address could not be processed", 400);
  }
  return new AppError(
    isTransient ? "Email provider temporarily unavailable" : "Email could not be queued for delivery",
    502
  );
};

export const createEmailService = (options: EmailServiceOptions = {}) => {
  const resolveClient = options.getClient ?? (() => getResendClient() as Resend | null);
  const timeoutMs = options.timeoutMs ?? emailConfig.timeoutMs;
  const maxRetries = options.maxRetries ?? emailConfig.maxRetries;
  const sleep = options.sleep ?? defaultSleep;

  const sendEmail = async (input: SendEmailInput): Promise<SendEmailResult> => {
    const recipient = input.to.trim().toLowerCase();
    if (!EMAIL_FORMAT_REGEX.test(recipient)) {
      throw new AppError("Invalid recipient email address", 400);
    }

    const client = resolveClient();
    if (!client) {
      console.error("[email] Resend client unavailable: missing SENDING_EMAIL_RESEND_API_KEY", {
        category: input.category,
        recipient: maskEmail(recipient)
      });
      throw new AppError("Email delivery is not configured", 503);
    }

    const from = options.from ?? emailConfig.from;
    const idempotencyKey =
      input.idempotencyKey?.slice(0, 256) ??
      `${input.category}:${crypto.createHash("sha256").update(`${recipient}:${input.subject}:${Date.now()}`).digest("hex").slice(0, 24)}`;

    const headers: Record<string, string> = {};
    if (input.entityRefId) {
      headers["X-Entity-Ref-ID"] = input.entityRefId;
    }

    const usesInlineLogo = input.html.includes(EMAIL_LOGO_CID_SRC);
    const inlineLogoBuffer = usesInlineLogo ? getEmailLogoPngBuffer() : null;

    const payload: CreateEmailOptions = {
      from,
      to: [recipient],
      subject: input.subject,
      html: input.html,
      text: input.text,
      ...(inlineLogoBuffer
        ? {
            attachments: [
              {
                filename: EMAIL_LOGO_FILENAME,
                content: inlineLogoBuffer,
                contentType: "image/png",
                contentId: EMAIL_LOGO_CID
              }
            ]
          }
        : {}),
      ...(input.replyTo ? { replyTo: input.replyTo } : {}),
      ...(Object.keys(headers).length ? { headers } : {}),
      tags: [
        { name: "category", value: sanitizeTagValue(input.category) },
        ...(input.tags ?? []).map((t) => ({ name: sanitizeTagValue(t.name), value: sanitizeTagValue(t.value) }))
      ]
    };

    const totalAttempts = Math.max(1, maxRetries + 1);
    let lastError: AppError | null = null;

    for (let attempt = 1; attempt <= totalAttempts; attempt += 1) {
      const controller = new AbortController();
      let timer: ReturnType<typeof setTimeout> | undefined;

      try {
        const timeoutPromise = new Promise<never>((_resolve, reject) => {
          timer = setTimeout(() => {
            controller.abort();
            const timeoutError = new Error(`Email request timed out after ${timeoutMs}ms`);
            timeoutError.name = "AbortError";
            reject(timeoutError);
          }, timeoutMs);
        });

        const result = await Promise.race([
          client.emails.send(payload, {
            idempotencyKey,
            signal: controller.signal
          }),
          timeoutPromise
        ]);

        if (timer) clearTimeout(timer);

        if (result.error) {
          const transient = isTransientResendError(result.error.name, result.error.statusCode);
          const sanitizedMessage =
            typeof result.error.message === "string"
              ? result.error.message.replace(/re_[A-Za-z0-9_]+/g, "re_***").slice(0, 240)
              : undefined;
          console.error("[email] Resend API returned error", {
            category: input.category,
            recipient: maskEmail(recipient),
            attempt,
            totalAttempts,
            errorName: result.error.name,
            statusCode: result.error.statusCode,
            providerMessage: sanitizedMessage,
            transient
          });
          lastError = mapProviderError(result.error.name, result.error.statusCode, transient);
          if (transient && attempt < totalAttempts) {
            const backoffMs = Math.min(2000, 250 * 2 ** (attempt - 1)) + Math.floor(Math.random() * 100);
            await sleep(backoffMs);
            continue;
          }
          throw lastError;
        }

        if (!result.data?.id) {
          console.error("[email] Resend returned empty email ID", {
            category: input.category,
            recipient: maskEmail(recipient),
            attempt
          });
          throw new AppError("Email provider returned an unexpected response", 502);
        }

        console.info("[email] Accepted by Resend", {
          category: input.category,
          emailId: result.data.id,
          recipient: maskEmail(recipient),
          attempts: attempt,
          idempotencyKey
        });

        return {
          id: result.data.id,
          accepted: true,
          attempts: attempt,
          category: input.category
        };
      } catch (error) {
        if (timer) clearTimeout(timer);
        if (error instanceof AppError) {
          throw error;
        }

        const transient = isTransientThrownError(error);
        const errorName = error instanceof Error ? error.name : "UnknownError";
        console.error("[email] Resend request threw exception", {
          category: input.category,
          recipient: maskEmail(recipient),
          attempt,
          totalAttempts,
          errorName,
          transient
        });

        lastError = new AppError(
          transient ? "Email provider request timed out or failed" : "Email delivery failed",
          502
        );

        if (transient && attempt < totalAttempts) {
          const backoffMs = Math.min(2000, 250 * 2 ** (attempt - 1)) + Math.floor(Math.random() * 100);
          await sleep(backoffMs);
          continue;
        }

        throw lastError;
      }
    }

    throw lastError ?? new AppError("Email delivery failed", 502);
  };

  const appUrl = options.appUrl ?? emailConfig.appUrl;

  return {
    sendEmail,

    async sendVerificationOtp(params: {
      to: string;
      name?: string;
      otp: string;
      expiresMinutes: number;
      tokenId: string;
    }) {
      const rendered = buildVerificationOtpEmail({
        name: params.name,
        otp: params.otp,
        expiresMinutes: params.expiresMinutes
      });

      return sendEmail({
        to: params.to,
        ...rendered,
        category: "email_verification",
        idempotencyKey: `verify-otp:${params.tokenId}`,
        entityRefId: `verify-${params.tokenId}`
      });
    },

    async sendEmailLoginOtp(params: {
      to: string;
      name?: string;
      otp: string;
      expiresMinutes: number;
      tokenId: string;
      requestedAt: Date;
      device?: string;
      browser?: string;
      os?: string;
    }) {
      const rendered = buildEmailLoginOtpEmail({
        name: params.name,
        otp: params.otp,
        expiresMinutes: params.expiresMinutes,
        requestedAt: params.requestedAt,
        device: params.device,
        browser: params.browser,
        os: params.os
      });

      return sendEmail({
        to: params.to,
        ...rendered,
        category: "email_login",
        idempotencyKey: `email-login:${params.tokenId}`,
        entityRefId: `login-${params.tokenId}`
      });
    },

    async sendWelcomeEmail(params: { to: string; userId: string; name?: string; username?: string }) {
      const rendered = buildWelcomeEmail({
        name: params.name,
        username: params.username,
        appUrl
      });

      return sendEmail({
        to: params.to,
        ...rendered,
        category: "welcome",
        idempotencyKey: `welcome:${params.userId}`,
        entityRefId: `welcome-${params.userId}`
      });
    },

    async sendPasswordResetEmail(params: {
      to: string;
      name?: string;
      resetUrl: string;
      expiresMinutes: number;
      tokenId: string;
    }) {
      const rendered = buildPasswordResetEmail({
        name: params.name,
        resetUrl: params.resetUrl,
        expiresMinutes: params.expiresMinutes,
        appUrl
      });

      return sendEmail({
        to: params.to,
        ...rendered,
        category: "password_reset",
        idempotencyKey: `pwd-reset:${params.tokenId}`,
        entityRefId: `reset-${params.tokenId}`
      });
    },

    async sendPasswordChangedEmail(params: {
      to: string;
      userId: string;
      name?: string;
      changedAt: Date;
      device?: string;
      browser?: string;
      os?: string;
      ipAddress?: string;
      eventId?: string;
    }) {
      const rendered = buildPasswordChangedEmail({
        name: params.name,
        changedAt: params.changedAt,
        device: params.device,
        browser: params.browser,
        os: params.os,
        ipAddress: params.ipAddress,
        appUrl
      });

      const keySuffix = params.eventId ?? String(params.changedAt.getTime());
      return sendEmail({
        to: params.to,
        ...rendered,
        category: "password_changed",
        idempotencyKey: `pwd-changed:${params.userId}:${keySuffix}`,
        entityRefId: `pwd-changed-${keySuffix}`
      });
    },

    async sendSecurityNotificationEmail(params: {
      to: string;
      userId: string;
      eventId: string;
      name?: string;
      subject: string;
      heading: string;
      summary: string;
      occurredAt: Date;
      device?: string;
      browser?: string;
      os?: string;
      ipAddress?: string;
      details?: Array<[string, unknown]>;
      actionLabel?: string;
      actionPath?: string;
      tone?: "info" | "warning";
    }) {
      const rendered = buildSecurityNotificationEmail({
        name: params.name,
        subject: params.subject,
        heading: params.heading,
        summary: params.summary,
        occurredAt: params.occurredAt,
        device: params.device,
        browser: params.browser,
        os: params.os,
        ipAddress: params.ipAddress,
        details: params.details,
        actionLabel: params.actionLabel,
        actionPath: params.actionPath,
        tone: params.tone,
        appUrl
      });

      return sendEmail({
        to: params.to,
        ...rendered,
        category: "security_alert",
        idempotencyKey: `sec-alert:${params.userId}:${params.eventId}`,
        entityRefId: `sec-${params.eventId}`
      });
    },

    async sendContactConfirmation(submission: SubmissionDocument) {
      if (!submission.email) throw new AppError("Submission email is missing", 500);
      const rendered = buildContactConfirmationEmail(submission);
      return sendEmail({
        to: submission.email,
        ...rendered,
        category: "contact_confirmation",
        idempotencyKey: `contact-confirm:${String(submission._id)}`,
        replyTo: emailConfig.replyToEmail
      });
    },

    async sendContactAdminNotification(submission: SubmissionDocument) {
      if (!submission.email) throw new AppError("Submission email is missing", 500);
      if (!emailConfig.adminEmail) {
        throw new AppError("ADMIN_EMAIL is not configured", 503);
      }
      const rendered = buildContactAdminNotificationEmail(submission);
      return sendEmail({
        to: emailConfig.adminEmail,
        ...rendered,
        category: "contact_admin",
        idempotencyKey: `contact-admin:${String(submission._id)}`,
        replyTo: emailConfig.replyToEmail
      });
    }
  };
};

export const emailService = createEmailService();
