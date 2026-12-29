import { Schema, model, type InferSchemaType } from "mongoose";

export enum InboundEmailCategory {
  SUPPORT = "support",
  FEEDBACK = "feedback",
  BUG_REPORTS = "bug_reports",
  GENERAL_ENQUIRIES = "general_enquiries",
  UNCLASSIFIED = "unclassified"
}

export enum InboundProcessingStatus {
  PENDING = "pending",
  PROCESSED = "processed",
  FAILED = "failed"
}

export enum InboundEmailSource {
  WEBHOOK = "webhook",
  HISTORICAL_IMPORT = "historical_import"
}

const inboundAttachmentSchema = new Schema(
  {
    attachmentId: { type: String, required: true, trim: true },
    filename: { type: String, required: true, trim: true, maxlength: 200 },
    safeFilename: { type: String, required: true, trim: true, maxlength: 140 },
    contentType: { type: String, required: true, trim: true, lowercase: true, maxlength: 160 },
    size: { type: Number, min: 0 },
    contentDisposition: { type: String, trim: true, maxlength: 40 },
    contentId: { type: String, trim: true, maxlength: 200 },
    allowedForPreview: { type: Boolean, default: false },
    blockedReason: { type: String, trim: true, maxlength: 160 }
  },
  { _id: false }
);

const threadingHeadersSchema = new Schema(
  {
    messageId: { type: String, trim: true, maxlength: 500 },
    inReplyTo: { type: String, trim: true, maxlength: 500 },
    references: [{ type: String, trim: true, maxlength: 500 }]
  },
  { _id: false }
);

const inboundEmailSchema = new Schema(
  {
    resendEmailId: { type: String, required: true, unique: true, trim: true },
    internetMessageId: { type: String, trim: true, maxlength: 500 },
    fromRaw: { type: String, required: true, trim: true, maxlength: 500 },
    fromName: { type: String, trim: true, maxlength: 200, default: "" },
    fromEmail: { type: String, required: true, lowercase: true, trim: true, maxlength: 320 },
    to: [{ type: String, lowercase: true, trim: true, maxlength: 320 }],
    cc: [{ type: String, lowercase: true, trim: true, maxlength: 320 }],
    bcc: [{ type: String, lowercase: true, trim: true, maxlength: 320 }],
    replyTo: [{ type: String, lowercase: true, trim: true, maxlength: 320 }],
    receivedFor: [{ type: String, lowercase: true, trim: true, maxlength: 320 }],
    matchedRecipients: [{ type: String, lowercase: true, trim: true, maxlength: 320 }],
    isUnknownRecipient: { type: Boolean, default: false },
    category: {
      type: String,
      enum: Object.values(InboundEmailCategory),
      default: InboundEmailCategory.UNCLASSIFIED,
      required: true
    },
    subject: { type: String, trim: true, maxlength: 500, default: "(no subject)" },
    snippet: { type: String, trim: true, maxlength: 280, default: "" },
    textBody: { type: String, default: "" },
    sanitizedHtml: { type: String, default: "" },
    threadingHeaders: { type: threadingHeadersSchema, default: {} },
    attachments: { type: [inboundAttachmentSchema], default: [] },
    receivedAt: { type: Date, required: true },
    isRead: { type: Boolean, default: false },
    readAt: Date,
    readBy: { type: Schema.Types.ObjectId, ref: "User" },
    isArchived: { type: Boolean, default: false },
    archivedAt: Date,
    archivedBy: { type: Schema.Types.ObjectId, ref: "User" },
    processingStatus: {
      type: String,
      enum: Object.values(InboundProcessingStatus),
      default: InboundProcessingStatus.PENDING,
      required: true
    },
    conversationId: { type: Schema.Types.ObjectId, ref: "EmailConversation", default: null },
    processingAttempts: { type: Number, default: 0, min: 0 },
    lastProcessingError: { type: String, trim: true, maxlength: 500 },
    processedAt: Date,
    source: {
      type: String,
      enum: Object.values(InboundEmailSource),
      default: InboundEmailSource.WEBHOOK,
      required: true
    }
  },
  { timestamps: true }
);

inboundEmailSchema.index({ internetMessageId: 1 }, { sparse: true });
inboundEmailSchema.index({ isArchived: 1, category: 1, isRead: 1, receivedAt: -1 });
inboundEmailSchema.index({ isArchived: 1, receivedAt: -1 });
inboundEmailSchema.index({ fromEmail: 1, receivedAt: -1 });
inboundEmailSchema.index({ processingStatus: 1, updatedAt: 1 });
inboundEmailSchema.index({ conversationId: 1, receivedAt: 1 });
inboundEmailSchema.index({
  subject: "text",
  fromEmail: "text",
  fromName: "text",
  snippet: "text"
});

export type InboundEmail = InferSchemaType<typeof inboundEmailSchema>;
export const InboundEmailModel = model("InboundEmail", inboundEmailSchema);
