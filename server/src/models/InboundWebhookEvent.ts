import { Schema, model, type InferSchemaType } from "mongoose";

export enum WebhookEventStatus {
  RECEIVED = "received",
  PROCESSING = "processing",
  PROCESSED = "processed",
  FAILED = "failed",
  IGNORED = "ignored"
}

const inboundWebhookEventSchema = new Schema(
  {
    svixId: { type: String, required: true, unique: true, trim: true },
    eventType: { type: String, required: true, trim: true, maxlength: 120 },
    resendEmailId: { type: String, trim: true, maxlength: 200 },
    status: {
      type: String,
      enum: Object.values(WebhookEventStatus),
      default: WebhookEventStatus.RECEIVED,
      required: true
    },
    attempts: { type: Number, default: 0, min: 0 },
    lastError: { type: String, trim: true, maxlength: 500 },
    eventCreatedAt: Date,
    processedAt: Date
  },
  { timestamps: true }
);

inboundWebhookEventSchema.index({ resendEmailId: 1, createdAt: -1 });
inboundWebhookEventSchema.index({ status: 1, updatedAt: 1 });
// Retain webhook delivery logs for 90 days; InboundEmail documents are stored separately.
inboundWebhookEventSchema.index({ createdAt: 1 }, { expireAfterSeconds: 90 * 24 * 60 * 60 });

export type InboundWebhookEvent = InferSchemaType<typeof inboundWebhookEventSchema>;
export const InboundWebhookEventModel = model("InboundWebhookEvent", inboundWebhookEventSchema);
