import { Types } from "mongoose";
import { emailConfig, SUPPORT_SENDER_IDENTITIES } from "../config/email";
import { EmailConversationModel } from "../models/EmailConversation";
import { InboundEmailCategory, InboundEmailModel } from "../models/InboundEmail";
import { OutboundDeliveryStatus, OutboundEmailModel } from "../models/OutboundEmail";
import { SupportTicketModel } from "../models/SupportTicket";
import { AppError } from "../utils/AppError";

const escapeRegex = (value: string) => value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

export const adminCommunicationsService = {
  getSenders() {
    return {
      isSupportConfigured: emailConfig.isSupportConfigured,
      senders: SUPPORT_SENDER_IDENTITIES
    };
  },

  async getSummary() {
    const [sentCount, draftsCount, failedOrUncertainCount] = await Promise.all([
      OutboundEmailModel.countDocuments({ deliveryStatus: { $ne: OutboundDeliveryStatus.DRAFT } }),
      OutboundEmailModel.countDocuments({ deliveryStatus: OutboundDeliveryStatus.DRAFT }),
      OutboundEmailModel.countDocuments({
        deliveryStatus: {
          $in: [
            OutboundDeliveryStatus.FAILED,
            OutboundDeliveryStatus.BOUNCED,
            OutboundDeliveryStatus.COMPLAINED,
            OutboundDeliveryStatus.UNCERTAIN_DELIVERY
          ]
        }
      })
    ]);

    return {
      sentTotal: sentCount,
      draftsTotal: draftsCount,
      attentionTotal: failedOrUncertainCount
    };
  },

  async listConversations(input: {
    page: number;
    limit: number;
    category?: InboundEmailCategory;
    isArchived?: boolean;
    search?: string;
  }) {
    const filter: Record<string, unknown> = {
      isArchived: typeof input.isArchived === "boolean" ? input.isArchived : false
    };
    if (input.category) filter.category = input.category;
    if (input.search) {
      const pattern = new RegExp(escapeRegex(input.search), "i");
      filter.$or = [
        { subject: pattern },
        { primaryContactEmail: pattern },
        { primaryContactName: pattern },
        { lastMessageSnippet: pattern }
      ];
    }

    const skip = (input.page - 1) * input.limit;
    const [items, total] = await Promise.all([
      EmailConversationModel.find(filter)
        .sort({ lastMessageAt: -1, _id: -1 })
        .skip(skip)
        .limit(input.limit)
        .lean(),
      EmailConversationModel.countDocuments(filter)
    ]);

    return {
      items,
      pagination: {
        page: input.page,
        limit: input.limit,
        total,
        totalPages: Math.max(1, Math.ceil(total / input.limit))
      }
    };
  },

  async getConversationDetail(conversationId: string, page = 1, limit = 50) {
    const conversation = await EmailConversationModel.findById(conversationId).lean();
    if (!conversation) {
      throw new AppError("Conversation not found", 404);
    }

    const convObjectId = new Types.ObjectId(conversationId);
    const [inboundMessages, outboundMessages, linkedTicket] = await Promise.all([
      InboundEmailModel.find({ conversationId: convObjectId })
        .select(
          "resendEmailId internetMessageId fromName fromEmail to cc replyTo matchedRecipients category subject snippet textBody sanitizedHtml attachments receivedAt isRead isArchived"
        )
        .sort({ receivedAt: 1, _id: 1 })
        .lean(),
      OutboundEmailModel.find({
        conversationId: convObjectId,
        deliveryStatus: { $ne: OutboundDeliveryStatus.DRAFT }
      })
        .select(
          "localMessageId internetMessageId resendEmailId fromAddress fromName to cc bcc replyTo subject snippet textBody sanitizedHtml deliveryStatus failureReason bounceInfo sentAt deliveredAt createdAt"
        )
        .sort({ createdAt: 1, _id: 1 })
        .lean(),
      conversation.supportTicketId
        ? SupportTicketModel.findById(conversation.supportTicketId)
            .select("reference status priority category subject")
            .lean()
        : Promise.resolve(null)
    ]);

    const combined = [
      ...inboundMessages.map((msg) => ({
        _id: String(msg._id),
        direction: "inbound" as const,
        timestamp: new Date(msg.receivedAt).toISOString(),
        fromName: msg.fromName || "",
        fromEmail: msg.fromEmail,
        to: msg.to,
        cc: msg.cc ?? [],
        subject: msg.subject,
        textBody: msg.textBody,
        sanitizedHtml: msg.sanitizedHtml,
        snippet: msg.snippet,
        attachments: msg.attachments ?? [],
        isRead: msg.isRead,
        isArchived: msg.isArchived,
        deliveryStatus: null
      })),
      ...outboundMessages.map((msg) => ({
        _id: String(msg._id),
        direction: "outbound" as const,
        timestamp: new Date(msg.sentAt ?? msg.createdAt).toISOString(),
        fromName: msg.fromName,
        fromEmail: msg.fromAddress,
        to: msg.to,
        cc: msg.cc ?? [],
        subject: msg.subject,
        textBody: msg.textBody,
        sanitizedHtml: msg.sanitizedHtml,
        snippet: msg.snippet,
        attachments: [],
        isRead: true,
        isArchived: false,
        deliveryStatus: msg.deliveryStatus,
        failureReason: msg.failureReason,
        deliveredAt: msg.deliveredAt
      }))
    ].sort((a, b) => new Date(a.timestamp).getTime() - new Date(b.timestamp).getTime());

    const total = combined.length;
    const totalPages = Math.max(1, Math.ceil(total / limit));
    const skip = (page - 1) * limit;
    const pagedMessages = combined.slice(skip, skip + limit);

    return {
      conversation,
      ticket: linkedTicket,
      messages: pagedMessages,
      pagination: { page, limit, total, totalPages }
    };
  },

  async resolveConversationForTarget(params: {
    inboundEmailId?: string;
    supportTicketId?: string;
  }) {
    if (params.inboundEmailId) {
      const inbound = await InboundEmailModel.findById(params.inboundEmailId).select("conversationId").lean();
      if (!inbound) throw new AppError("Inbound email not found", 404);
      if (!inbound.conversationId) {
        return { conversation: null, ticket: null, messages: [], pagination: { page: 1, limit: 50, total: 0, totalPages: 1 } };
      }
      return this.getConversationDetail(String(inbound.conversationId));
    }

    if (params.supportTicketId) {
      const ticket = await SupportTicketModel.findById(params.supportTicketId).select("originalEmail").lean();
      if (!ticket) throw new AppError("Support ticket not found", 404);
      const byTicket = await EmailConversationModel.findOne({ supportTicketId: params.supportTicketId }).select("_id").lean();
      if (byTicket) return this.getConversationDetail(String(byTicket._id));
      const origInbound = await InboundEmailModel.findById(ticket.originalEmail).select("conversationId").lean();
      if (origInbound?.conversationId) return this.getConversationDetail(String(origInbound.conversationId));
      return { conversation: null, ticket: null, messages: [], pagination: { page: 1, limit: 50, total: 0, totalPages: 1 } };
    }

    throw new AppError("Missing conversation target", 400);
  },

  async listSent(input: {
    page: number;
    limit: number;
    status?: OutboundDeliveryStatus;
    search?: string;
  }) {
    const filter: Record<string, unknown> = {
      deliveryStatus: input.status && input.status !== OutboundDeliveryStatus.DRAFT
        ? input.status
        : { $ne: OutboundDeliveryStatus.DRAFT }
    };

    if (input.search) {
      const pattern = new RegExp(escapeRegex(input.search), "i");
      filter.$or = [{ subject: pattern }, { to: pattern }, { fromAddress: pattern }, { snippet: pattern }];
    }

    const skip = (input.page - 1) * input.limit;
    const [items, total] = await Promise.all([
      OutboundEmailModel.find(filter)
        .select(
          "localMessageId resendEmailId conversationId supportTicketId fromAddress fromName to cc subject snippet deliveryStatus failureReason sentAt deliveredAt createdAt updatedAt"
        )
        .sort({ createdAt: -1 })
        .skip(skip)
        .limit(input.limit)
        .lean(),
      OutboundEmailModel.countDocuments(filter)
    ]);

    return {
      items,
      pagination: {
        page: input.page,
        limit: input.limit,
        total,
        totalPages: Math.max(1, Math.ceil(total / input.limit))
      }
    };
  },

  async listDrafts(page: number, limit: number) {
    const filter = { deliveryStatus: OutboundDeliveryStatus.DRAFT };
    const skip = (page - 1) * limit;
    const [items, total] = await Promise.all([
      OutboundEmailModel.find(filter)
        .select(
          "localMessageId conversationId supportTicketId replyToInboundEmailId fromAddress fromName to cc bcc subject snippet textBody sanitizedHtml updatedAt createdAt"
        )
        .sort({ updatedAt: -1 })
        .skip(skip)
        .limit(limit)
        .lean(),
      OutboundEmailModel.countDocuments(filter)
    ]);

    return {
      items,
      pagination: {
        page,
        limit,
        total,
        totalPages: Math.max(1, Math.ceil(total / limit))
      }
    };
  },

  async getMessageDeliveryStatus(id: string) {
    const msg = await OutboundEmailModel.findById(id)
      .select(
        "localMessageId internetMessageId resendEmailId conversationId supportTicketId fromAddress fromName to cc bcc subject textBody sanitizedHtml deliveryStatus deliveryEventsCount lastDeliveryEventAt lastEventCreatedAt failureReason bounceInfo sendAttempts sentAt deliveredAt createdAt updatedAt"
      )
      .lean();
    if (!msg) throw new AppError("Outbound message not found", 404);
    return msg;
  }
};
