import crypto from "node:crypto";
import { Types } from "mongoose";
import type { CreateEmailOptions, CreateEmailRequestOptions, CreateEmailResponse } from "resend";
import {
  emailConfig,
  getSupportResendClient,
  resolveApprovedSupportSender,
  suggestSupportSender
} from "../config/email";
import { EMAIL_LOGO_CID, EMAIL_LOGO_FILENAME, getEmailLogoPngBuffer } from "../config/emailLogo";
import { ConversationDirection, EmailConversationModel } from "../models/EmailConversation";
import { InboundEmailCategory, InboundEmailModel } from "../models/InboundEmail";
import { OutboundDeliveryStatus, OutboundEmailModel } from "../models/OutboundEmail";
import { SupportTicketModel } from "../models/SupportTicket";
import { AppError } from "../utils/AppError";
import {
  buildReplyThreadingHeaders,
  formatReplySubject,
  generateOutboundMessageId,
  normalizeConversationSubject,
  normalizeMessageId
} from "./emailThreading.service";
import { maskEmailForLog } from "./inboundEmailSecurity.service";
import { renderSupportEmail, stripHeaderControlChars } from "./supportEmailTemplate";

const EMAIL_FORMAT_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const IDEMPOTENCY_WINDOW_MS = 24 * 60 * 60 * 1000;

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

export interface SupportEmailClientLike {
  emails: {
    send(payload: CreateEmailOptions, options?: CreateEmailRequestOptions): Promise<CreateEmailResponse>;
  };
}

export interface SupportEmailSendingOptions {
  getClient?: () => SupportEmailClientLike | null;
  timeoutMs?: number;
  maxRetries?: number;
  sleep?: (ms: number) => Promise<void>;
}

const defaultSleep = (ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms));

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

const normalizeRecipientList = (addresses?: readonly string[] | null): string[] => {
  if (!addresses?.length) return [];
  const out: string[] = [];
  const seen = new Set<string>();
  for (const raw of addresses) {
    if (/[\r\n\0]/.test(raw)) {
      throw new AppError("Invalid recipient email address", 400);
    }
    const normalized = raw.trim().toLowerCase();
    if (!normalized || !EMAIL_FORMAT_REGEX.test(normalized)) {
      throw new AppError(`Invalid recipient email address: ${raw}`, 400);
    }
    if (!seen.has(normalized)) {
      seen.add(normalized);
      out.push(normalized);
    }
  }
  return out;
};

const assertNoControlChars = (value: string, fieldName: string) => {
  if (/[\r\n\0]/.test(value)) {
    throw new AppError(`${fieldName} contains invalid control characters`, 400);
  }
};

export interface ComposeSupportEmailInput {
  adminUserId: string;
  from: string;
  to: string[];
  cc?: string[];
  bcc?: string[];
  subject: string;
  htmlBody?: string;
  textBody?: string;
  draftId?: string;
  conversationId?: string;
  supportTicketId?: string;
  replyToInboundEmailId?: string;
}

export interface SaveSupportDraftInput {
  adminUserId: string;
  draftId?: string;
  from?: string;
  to?: string[];
  cc?: string[];
  bcc?: string[];
  subject?: string;
  htmlBody?: string;
  textBody?: string;
  conversationId?: string;
  supportTicketId?: string;
  replyToInboundEmailId?: string;
}

export interface ReplySupportEmailInput {
  adminUserId: string;
  from?: string;
  to?: string[];
  cc?: string[];
  bcc?: string[];
  subject?: string;
  htmlBody?: string;
  textBody?: string;
  draftId?: string;
  inboundEmailId?: string;
  conversationId?: string;
  supportTicketId?: string;
}

export const createSupportEmailSendingService = (options: SupportEmailSendingOptions = {}) => {
  const resolveClient = options.getClient ?? (() => getSupportResendClient() as SupportEmailClientLike | null);
  const timeoutMs = options.timeoutMs ?? emailConfig.timeoutMs;
  const maxRetries = options.maxRetries ?? emailConfig.maxRetries;
  const sleep = options.sleep ?? defaultSleep;

  const dispatchOutboundDocument = async (outboundId: Types.ObjectId) => {
    const client = resolveClient();
    if (!client) {
      await OutboundEmailModel.updateOne(
        { _id: outboundId, deliveryStatus: OutboundDeliveryStatus.PENDING },
        {
          $set: {
            deliveryStatus: OutboundDeliveryStatus.FAILED,
            failureReason: "Support email sending is not configured (SUPPORT_EMAIL_RESEND_API_KEY missing)"
          }
        }
      );
      throw new AppError("Support email sending is not configured yet", 503);
    }

    // Atomically lock from pending -> sending so duplicate clicks / concurrent requests cannot double-send.
    const locked = await OutboundEmailModel.findOneAndUpdate(
      {
        _id: outboundId,
        deliveryStatus: { $in: [OutboundDeliveryStatus.PENDING, OutboundDeliveryStatus.FAILED, OutboundDeliveryStatus.UNCERTAIN_DELIVERY] }
      },
      {
        $set: { deliveryStatus: OutboundDeliveryStatus.SENDING },
        $inc: { sendAttempts: 1 },
        $unset: { failureReason: 1 }
      },
      { new: true }
    );

    if (!locked) {
      throw new AppError("This email is already being sent or has already been submitted", 409);
    }

    const sender = resolveApprovedSupportSender(locked.fromAddress);
    if (!sender) {
      await OutboundEmailModel.updateOne(
        { _id: locked._id },
        { $set: { deliveryStatus: OutboundDeliveryStatus.FAILED, failureReason: "Unapproved sender address" } }
      );
      throw new AppError("Sender address is not on the approved Upwrite allowlist", 400);
    }

    const ticketDoc = locked.supportTicketId
      ? await SupportTicketModel.findById(locked.supportTicketId).select("reference").lean()
      : null;

    const rendered = renderSupportEmail({
      senderName: sender.name,
      senderEmail: sender.email,
      subject: locked.subject,
      htmlBody: locked.sanitizedHtml,
      textBody: locked.textBody,
      ticketReference: ticketDoc?.reference
    });

    const internetMessageId = locked.internetMessageId || generateOutboundMessageId();
    const idempotencyKey = locked.idempotencyKey || `support-send:${locked.localMessageId}`;
    const idempotencyExpiresAt = locked.idempotencyExpiresAt ?? new Date(Date.now() + IDEMPOTENCY_WINDOW_MS);

    const headers: Record<string, string> = {
      "Message-ID": internetMessageId
    };
    if (locked.inReplyTo) headers["In-Reply-To"] = locked.inReplyTo;
    if (locked.references?.length) headers.References = locked.references.join(" ");

    const logoBuffer = getEmailLogoPngBuffer();
    const attachments = logoBuffer
      ? [
          {
            filename: EMAIL_LOGO_FILENAME,
            content: logoBuffer,
            contentType: "image/png",
            contentId: EMAIL_LOGO_CID
          }
        ]
      : undefined;

    const payload: CreateEmailOptions = {
      from: sender.formatted,
      to: locked.to,
      ...(locked.cc?.length ? { cc: locked.cc } : {}),
      ...(locked.bcc?.length ? { bcc: locked.bcc } : {}),
      replyTo: locked.replyTo || sender.email,
      subject: rendered.subject,
      html: rendered.html,
      text: rendered.text,
      headers,
      ...(attachments ? { attachments } : {}),
      tags: [
        { name: "category", value: "support_communication" },
        { name: "sender", value: sender.email.replace(/[^A-Za-z0-9_-]/g, "_") }
      ]
    };

    const totalAttempts = Math.max(1, maxRetries + 1);
    let lastErrorStatus = 502;
    let lastErrorMessage = "Email provider rejected the support email";
    let wasAmbiguousFailure = false;

    for (let attempt = 1; attempt <= totalAttempts; attempt += 1) {
      const controller = new AbortController();
      let timer: ReturnType<typeof setTimeout> | undefined;

      try {
        const timeoutPromise = new Promise<never>((_resolve, reject) => {
          timer = setTimeout(() => {
            controller.abort();
            const err = new Error(`Support email request timed out after ${timeoutMs}ms`);
            err.name = "AbortError";
            reject(err);
          }, timeoutMs);
        });

        const sendPromise = client.emails.send(payload, { idempotencyKey });
        const { data, error } = await Promise.race([sendPromise, timeoutPromise]);
        if (timer) clearTimeout(timer);

        if (error) {
          const transient = isTransientResendError(error.name, error.statusCode);
          lastErrorStatus = error.statusCode === 429 ? 429 : transient ? 502 : 400;
          lastErrorMessage = error.message || "Provider rejected request";

          console.error("[support-email] Resend returned error", {
            outboundId: String(locked._id),
            attempt,
            totalAttempts,
            errorName: error.name,
            statusCode: error.statusCode ?? null,
            transient
          });

          if (!transient || attempt >= totalAttempts) {
            await OutboundEmailModel.updateOne(
              { _id: locked._id },
              {
                $set: {
                  deliveryStatus: OutboundDeliveryStatus.FAILED,
                  failureReason: lastErrorMessage.slice(0, 500),
                  idempotencyKey,
                  idempotencyExpiresAt
                }
              }
            );
            throw new AppError(
              error.statusCode === 429
                ? "Support email rate limit reached. Please wait and retry."
                : "Email provider could not send this message.",
              lastErrorStatus
            );
          }

          await sleep(Math.min(1200, 300 * attempt));
          continue;
        }

        if (!data?.id) {
          wasAmbiguousFailure = true;
          throw new Error("Resend returned empty response");
        }

        const now = new Date();
        const updated = await OutboundEmailModel.findByIdAndUpdate(
          locked._id,
          {
            $set: {
              resendEmailId: data.id,
              internetMessageId,
              idempotencyKey,
              idempotencyExpiresAt,
              deliveryStatus: OutboundDeliveryStatus.ACCEPTED,
              sentAt: now
            },
            $unset: { failureReason: 1 }
          },
          { new: true }
        );

        if (locked.conversationId) {
          await EmailConversationModel.updateOne(
            { _id: locked.conversationId },
            {
              $set: {
                lastMessageAt: now,
                lastMessageDirection: ConversationDirection.OUTBOUND,
                lastMessageSnippet: locked.snippet,
                supportSenderEmail: sender.email
              },
              $inc: { messageCount: 1 }
            }
          ).catch(() => undefined);
        }

        console.info("[support-email] Support email accepted by Resend", {
          outboundId: String(locked._id),
          resendEmailId: data.id,
          from: sender.email,
          to: locked.to.map(maskEmailForLog),
          adminUserId: String(locked.sentByAdmin),
          attempts: attempt
        });

        return updated;
      } catch (err) {
        if (timer) clearTimeout(timer);
        if (err instanceof AppError) throw err;

        const transient = isTransientThrownError(err);
        wasAmbiguousFailure = wasAmbiguousFailure || transient;
        lastErrorMessage = err instanceof Error ? err.message : "Network error during email send";

        console.error("[support-email] Exception while sending support email", {
          outboundId: String(locked._id),
          attempt,
          totalAttempts,
          errorName: err instanceof Error ? err.name : "UnknownError",
          transient
        });

        if (!transient || attempt >= totalAttempts) {
          const nextStatus = wasAmbiguousFailure
            ? OutboundDeliveryStatus.UNCERTAIN_DELIVERY
            : OutboundDeliveryStatus.FAILED;
          await OutboundEmailModel.updateOne(
            { _id: locked._id },
            {
              $set: {
                deliveryStatus: nextStatus,
                failureReason: lastErrorMessage.slice(0, 500),
                idempotencyKey,
                idempotencyExpiresAt
              }
            }
          );
          throw new AppError(
            nextStatus === OutboundDeliveryStatus.UNCERTAIN_DELIVERY
              ? "Email submission timed out; delivery status is uncertain. You can safely retry from Sent."
              : "Failed to send support email. Please try again.",
            502
          );
        }

        await sleep(Math.min(1200, 300 * attempt));
      }
    }

    throw new AppError("Failed to send support email", 502);
  };

  const ensureConversationForOutbound = async (params: {
    conversationId?: string;
    supportTicketId?: string;
    senderEmail: string;
    to: string[];
    cc: string[];
    subject: string;
    snippet: string;
    category: InboundEmailCategory;
    rootMessageId: string;
  }) => {
    if (params.conversationId) {
      const existing = await EmailConversationModel.findById(params.conversationId);
      if (!existing) throw new AppError("Conversation not found", 404);
      const participants = Array.from(new Set([...params.to, ...params.cc, params.senderEmail])).slice(0, 30);
      await EmailConversationModel.updateOne(
        { _id: existing._id },
        {
          $addToSet: { participants: { $each: participants } },
          $set: { isArchived: false }
        }
      );
      return existing._id;
    }

    if (params.supportTicketId) {
      const existingByTicket = await EmailConversationModel.findOne({ supportTicketId: params.supportTicketId });
      if (existingByTicket) return existingByTicket._id;
    }

    const created = await EmailConversationModel.create({
      subject: params.subject,
      normalizedSubject: normalizeConversationSubject(params.subject),
      primaryContactEmail: params.to[0],
      primaryContactName: "",
      supportSenderEmail: params.senderEmail,
      participants: Array.from(new Set([params.senderEmail, ...params.to, ...params.cc])).slice(0, 30),
      category: params.category,
      supportTicketId: params.supportTicketId ? new Types.ObjectId(params.supportTicketId) : null,
      rootMessageId: params.rootMessageId,
      lastMessageAt: new Date(),
      lastMessageDirection: ConversationDirection.OUTBOUND,
      lastMessageSnippet: params.snippet,
      messageCount: 0,
      unreadCount: 0,
      isArchived: false
    });

    return created._id;
  };

  const composeAndSend = async (input: ComposeSupportEmailInput) => {
    const sender = resolveApprovedSupportSender(input.from);
    if (!sender) {
      throw new AppError("Selected sender address is not authorized", 400);
    }

    assertNoControlChars(input.subject, "Subject");
    const to = normalizeRecipientList(input.to);
    const cc = normalizeRecipientList(input.cc);
    const bcc = normalizeRecipientList(input.bcc);

    if (to.length === 0) throw new AppError("At least one recipient email is required", 400);
    if (to.length > 10 || cc.length > 10 || bcc.length > 10) {
      throw new AppError("Too many recipients in a single support email", 400);
    }

    const rendered = renderSupportEmail({
      senderName: sender.name,
      senderEmail: sender.email,
      subject: input.subject,
      htmlBody: input.htmlBody,
      textBody: input.textBody
    });
    const plainBody = rendered.text.split("\n\n---\n")[0]?.trim() ?? "";
    if (!plainBody) {
      throw new AppError("Email message body cannot be empty", 400);
    }

    const snippet = stripHeaderControlChars(plainBody).slice(0, 260);
    const localMessageId = crypto.randomUUID();
    const internetMessageId = generateOutboundMessageId();
    const idempotencyKey = `support-send:${localMessageId}`;
    const category = (sender.categories[0] as InboundEmailCategory | undefined) ?? InboundEmailCategory.SUPPORT;

    const conversationId = await ensureConversationForOutbound({
      conversationId: input.conversationId,
      supportTicketId: input.supportTicketId,
      senderEmail: sender.email,
      to,
      cc,
      subject: rendered.subject,
      snippet,
      category,
      rootMessageId: internetMessageId
    });

    let outboundDoc;
    if (input.draftId) {
      outboundDoc = await OutboundEmailModel.findOneAndUpdate(
        { _id: input.draftId, deliveryStatus: OutboundDeliveryStatus.DRAFT },
        {
          $set: {
            internetMessageId,
            conversationId,
            supportTicketId: input.supportTicketId ? new Types.ObjectId(input.supportTicketId) : null,
            replyToInboundEmailId: input.replyToInboundEmailId ? new Types.ObjectId(input.replyToInboundEmailId) : null,
            fromAddress: sender.email,
            fromName: sender.name,
            to,
            cc,
            bcc,
            replyTo: sender.email,
            category,
            subject: rendered.subject,
            snippet,
            textBody: plainBody,
            sanitizedHtml: rendered.sanitizedBodyHtml,
            sentByAdmin: new Types.ObjectId(input.adminUserId),
            idempotencyKey,
            idempotencyExpiresAt: new Date(Date.now() + IDEMPOTENCY_WINDOW_MS),
            deliveryStatus: OutboundDeliveryStatus.PENDING
          }
        },
        { new: true }
      );
      if (!outboundDoc) {
        throw new AppError("Draft not found or already sent", 404);
      }
    } else {
      outboundDoc = await OutboundEmailModel.create({
        localMessageId,
        internetMessageId,
        conversationId,
        supportTicketId: input.supportTicketId ? new Types.ObjectId(input.supportTicketId) : null,
        replyToInboundEmailId: input.replyToInboundEmailId ? new Types.ObjectId(input.replyToInboundEmailId) : null,
        direction: "outbound",
        fromAddress: sender.email,
        fromName: sender.name,
        to,
        cc,
        bcc,
        replyTo: sender.email,
        category,
        subject: rendered.subject,
        snippet,
        textBody: plainBody,
        sanitizedHtml: rendered.sanitizedBodyHtml,
        sentByAdmin: new Types.ObjectId(input.adminUserId),
        idempotencyKey,
        idempotencyExpiresAt: new Date(Date.now() + IDEMPOTENCY_WINDOW_MS),
        deliveryStatus: OutboundDeliveryStatus.PENDING
      });
    }

    return dispatchOutboundDocument(outboundDoc._id);
  };

  const replyToEmail = async (input: ReplySupportEmailInput) => {
    let targetConversationId = input.conversationId;
    let targetTicketId = input.supportTicketId;
    let targetInboundId = input.inboundEmailId;
    let parentMessageId: string | undefined;
    let parentReferences: string[] = [];
    let defaultTo: string[] = [];
    let defaultSubject = "";
    let defaultCategory = InboundEmailCategory.SUPPORT;
    let matchedRecipients: string[] = [];

    if (input.supportTicketId) {
      const ticket = await SupportTicketModel.findById(input.supportTicketId).lean();
      if (!ticket) throw new AppError("Support ticket not found", 404);
      targetInboundId = targetInboundId ?? String(ticket.originalEmail);
      defaultTo = [ticket.contactEmail];
      defaultSubject = formatReplySubject(ticket.subject);
      defaultCategory = ticket.category as InboundEmailCategory;
    }

    if (targetInboundId) {
      const inbound = await InboundEmailModel.findById(targetInboundId).lean();
      if (!inbound) throw new AppError("Inbound email not found", 404);
      targetConversationId = targetConversationId ?? (inbound.conversationId ? String(inbound.conversationId) : undefined);
      parentMessageId = normalizeMessageId(inbound.internetMessageId ?? inbound.threadingHeaders?.messageId);
      parentReferences = inbound.threadingHeaders?.references ?? [];
      if (!defaultTo.length) {
        defaultTo = inbound.replyTo?.length ? inbound.replyTo : [inbound.fromEmail];
      }
      if (!defaultSubject) defaultSubject = formatReplySubject(inbound.subject);
      defaultCategory = inbound.category;
      matchedRecipients = inbound.matchedRecipients ?? [];
    }

    if (targetConversationId) {
      const conv = await EmailConversationModel.findById(targetConversationId).lean();
      if (!conv) throw new AppError("Conversation not found", 404);
      if (!defaultTo.length) defaultTo = [conv.primaryContactEmail];
      if (!defaultSubject) defaultSubject = formatReplySubject(conv.subject);
      if (!targetTicketId && conv.supportTicketId) targetTicketId = String(conv.supportTicketId);
      defaultCategory = conv.category as InboundEmailCategory;

      // Also check latest message in conversation if parentMessageId wasn't resolved yet
      if (!parentMessageId) {
        const [latestInbound, latestOutbound] = await Promise.all([
          InboundEmailModel.findOne({ conversationId: conv._id })
            .sort({ receivedAt: -1 })
            .select("internetMessageId threadingHeaders")
            .lean(),
          OutboundEmailModel.findOne({
            conversationId: conv._id,
            deliveryStatus: { $ne: OutboundDeliveryStatus.DRAFT }
          })
            .sort({ createdAt: -1 })
            .select("internetMessageId references")
            .lean()
        ]);
        const latestInAt = latestInbound ? 1 : 0;
        if (latestInbound && latestInAt) {
          parentMessageId = normalizeMessageId(
            latestOutbound?.internetMessageId ?? latestInbound.internetMessageId ?? latestInbound.threadingHeaders?.messageId
          );
          parentReferences = latestOutbound?.references ?? latestInbound.threadingHeaders?.references ?? [];
        } else if (latestOutbound) {
          parentMessageId = normalizeMessageId(latestOutbound.internetMessageId);
          parentReferences = latestOutbound.references ?? [];
        }
      }
    }

    const suggestedSender = suggestSupportSender({ matchedRecipients, category: defaultCategory });
    const sender = input.from ? resolveApprovedSupportSender(input.from) : suggestedSender;
    if (!sender) {
      throw new AppError("Selected sender address is not authorized", 400);
    }

    const to = input.to?.length ? normalizeRecipientList(input.to) : normalizeRecipientList(defaultTo);
    const cc = normalizeRecipientList(input.cc);
    const bcc = normalizeRecipientList(input.bcc);
    if (!to.length) throw new AppError("Recipient email address is required", 400);

    const subject = input.subject?.trim() ? formatReplySubject(input.subject) : defaultSubject || "Re: Support";
    assertNoControlChars(subject, "Subject");

    const rendered = renderSupportEmail({
      senderName: sender.name,
      senderEmail: sender.email,
      subject,
      htmlBody: input.htmlBody,
      textBody: input.textBody
    });
    const plainBody = rendered.text.split("\n\n---\n")[0]?.trim() ?? "";
    if (!plainBody) throw new AppError("Reply message body cannot be empty", 400);

    const snippet = stripHeaderControlChars(plainBody).slice(0, 260);
    const { inReplyTo, references } = buildReplyThreadingHeaders({ parentMessageId, parentReferences });
    const localMessageId = crypto.randomUUID();
    const internetMessageId = generateOutboundMessageId();
    const idempotencyKey = `support-send:${localMessageId}`;

    const conversationId = await ensureConversationForOutbound({
      conversationId: targetConversationId,
      supportTicketId: targetTicketId,
      senderEmail: sender.email,
      to,
      cc,
      subject,
      snippet,
      category: defaultCategory,
      rootMessageId: inReplyTo ?? internetMessageId
    });

    // Ensure original inbound email is also linked to this conversation if it was imported before Phase 3
    if (targetInboundId) {
      await InboundEmailModel.updateOne(
        { _id: targetInboundId, conversationId: null },
        { $set: { conversationId } }
      ).catch(() => undefined);
    }

    let outboundDoc;
    if (input.draftId) {
      outboundDoc = await OutboundEmailModel.findOneAndUpdate(
        { _id: input.draftId, deliveryStatus: OutboundDeliveryStatus.DRAFT },
        {
          $set: {
            internetMessageId,
            conversationId,
            supportTicketId: targetTicketId ? new Types.ObjectId(targetTicketId) : null,
            replyToInboundEmailId: targetInboundId ? new Types.ObjectId(targetInboundId) : null,
            fromAddress: sender.email,
            fromName: sender.name,
            to,
            cc,
            bcc,
            replyTo: sender.email,
            category: defaultCategory,
            subject,
            snippet,
            textBody: plainBody,
            sanitizedHtml: rendered.sanitizedBodyHtml,
            inReplyTo,
            references,
            sentByAdmin: new Types.ObjectId(input.adminUserId),
            idempotencyKey,
            idempotencyExpiresAt: new Date(Date.now() + IDEMPOTENCY_WINDOW_MS),
            deliveryStatus: OutboundDeliveryStatus.PENDING
          }
        },
        { new: true }
      );
      if (!outboundDoc) throw new AppError("Draft not found or already sent", 404);
    } else {
      outboundDoc = await OutboundEmailModel.create({
        localMessageId,
        internetMessageId,
        conversationId,
        supportTicketId: targetTicketId ? new Types.ObjectId(targetTicketId) : null,
        replyToInboundEmailId: targetInboundId ? new Types.ObjectId(targetInboundId) : null,
        direction: "outbound",
        fromAddress: sender.email,
        fromName: sender.name,
        to,
        cc,
        bcc,
        replyTo: sender.email,
        category: defaultCategory,
        subject,
        snippet,
        textBody: plainBody,
        sanitizedHtml: rendered.sanitizedBodyHtml,
        inReplyTo,
        references,
        sentByAdmin: new Types.ObjectId(input.adminUserId),
        idempotencyKey,
        idempotencyExpiresAt: new Date(Date.now() + IDEMPOTENCY_WINDOW_MS),
        deliveryStatus: OutboundDeliveryStatus.PENDING
      });
    }

    return dispatchOutboundDocument(outboundDoc._id);
  };

  const retryOutbound = async (outboundId: string, adminUserId: string) => {
    const existing = await OutboundEmailModel.findById(outboundId);
    if (!existing) throw new AppError("Outbound message not found", 404);

    if (
      existing.deliveryStatus !== OutboundDeliveryStatus.FAILED &&
      existing.deliveryStatus !== OutboundDeliveryStatus.UNCERTAIN_DELIVERY
    ) {
      throw new AppError("Only failed or uncertain outbound emails can be retried", 409);
    }

    const now = new Date();
    const withinWindow = existing.idempotencyExpiresAt ? existing.idempotencyExpiresAt > now : false;

    if (!withinWindow) {
      if (existing.deliveryStatus === OutboundDeliveryStatus.UNCERTAIN_DELIVERY) {
        throw new AppError(
          "The 24-hour idempotency window has expired for this uncertain delivery. Verify in Sent or compose a new reply to avoid duplicate delivery.",
          409
        );
      }
      // Safe to issue a new idempotency key only when the previous attempt definitively failed.
      await OutboundEmailModel.updateOne(
        { _id: existing._id },
        {
          $set: {
            idempotencyKey: `support-retry:${existing.localMessageId}:${crypto.randomUUID().slice(0, 8)}`,
            idempotencyExpiresAt: new Date(Date.now() + IDEMPOTENCY_WINDOW_MS),
            sentByAdmin: new Types.ObjectId(adminUserId)
          }
        }
      );
    }

    return dispatchOutboundDocument(existing._id);
  };

  const saveDraft = async (input: SaveSupportDraftInput) => {
    const sender = input.from ? resolveApprovedSupportSender(input.from) : resolveApprovedSupportSender("support@upwrite.dev");
    if (!sender) throw new AppError("Selected sender address is not authorized", 400);

    const subject = stripHeaderControlChars(input.subject ?? "").slice(0, 500);
    const to = normalizeRecipientList(input.to);
    const cc = normalizeRecipientList(input.cc);
    const bcc = normalizeRecipientList(input.bcc);

    const rendered = renderSupportEmail({
      senderName: sender.name,
      senderEmail: sender.email,
      subject: subject || "(draft)",
      htmlBody: input.htmlBody,
      textBody: input.textBody
    });
    const plainBody = rendered.text.split("\n\n---\n")[0]?.trim() ?? "";
    const snippet = stripHeaderControlChars(plainBody).slice(0, 260);
    const category = (sender.categories[0] as InboundEmailCategory | undefined) ?? InboundEmailCategory.SUPPORT;

    if (input.draftId) {
      const updated = await OutboundEmailModel.findOneAndUpdate(
        { _id: input.draftId, deliveryStatus: OutboundDeliveryStatus.DRAFT },
        {
          $set: {
            fromAddress: sender.email,
            fromName: sender.name,
            to,
            cc,
            bcc,
            replyTo: sender.email,
            category,
            subject,
            snippet,
            textBody: plainBody,
            sanitizedHtml: rendered.sanitizedBodyHtml,
            conversationId: input.conversationId ? new Types.ObjectId(input.conversationId) : null,
            supportTicketId: input.supportTicketId ? new Types.ObjectId(input.supportTicketId) : null,
            replyToInboundEmailId: input.replyToInboundEmailId ? new Types.ObjectId(input.replyToInboundEmailId) : null,
            sentByAdmin: new Types.ObjectId(input.adminUserId)
          }
        },
        { new: true }
      ).lean();

      if (!updated) throw new AppError("Draft not found or already sent", 404);
      return updated;
    }

    return OutboundEmailModel.create({
      localMessageId: crypto.randomUUID(),
      direction: "outbound",
      fromAddress: sender.email,
      fromName: sender.name,
      to,
      cc,
      bcc,
      replyTo: sender.email,
      category,
      subject,
      snippet,
      textBody: plainBody,
      sanitizedHtml: rendered.sanitizedBodyHtml,
      conversationId: input.conversationId ? new Types.ObjectId(input.conversationId) : null,
      supportTicketId: input.supportTicketId ? new Types.ObjectId(input.supportTicketId) : null,
      replyToInboundEmailId: input.replyToInboundEmailId ? new Types.ObjectId(input.replyToInboundEmailId) : null,
      sentByAdmin: new Types.ObjectId(input.adminUserId),
      deliveryStatus: OutboundDeliveryStatus.DRAFT
    });
  };

  const discardDraft = async (draftId: string) => {
    const deleted = await OutboundEmailModel.findOneAndDelete({
      _id: draftId,
      deliveryStatus: OutboundDeliveryStatus.DRAFT
    }).lean();
    if (!deleted) throw new AppError("Draft not found or already sent", 404);
    return { deleted: true as const, id: draftId };
  };

  return {
    composeAndSend,
    replyToEmail,
    retryOutbound,
    saveDraft,
    discardDraft
  };
};

export const supportEmailSendingService = createSupportEmailSendingService();
