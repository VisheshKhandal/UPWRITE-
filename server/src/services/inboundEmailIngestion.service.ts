import type { AttachmentData } from "resend";
import { z } from "zod";
import { env } from "../config/env";
import { getWebhookVerificationClient } from "../config/email";
import {
  InboundEmailModel,
  InboundEmailSource,
  InboundProcessingStatus
} from "../models/InboundEmail";
import { InboundWebhookEventModel, WebhookEventStatus } from "../models/InboundWebhookEvent";
import {
  DELIVERY_STATUS_RANK,
  OutboundDeliveryStatus,
  OutboundEmailModel
} from "../models/OutboundEmail";
import { AppError } from "../utils/AppError";
import { normalizeMessageId, resolveOrCreateConversationForInbound } from "./emailThreading.service";
import { inboundEmailReceivingService } from "./inboundEmailReceiving.service";
import {
  buildEmailSnippet,
  categorizeInboundRecipients,
  extractThreadingHeaders,
  maskEmailForLog,
  normalizeAddressList,
  parseEmailAddress,
  sanitizeInboundAttachments,
  sanitizeInboundHtml,
  sanitizeInboundText
} from "./inboundEmailSecurity.service";

const webhookEventSchema = z.object({
  type: z.string().min(1),
  created_at: z.string().optional(),
  data: z.record(z.unknown()).optional()
});

const emailReceivedDataSchema = z.object({
  email_id: z.string().min(1)
});

const deliveryEventDataSchema = z.object({
  email_id: z.string().min(1),
  message_id: z.string().optional(),
  created_at: z.string().optional(),
  bounce: z
    .object({
      type: z.string().optional(),
      subType: z.string().optional(),
      message: z.string().optional()
    })
    .optional(),
  failed: z
    .object({
      reason: z.string().optional()
    })
    .optional()
});

const DELIVERY_EVENT_TO_STATUS: Readonly<Record<string, OutboundDeliveryStatus>> = {
  "email.sent": OutboundDeliveryStatus.SENT,
  "email.delivered": OutboundDeliveryStatus.DELIVERED,
  "email.delivery_delayed": OutboundDeliveryStatus.DELIVERY_DELAYED,
  "email.bounced": OutboundDeliveryStatus.BOUNCED,
  "email.complained": OutboundDeliveryStatus.COMPLAINED,
  "email.failed": OutboundDeliveryStatus.FAILED
};

export interface WebhookVerificationHeaders {
  id: string;
  timestamp: string;
  signature: string;
}

export interface InboundIngestionDeps {
  receivingService?: Pick<
    typeof inboundEmailReceivingService,
    "getReceivedEmail" | "listReceivedAttachments"
  >;
  verifyWebhook?: (params: {
    payload: string;
    headers: WebhookVerificationHeaders;
    webhookSecret: string;
  }) => unknown;
  getWebhookSecret?: () => string | undefined;
  resolveConversation?: typeof resolveOrCreateConversationForInbound;
}

const defaultVerifyWebhook = (params: {
  payload: string;
  headers: WebhookVerificationHeaders;
  webhookSecret: string;
}) => getWebhookVerificationClient().webhooks.verify(params);

export const createInboundEmailIngestionService = (deps: InboundIngestionDeps = {}) => {
  const receiving = deps.receivingService ?? inboundEmailReceivingService;
  const verifyWebhook = deps.verifyWebhook ?? defaultVerifyWebhook;
  const resolveWebhookSecret = deps.getWebhookSecret ?? (() => env.RESEND_WEBHOOK_SECRET);
  const resolveConversation = deps.resolveConversation ?? resolveOrCreateConversationForInbound;

  const processReceivedEmailById = async (
    emailId: string,
    options: { source?: InboundEmailSource; overwriteExisting?: boolean } = {}
  ) => {
    const source = options.source ?? InboundEmailSource.WEBHOOK;
    const existing = await InboundEmailModel.findOne({ resendEmailId: emailId })
      .select("_id processingStatus")
      .lean();

    if (existing && existing.processingStatus === InboundProcessingStatus.PROCESSED && !options.overwriteExisting) {
      return { status: "skipped_duplicate" as const, emailId };
    }

    await InboundEmailModel.findOneAndUpdate(
      { resendEmailId: emailId },
      {
        $setOnInsert: {
          resendEmailId: emailId,
          fromRaw: "pending@inbound.local",
          fromEmail: "pending@inbound.local",
          receivedAt: new Date(),
          source
        },
        $set: {
          processingStatus: InboundProcessingStatus.PENDING
        },
        $inc: { processingAttempts: 1 }
      },
      { upsert: true, new: true }
    );

    try {
      const email = await receiving.getReceivedEmail(emailId);
      let attachmentDetails: AttachmentData[] = [];

      if (Array.isArray(email.attachments) && email.attachments.length > 0) {
        try {
          const listed = await receiving.listReceivedAttachments(emailId);
          attachmentDetails = Array.isArray(listed?.data) ? listed.data : [];
        } catch (attError) {
          console.warn("[inbound-email] Attachment metadata list failed; falling back to email attachment list", {
            resendEmailId: emailId,
            reason: attError instanceof Error ? attError.message : "Unknown error"
          });
        }
      }

      const sender = parseEmailAddress(email.from);
      const to = normalizeAddressList(email.to);
      const cc = normalizeAddressList(email.cc);
      const bcc = normalizeAddressList(email.bcc);
      const replyTo = normalizeAddressList(email.reply_to);
      const receivedFor = normalizeAddressList(email.received_for);

      const categorization = categorizeInboundRecipients({ to, receivedFor, cc });
      const sanitizedHtml = sanitizeInboundHtml(email.html);
      const textBody = sanitizeInboundText(email.text, sanitizedHtml);
      const snippet = buildEmailSnippet(textBody);
      const attachments = sanitizeInboundAttachments(email.attachments, attachmentDetails);
      const threadingHeaders = extractThreadingHeaders(email.headers, email.message_id);

      const parsedDate = email.created_at ? new Date(email.created_at) : new Date();
      const receivedAt = Number.isNaN(parsedDate.getTime()) ? new Date() : parsedDate;

      const updated = await InboundEmailModel.findOneAndUpdate(
        { resendEmailId: email.id },
        {
          $set: {
            internetMessageId: email.message_id?.slice(0, 500) || undefined,
            fromRaw: String(email.from ?? "").slice(0, 500) || sender.email,
            fromName: sender.name,
            fromEmail: sender.email,
            to,
            cc,
            bcc,
            replyTo,
            receivedFor,
            matchedRecipients: categorization.matchedRecipients,
            isUnknownRecipient: categorization.isUnknownRecipient,
            category: categorization.category,
            subject: (email.subject ?? "").trim().slice(0, 500) || "(no subject)",
            snippet,
            textBody,
            sanitizedHtml,
            threadingHeaders,
            attachments,
            receivedAt,
            processingStatus: InboundProcessingStatus.PROCESSED,
            processedAt: new Date()
          },
          $unset: { lastProcessingError: 1 }
        },
        { new: true, upsert: true }
      );

      if (updated?._id) {
        try {
          await resolveConversation({
            inboundEmailId: updated._id,
            fromEmail: sender.email,
            fromName: sender.name,
            to,
            cc,
            replyTo,
            matchedRecipients: categorization.matchedRecipients,
            category: categorization.category,
            subject: updated.subject,
            snippet,
            receivedAt,
            internetMessageId: email.message_id,
            inReplyTo: threadingHeaders.inReplyTo,
            references: threadingHeaders.references,
            existingConversationId: updated.conversationId
          });
        } catch (convError) {
          console.warn("[inbound-email] Conversation threading skipped/failed", {
            resendEmailId: email.id,
            reason: convError instanceof Error ? convError.message : "Unknown error"
          });
        }
      }

      console.info("[inbound-email] Stored inbound email", {
        resendEmailId: email.id,
        from: maskEmailForLog(sender.email),
        category: categorization.category,
        isUnknownRecipient: categorization.isUnknownRecipient,
        attachmentCount: attachments.length,
        source
      });

      return { status: "processed" as const, emailId: email.id, document: updated };
    } catch (error) {
      const reason = error instanceof Error ? error.message.slice(0, 500) : "Unknown processing error";
      await InboundEmailModel.updateOne(
        { resendEmailId: emailId },
        {
          $set: {
            processingStatus: InboundProcessingStatus.FAILED,
            lastProcessingError: reason
          }
        }
      ).catch(() => undefined);
      throw error;
    }
  };

  const ingestWebhook = async (params: {
    rawBody: string;
    headers: Partial<WebhookVerificationHeaders>;
  }) => {
    const webhookSecret = resolveWebhookSecret();
    if (!webhookSecret) {
      console.error("[inbound-webhook] Rejecting request: RESEND_WEBHOOK_SECRET is not configured");
      throw new AppError("Webhook verification is not configured", 503);
    }

    const svixId = params.headers.id?.trim();
    const svixTimestamp = params.headers.timestamp?.trim();
    const svixSignature = params.headers.signature?.trim();

    if (!svixId || !svixTimestamp || !svixSignature) {
      throw new AppError("Missing required webhook signature headers", 400);
    }

    let verifiedPayload: unknown;
    try {
      verifiedPayload = verifyWebhook({
        payload: params.rawBody,
        headers: {
          id: svixId,
          timestamp: svixTimestamp,
          signature: svixSignature
        },
        webhookSecret
      });
    } catch (error) {
      console.warn("[inbound-webhook] Signature verification failed", {
        svixId,
        reason: error instanceof Error ? error.message : "Invalid signature"
      });
      throw new AppError("Invalid webhook signature", 401);
    }

    const parsedEvent = webhookEventSchema.safeParse(verifiedPayload);
    if (!parsedEvent.success) {
      throw new AppError("Invalid webhook event payload", 400);
    }

    const eventType = parsedEvent.data.type;
    const eventCreatedAt = parsedEvent.data.created_at ? new Date(parsedEvent.data.created_at) : undefined;
    const validEventDate =
      eventCreatedAt && !Number.isNaN(eventCreatedAt.getTime()) ? eventCreatedAt : undefined;

    if (eventType in DELIVERY_EVENT_TO_STATUS) {
      const deliveryParsed = deliveryEventDataSchema.safeParse(parsedEvent.data.data);
      if (!deliveryParsed.success) {
        throw new AppError(`Webhook ${eventType} payload is missing email_id`, 400);
      }

      const targetStatus = DELIVERY_EVENT_TO_STATUS[eventType];
      const resendEmailId = deliveryParsed.data.email_id;
      const eventRecord = await InboundWebhookEventModel.findOneAndUpdate(
        { svixId },
        {
          $setOnInsert: {
            svixId,
            eventType,
            resendEmailId,
            eventCreatedAt: validEventDate,
            status: WebhookEventStatus.RECEIVED
          },
          $inc: { attempts: 1 }
        },
        { upsert: true, new: true }
      );

      if (eventRecord.status === WebhookEventStatus.PROCESSED) {
        return { accepted: true as const, duplicate: true as const, eventType, emailId: resendEmailId };
      }

      await InboundWebhookEventModel.updateOne(
        { _id: eventRecord._id },
        { $set: { status: WebhookEventStatus.PROCESSING } }
      );

      try {
        const outbound = await OutboundEmailModel.findOne({ resendEmailId });
        const occurredAt =
          deliveryParsed.data.created_at && !Number.isNaN(new Date(deliveryParsed.data.created_at).getTime())
            ? new Date(deliveryParsed.data.created_at)
            : validEventDate ?? new Date();

        if (outbound) {
          const currentRank = DELIVERY_STATUS_RANK[outbound.deliveryStatus] ?? 0;
          const nextRank = DELIVERY_STATUS_RANK[targetStatus] ?? 0;
          const isNewerTimestamp = !outbound.lastEventCreatedAt || occurredAt >= outbound.lastEventCreatedAt;
          const shouldAdvanceStatus =
            nextRank > currentRank ||
            (nextRank === currentRank && isNewerTimestamp) ||
            (outbound.deliveryStatus === OutboundDeliveryStatus.DELIVERY_DELAYED &&
              targetStatus === OutboundDeliveryStatus.DELIVERED);

          const setFields: Record<string, unknown> = {
            lastDeliveryEventAt: new Date()
          };
          if (isNewerTimestamp) {
            setFields.lastEventCreatedAt = occurredAt;
          }

          const providerMessageId = normalizeMessageId(deliveryParsed.data.message_id);
          if (providerMessageId && !outbound.internetMessageId) {
            setFields.internetMessageId = providerMessageId;
          }

          if (shouldAdvanceStatus) {
            setFields.deliveryStatus = targetStatus;
            if (targetStatus === OutboundDeliveryStatus.SENT && !outbound.sentAt) {
              setFields.sentAt = occurredAt;
            }
            if (targetStatus === OutboundDeliveryStatus.DELIVERED) {
              setFields.deliveredAt = occurredAt;
            }
            if (targetStatus === OutboundDeliveryStatus.BOUNCED && deliveryParsed.data.bounce) {
              setFields.bounceInfo = {
                bounceType: deliveryParsed.data.bounce.type?.slice(0, 80),
                subType: deliveryParsed.data.bounce.subType?.slice(0, 80),
                message: deliveryParsed.data.bounce.message?.slice(0, 500)
              };
              if (deliveryParsed.data.bounce.message) {
                setFields.failureReason = deliveryParsed.data.bounce.message.slice(0, 500);
              }
            }
            if (targetStatus === OutboundDeliveryStatus.FAILED && deliveryParsed.data.failed?.reason) {
              setFields.failureReason = deliveryParsed.data.failed.reason.slice(0, 500);
            }
          }

          await OutboundEmailModel.updateOne(
            { _id: outbound._id },
            { $set: setFields, $inc: { deliveryEventsCount: 1 } }
          );
        }

        await InboundWebhookEventModel.updateOne(
          { _id: eventRecord._id },
          {
            $set: {
              status: WebhookEventStatus.PROCESSED,
              processedAt: new Date()
            },
            $unset: { lastError: 1 }
          }
        );

        return {
          accepted: true as const,
          duplicate: false as const,
          eventType,
          emailId: resendEmailId,
          matchedOutbound: Boolean(outbound)
        };
      } catch (error) {
        const reason = error instanceof Error ? error.message.slice(0, 500) : "Unknown error";
        await InboundWebhookEventModel.updateOne(
          { _id: eventRecord._id },
          { $set: { status: WebhookEventStatus.FAILED, lastError: reason } }
        ).catch(() => undefined);
        throw error;
      }
    }

    if (eventType !== "email.received") {
      await InboundWebhookEventModel.findOneAndUpdate(
        { svixId },
        {
          $setOnInsert: {
            svixId,
            eventType,
            eventCreatedAt: validEventDate,
            status: WebhookEventStatus.IGNORED
          },
          $inc: { attempts: 1 }
        },
        { upsert: true, new: true }
      );
      return { accepted: true as const, ignored: true as const, eventType };
    }

    const dataParsed = emailReceivedDataSchema.safeParse(parsedEvent.data.data);
    if (!dataParsed.success) {
      throw new AppError("Webhook email.received payload is missing email_id", 400);
    }

    const resendEmailId = dataParsed.data.email_id;
    const eventRecord = await InboundWebhookEventModel.findOneAndUpdate(
      { svixId },
      {
        $setOnInsert: {
          svixId,
          eventType,
          resendEmailId,
          eventCreatedAt: validEventDate,
          status: WebhookEventStatus.RECEIVED
        },
        $inc: { attempts: 1 }
      },
      { upsert: true, new: true }
    );

    if (eventRecord.status === WebhookEventStatus.PROCESSED) {
      return { accepted: true as const, duplicate: true as const, emailId: resendEmailId };
    }

    await InboundWebhookEventModel.updateOne(
      { _id: eventRecord._id },
      { $set: { status: WebhookEventStatus.PROCESSING } }
    );

    try {
      const processed = await processReceivedEmailById(resendEmailId, {
        source: InboundEmailSource.WEBHOOK
      });

      await InboundWebhookEventModel.updateOne(
        { _id: eventRecord._id },
        {
          $set: {
            status: WebhookEventStatus.PROCESSED,
            processedAt: new Date()
          },
          $unset: { lastError: 1 }
        }
      );

      return {
        accepted: true as const,
        duplicate: processed.status === "skipped_duplicate",
        emailId: resendEmailId
      };
    } catch (error) {
      const reason = error instanceof Error ? error.message.slice(0, 500) : "Unknown error";
      await InboundWebhookEventModel.updateOne(
        { _id: eventRecord._id },
        {
          $set: {
            status: WebhookEventStatus.FAILED,
            lastError: reason
          }
        }
      ).catch(() => undefined);
      throw error;
    }
  };

  return {
    processReceivedEmailById,
    ingestWebhook
  };
};

export const inboundEmailIngestionService = createInboundEmailIngestionService();
