import { Schema, model, type InferSchemaType } from "mongoose";
import { InboundEmailCategory } from "./InboundEmail";

export enum OutboundDeliveryStatus {
  DRAFT = "draft",
  PENDING = "pending",
  SENDING = "sending",
  ACCEPTED = "accepted",
  SENT = "sent",
  DELIVERED = "delivered",
  DELIVERY_DELAYED = "delivery_delayed",
  BOUNCED = "bounced",
  COMPLAINED = "complained",
  FAILED = "failed",
  UNCERTAIN_DELIVERY = "uncertain_delivery"
}

export const DELIVERY_STATUS_RANK: Readonly<Record<OutboundDeliveryStatus, number>> = {
  [OutboundDeliveryStatus.DRAFT]: 0,
  [OutboundDeliveryStatus.PENDING]: 1,
  [OutboundDeliveryStatus.SENDING]: 2,
  [OutboundDeliveryStatus.UNCERTAIN_DELIVERY]: 3,
  [OutboundDeliveryStatus.ACCEPTED]: 4,
  [OutboundDeliveryStatus.SENT]: 5,
  [OutboundDeliveryStatus.DELIVERY_DELAYED]: 6,
  [OutboundDeliveryStatus.DELIVERED]: 7,
  [OutboundDeliveryStatus.BOUNCED]: 8,
  [OutboundDeliveryStatus.COMPLAINED]: 8,
  [OutboundDeliveryStatus.FAILED]: 8
};

const outboundEmailSchema = new Schema(
  {
    localMessageId: { type: String, required: true, unique: true, trim: true, maxlength: 200 },
    internetMessageId: { type: String, trim: true, maxlength: 500 },
    resendEmailId: { type: String, trim: true, maxlength: 200 },
    conversationId: { type: Schema.Types.ObjectId, ref: "EmailConversation", default: null },
    supportTicketId: { type: Schema.Types.ObjectId, ref: "SupportTicket", default: null },
    replyToInboundEmailId: { type: Schema.Types.ObjectId, ref: "InboundEmail", default: null },
    direction: { type: String, enum: ["outbound"], default: "outbound", required: true },
    fromAddress: { type: String, required: true, lowercase: true, trim: true, maxlength: 320 },
    fromName: { type: String, required: true, trim: true, maxlength: 120 },
    to: [{ type: String, lowercase: true, trim: true, maxlength: 320 }],
    cc: [{ type: String, lowercase: true, trim: true, maxlength: 320 }],
    bcc: [{ type: String, lowercase: true, trim: true, maxlength: 320 }],
    replyTo: { type: String, lowercase: true, trim: true, maxlength: 320 },
    category: {
      type: String,
      enum: Object.values(InboundEmailCategory),
      default: InboundEmailCategory.SUPPORT,
      required: true
    },
    subject: { type: String, trim: true, maxlength: 500, default: "" },
    snippet: { type: String, trim: true, maxlength: 280, default: "" },
    textBody: { type: String, default: "" },
    sanitizedHtml: { type: String, default: "" },
    inReplyTo: { type: String, trim: true, maxlength: 500 },
    references: [{ type: String, trim: true, maxlength: 500 }],
    sentByAdmin: { type: Schema.Types.ObjectId, ref: "User", required: true },
    idempotencyKey: { type: String, trim: true, maxlength: 200 },
    idempotencyExpiresAt: Date,
    deliveryStatus: {
      type: String,
      enum: Object.values(OutboundDeliveryStatus),
      default: OutboundDeliveryStatus.DRAFT,
      required: true
    },
    deliveryEventsCount: { type: Number, default: 0, min: 0 },
    lastDeliveryEventAt: Date,
    lastEventCreatedAt: Date,
    failureReason: { type: String, trim: true, maxlength: 500 },
    bounceInfo: {
      type: {
        bounceType: { type: String, trim: true, maxlength: 80 },
        subType: { type: String, trim: true, maxlength: 80 },
        message: { type: String, trim: true, maxlength: 500 }
      },
      default: undefined
    },
    sendAttempts: { type: Number, default: 0, min: 0 },
    sentAt: Date,
    deliveredAt: Date
  },
  { timestamps: true }
);

outboundEmailSchema.index({ resendEmailId: 1 }, { unique: true, sparse: true });
outboundEmailSchema.index({ internetMessageId: 1 }, { unique: true, sparse: true });
outboundEmailSchema.index({ idempotencyKey: 1 }, { unique: true, sparse: true });
outboundEmailSchema.index({ conversationId: 1, createdAt: 1 });
outboundEmailSchema.index({ supportTicketId: 1, createdAt: 1 });
outboundEmailSchema.index({ deliveryStatus: 1, updatedAt: -1 });
outboundEmailSchema.index({ sentByAdmin: 1, deliveryStatus: 1, updatedAt: -1 });
outboundEmailSchema.index({ to: 1, createdAt: -1 });
outboundEmailSchema.index({
  subject: "text",
  to: "text",
  snippet: "text"
});

export type OutboundEmail = InferSchemaType<typeof outboundEmailSchema>;
export const OutboundEmailModel = model("OutboundEmail", outboundEmailSchema);
