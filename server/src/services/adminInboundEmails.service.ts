import { Types } from "mongoose";
import { InboundEmailCategory, InboundEmailModel, InboundProcessingStatus } from "../models/InboundEmail";
import { AppError } from "../utils/AppError";

const listFields =
  "fromName fromEmail to category subject snippet attachments.safeFilename attachments.contentType attachments.size receivedAt isRead isArchived";
const detailFields = `${listFields} textBody receivedFor`;

const escapeRegex = (value: string) => value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

export interface ListInboundEmailsInput {
  page: number;
  limit: number;
  category?: InboundEmailCategory;
  isRead?: boolean;
  isArchived?: boolean;
  search?: string;
}

export const adminInboundEmailsService = {
  async listEmails(input: ListInboundEmailsInput) {
    const filter: Record<string, unknown> = {};

    if (input.category) filter.category = input.category;
    if (typeof input.isRead === "boolean") filter.isRead = input.isRead;
    if (typeof input.isArchived === "boolean") {
      filter.isArchived = input.isArchived;
    } else {
      filter.isArchived = false;
    }

    if (input.search) {
      const safePattern = new RegExp(escapeRegex(input.search), "i");
      filter.$or = [
        { subject: safePattern },
        { fromEmail: safePattern },
        { fromName: safePattern },
        { snippet: safePattern }
      ];
    }

    const skip = (input.page - 1) * input.limit;

    const [items, total] = await Promise.all([
      InboundEmailModel.find(filter)
        .select(listFields)
        .sort({ receivedAt: -1, _id: -1 })
        .skip(skip)
        .limit(input.limit)
        .lean(),
      InboundEmailModel.countDocuments(filter)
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

  async getEmailById(id: string) {
    const doc = await InboundEmailModel.findById(id).select(detailFields).lean();
    if (!doc) {
      throw new AppError("Inbound email not found", 404);
    }
    return doc;
  },

  async markRead(id: string, isRead: boolean, actorUserId: string) {
    const update = isRead
      ? { $set: { isRead: true, readAt: new Date(), readBy: new Types.ObjectId(actorUserId) } }
      : { $set: { isRead: false }, $unset: { readAt: 1, readBy: 1 } };

    const updated = await InboundEmailModel.findByIdAndUpdate(id, update, { new: true }).select(detailFields).lean();
    if (!updated) {
      throw new AppError("Inbound email not found", 404);
    }

    console.info("[admin-inbound] Updated read state", {
      emailDocId: id,
      isRead,
      actorUserId
    });

    return updated;
  },

  async setArchived(id: string, isArchived: boolean, actorUserId: string) {
    const update = isArchived
      ? { $set: { isArchived: true, archivedAt: new Date(), archivedBy: new Types.ObjectId(actorUserId) } }
      : { $set: { isArchived: false }, $unset: { archivedAt: 1, archivedBy: 1 } };

    const updated = await InboundEmailModel.findByIdAndUpdate(id, update, { new: true }).select(detailFields).lean();
    if (!updated) {
      throw new AppError("Inbound email not found", 404);
    }

    console.info("[admin-inbound] Updated archive state", {
      emailDocId: id,
      isArchived,
      actorUserId
    });

    return updated;
  },

  async getSummary() {
    const [activeTotal, unreadTotal, archivedTotal, failedTotal, byCategoryRows] = await Promise.all([
      InboundEmailModel.countDocuments({ isArchived: false }),
      InboundEmailModel.countDocuments({ isArchived: false, isRead: false }),
      InboundEmailModel.countDocuments({ isArchived: true }),
      InboundEmailModel.countDocuments({ processingStatus: InboundProcessingStatus.FAILED }),
      InboundEmailModel.aggregate<{ _id: string; count: number; unread: number }>([
        { $match: { isArchived: false } },
        {
          $group: {
            _id: "$category",
            count: { $sum: 1 },
            unread: { $sum: { $cond: [{ $eq: ["$isRead", false] }, 1, 0] } }
          }
        }
      ])
    ]);

    const categories: Record<string, { count: number; unread: number }> = {
      [InboundEmailCategory.SUPPORT]: { count: 0, unread: 0 },
      [InboundEmailCategory.FEEDBACK]: { count: 0, unread: 0 },
      [InboundEmailCategory.BUG_REPORTS]: { count: 0, unread: 0 },
      [InboundEmailCategory.GENERAL_ENQUIRIES]: { count: 0, unread: 0 },
      [InboundEmailCategory.UNCLASSIFIED]: { count: 0, unread: 0 }
    };

    for (const row of byCategoryRows) {
      if (row._id && row._id in categories) {
        categories[row._id] = { count: row.count, unread: row.unread };
      }
    }

    return {
      activeTotal,
      unreadTotal,
      archivedTotal,
      failedTotal,
      categories
    };
  }
};
