import { randomBytes } from "node:crypto";
import { Types } from "mongoose";
import { suggestSupportSender } from "../config/email";
import {
  ContactSubmissionModel,
  ContactSubmissionPriority,
  ContactSubmissionStatus,
  ContactSubmissionType
} from "../models/ContactSubmission";
import { InboundEmailCategory } from "../models/InboundEmail";
import { SupportTicketModel, TicketEvent, TicketPriority, TicketStatus } from "../models/SupportTicket";
import { AppError } from "../utils/AppError";
import { adminCommunicationsService } from "./adminCommunications.service";
import { supportEmailSendingService } from "./supportEmailSending.service";

const escapeRegex = (value: string) => value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

export const mapSubmissionTypeToStudioCategory = (type: ContactSubmissionType): InboundEmailCategory => {
  switch (type) {
    case ContactSubmissionType.BUG_REPORT:
      return InboundEmailCategory.BUG_REPORTS;
    case ContactSubmissionType.FEATURE_REQUEST:
    case ContactSubmissionType.GENERAL_FEEDBACK:
      return InboundEmailCategory.FEEDBACK;
    case ContactSubmissionType.SUPPORT_REQUEST:
      return InboundEmailCategory.SUPPORT;
    case ContactSubmissionType.CREATOR_CONTACT:
    default:
      return InboundEmailCategory.GENERAL_ENQUIRIES;
  }
};

const mapSubmissionPriorityToTicketPriority = (priority: ContactSubmissionPriority): TicketPriority => {
  switch (priority) {
    case ContactSubmissionPriority.LOW:
      return TicketPriority.LOW;
    case ContactSubmissionPriority.HIGH:
      return TicketPriority.HIGH;
    case ContactSubmissionPriority.URGENT:
      return TicketPriority.URGENT;
    default:
      return TicketPriority.NORMAL;
  }
};

const mapSubmissionTypeLabel = (type: ContactSubmissionType) => {
  switch (type) {
    case ContactSubmissionType.BUG_REPORT:
      return "Bug report";
    case ContactSubmissionType.FEATURE_REQUEST:
      return "Feature request";
    case ContactSubmissionType.GENERAL_FEEDBACK:
      return "General feedback";
    case ContactSubmissionType.SUPPORT_REQUEST:
      return "Support request";
    case ContactSubmissionType.CREATOR_CONTACT:
      return "Creator contact";
  }
};

const allocateTicketReference = () => {
  const ref = randomBytes(4).toString("hex").toUpperCase();
  return `UW-${ref.slice(0, 4)}-${ref.slice(4)}`;
};

export const adminSubmissionsService = {
  async getSummary() {
    const baseFilter = {
      deletedAt: { $exists: false },
      type: { $ne: ContactSubmissionType.CREATOR_CONTACT }
    };
    const [activeTotal, unreadTotal, archivedTotal, byType] = await Promise.all([
      ContactSubmissionModel.countDocuments({ ...baseFilter, isArchived: false }),
      ContactSubmissionModel.countDocuments({ ...baseFilter, isArchived: false, isRead: false }),
      ContactSubmissionModel.countDocuments({ ...baseFilter, isArchived: true }),
      ContactSubmissionModel.aggregate<{ _id: ContactSubmissionType; count: number; unread: number }>([
        { $match: { ...baseFilter, isArchived: false } },
        {
          $group: {
            _id: "$type",
            count: { $sum: 1 },
            unread: { $sum: { $cond: [{ $eq: ["$isRead", false] }, 1, 0] } }
          }
        }
      ])
    ]);

    const types: Record<ContactSubmissionType, { count: number; unread: number }> = {
      [ContactSubmissionType.GENERAL_FEEDBACK]: { count: 0, unread: 0 },
      [ContactSubmissionType.BUG_REPORT]: { count: 0, unread: 0 },
      [ContactSubmissionType.FEATURE_REQUEST]: { count: 0, unread: 0 },
      [ContactSubmissionType.SUPPORT_REQUEST]: { count: 0, unread: 0 },
      [ContactSubmissionType.CREATOR_CONTACT]: { count: 0, unread: 0 }
    };

    for (const row of byType) {
      if (row._id && row._id in types) {
        types[row._id] = { count: row.count, unread: row.unread };
      }
    }

    return { activeTotal, unreadTotal, archivedTotal, types };
  },

  async list(input: {
    page: number;
    limit: number;
    type?: ContactSubmissionType;
    status?: ContactSubmissionStatus;
    isRead?: boolean;
    isArchived?: boolean;
    search?: string;
  }) {
    const filter: Record<string, unknown> = {
      deletedAt: { $exists: false },
      type: input.type ?? { $ne: ContactSubmissionType.CREATOR_CONTACT },
      isArchived: typeof input.isArchived === "boolean" ? input.isArchived : false
    };
    if (input.status) filter.status = input.status;
    if (typeof input.isRead === "boolean") filter.isRead = input.isRead;
    if (input.search) {
      const pattern = new RegExp(escapeRegex(input.search), "i");
      filter.$or = [{ title: pattern }, { message: pattern }, { email: pattern }, { name: pattern }];
    }

    const skip = (input.page - 1) * input.limit;
    const [items, total] = await Promise.all([
      ContactSubmissionModel.find(filter)
        .select(
          "type status priority name email title message source isRead isArchived supportTicketId conversationId emailDelivery createdAt updatedAt"
        )
        .sort({ createdAt: -1 })
        .skip(skip)
        .limit(input.limit)
        .lean(),
      ContactSubmissionModel.countDocuments(filter)
    ]);

    return {
      items: items.map((item) => ({
        ...item,
        studioCategory: mapSubmissionTypeToStudioCategory(item.type)
      })),
      pagination: {
        page: input.page,
        limit: input.limit,
        total,
        totalPages: Math.max(1, Math.ceil(total / input.limit))
      }
    };
  },

  async detail(id: string) {
    const submission = await ContactSubmissionModel.findOne({ _id: id, deletedAt: { $exists: false } }).lean();
    if (!submission) throw new AppError("Submission not found", 404);

    const [ticket, conversation] = await Promise.all([
      submission.supportTicketId
        ? SupportTicketModel.findById(submission.supportTicketId)
            .select("reference status priority category subject")
            .lean()
        : Promise.resolve(null),
      submission.conversationId
        ? adminCommunicationsService.getConversationDetail(String(submission.conversationId)).catch(() => null)
        : Promise.resolve(null)
    ]);

    return {
      ...submission,
      studioCategory: mapSubmissionTypeToStudioCategory(submission.type),
      ticket,
      conversation
    };
  },

  async updateStatus(id: string, status: ContactSubmissionStatus) {
    const updated = await ContactSubmissionModel.findOneAndUpdate(
      { _id: id, deletedAt: { $exists: false } },
      { $set: { status } },
      { new: true }
    ).lean();
    if (!updated) throw new AppError("Submission not found", 404);
    return updated;
  },

  async markRead(id: string, isRead: boolean) {
    const updated = await ContactSubmissionModel.findOneAndUpdate(
      { _id: id, deletedAt: { $exists: false } },
      { $set: { isRead } },
      { new: true }
    ).lean();
    if (!updated) throw new AppError("Submission not found", 404);
    return updated;
  },

  async setArchived(id: string, isArchived: boolean) {
    const updated = await ContactSubmissionModel.findOneAndUpdate(
      { _id: id, deletedAt: { $exists: false } },
      { $set: { isArchived } },
      { new: true }
    ).lean();
    if (!updated) throw new AppError("Submission not found", 404);
    return updated;
  },

  async createTicketFromSubmission(id: string, adminUserId: string) {
    const submission = await ContactSubmissionModel.findOne({ _id: id, deletedAt: { $exists: false } });
    if (!submission) throw new AppError("Submission not found", 404);

    if (submission.supportTicketId) {
      const existing = await SupportTicketModel.findById(submission.supportTicketId).lean();
      if (existing) return existing;
    }

    const existingBySource = await SupportTicketModel.findOne({ sourceSubmission: submission._id }).lean();
    if (existingBySource) {
      await ContactSubmissionModel.updateOne(
        { _id: submission._id },
        { $set: { supportTicketId: existingBySource._id } }
      );
      return existingBySource;
    }

    const rawCategory = mapSubmissionTypeToStudioCategory(submission.type);
    const ticketCategory =
      rawCategory === InboundEmailCategory.GENERAL_ENQUIRIES ? InboundEmailCategory.SUPPORT : rawCategory;

    const subject =
      submission.title?.trim() || `${mapSubmissionTypeLabel(submission.type)} from ${submission.name || submission.email}`;

    const created = await SupportTicketModel.create({
      reference: allocateTicketReference(),
      subject: subject.slice(0, 500),
      originalEmail: null,
      sourceSubmission: submission._id,
      messageIds: [],
      contactName: submission.name?.slice(0, 200),
      contactEmail: submission.email || "unknown@upwrite.invalid",
      category: ticketCategory,
      status: TicketStatus.OPEN,
      priority: mapSubmissionPriorityToTicketPriority(submission.priority),
      activityCount: 1,
      activity: [
        {
          kind: TicketEvent.CREATED,
          actor: new Types.ObjectId(adminUserId),
          at: new Date()
        }
      ]
    });

    await ContactSubmissionModel.updateOne(
      { _id: submission._id },
      { $set: { supportTicketId: created._id, isRead: true } }
    );

    return created.toObject();
  },

  async replyToSubmission(
    id: string,
    adminUserId: string,
    input: { from?: string; subject?: string; htmlBody?: string; textBody?: string }
  ) {
    const submission = await ContactSubmissionModel.findOne({ _id: id, deletedAt: { $exists: false } }).lean();
    if (!submission) throw new AppError("Submission not found", 404);
    if (!submission.email) throw new AppError("Submission has no recipient email address", 400);

    const studioCategory = mapSubmissionTypeToStudioCategory(submission.type);
    const suggestedSender = suggestSupportSender({ category: studioCategory });
    const subject =
      input.subject?.trim() ||
      `Re: ${submission.title?.trim() || mapSubmissionTypeLabel(submission.type)}`;

    const sent = await supportEmailSendingService.composeAndSend({
      adminUserId,
      from: input.from || suggestedSender.email,
      to: [submission.email],
      subject,
      htmlBody: input.htmlBody,
      textBody: input.textBody,
      conversationId: submission.conversationId ? String(submission.conversationId) : undefined,
      supportTicketId: submission.supportTicketId ? String(submission.supportTicketId) : undefined
    });

    if (sent?.conversationId && !submission.conversationId) {
      await ContactSubmissionModel.updateOne(
        { _id: submission._id },
        { $set: { conversationId: sent.conversationId, isRead: true } }
      );
    }

    return sent;
  }
};
