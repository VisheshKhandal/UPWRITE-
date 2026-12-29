import { Schema, model, type InferSchemaType } from "mongoose";
import { InboundEmailCategory } from "./InboundEmail";

export enum ConversationDirection {
  INBOUND = "inbound",
  OUTBOUND = "outbound"
}

const emailConversationSchema = new Schema(
  {
    subject: { type: String, required: true, trim: true, maxlength: 500, default: "(no subject)" },
    normalizedSubject: { type: String, required: true, trim: true, lowercase: true, maxlength: 500 },
    primaryContactEmail: { type: String, required: true, lowercase: true, trim: true, maxlength: 320 },
    primaryContactName: { type: String, trim: true, maxlength: 200, default: "" },
    supportSenderEmail: { type: String, lowercase: true, trim: true, maxlength: 320 },
    participants: [{ type: String, lowercase: true, trim: true, maxlength: 320 }],
    category: {
      type: String,
      enum: Object.values(InboundEmailCategory),
      default: InboundEmailCategory.UNCLASSIFIED,
      required: true
    },
    supportTicketId: { type: Schema.Types.ObjectId, ref: "SupportTicket", default: null },
    rootMessageId: { type: String, trim: true, maxlength: 500 },
    lastMessageAt: { type: Date, required: true, default: () => new Date() },
    lastMessageDirection: {
      type: String,
      enum: Object.values(ConversationDirection),
      required: true,
      default: ConversationDirection.INBOUND
    },
    lastMessageSnippet: { type: String, trim: true, maxlength: 280, default: "" },
    messageCount: { type: Number, default: 1, min: 0 },
    unreadCount: { type: Number, default: 0, min: 0 },
    isArchived: { type: Boolean, default: false }
  },
  { timestamps: true }
);

emailConversationSchema.index({ isArchived: 1, lastMessageAt: -1, _id: -1 });
emailConversationSchema.index({ isArchived: 1, category: 1, lastMessageAt: -1 });
emailConversationSchema.index({ primaryContactEmail: 1, lastMessageAt: -1 });
emailConversationSchema.index({ participants: 1, lastMessageAt: -1 });
emailConversationSchema.index({ supportTicketId: 1 }, { sparse: true });
emailConversationSchema.index({
  subject: "text",
  primaryContactEmail: "text",
  primaryContactName: "text",
  lastMessageSnippet: "text"
});

export type EmailConversation = InferSchemaType<typeof emailConversationSchema>;
export const EmailConversationModel = model("EmailConversation", emailConversationSchema);
