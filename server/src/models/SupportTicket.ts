import { Schema, model, type InferSchemaType } from "mongoose";
import { InboundEmailCategory } from "./InboundEmail";

export enum TicketStatus {
  OPEN = "open",
  IN_PROGRESS = "in_progress",
  WAITING = "waiting_for_user",
  RESOLVED = "resolved",
  CLOSED = "closed"
}

export enum TicketPriority {
  LOW = "low",
  NORMAL = "normal",
  HIGH = "high",
  URGENT = "urgent"
}

export enum TicketEvent {
  CREATED = "created",
  STATUS_CHANGED = "status_changed",
  RESOLVED = "resolved",
  CLOSED = "closed",
  REOPENED = "reopened",
  PRIORITY_CHANGED = "priority_changed",
  ASSIGNMENT_CHANGED = "assignment_changed",
  NOTE_ADDED = "note_added",
  EMAIL_LINKED = "email_linked"
}

export const ticketEmailCategories = [
  InboundEmailCategory.SUPPORT, InboundEmailCategory.FEEDBACK, InboundEmailCategory.BUG_REPORTS
];

export const ticketLimits = { activity: 2000, notes: 250, messages: 100, noteLength: 3000 };

const activitySchema = new Schema({
  kind: { type: String, enum: Object.values(TicketEvent), required: true },
  actor: { type: Schema.Types.ObjectId, ref: "User", required: true },
  at: { type: Date, required: true },
  from: { type: String, maxlength: 64 },
  to: { type: String, maxlength: 64 },
  target: Schema.Types.ObjectId
});

const noteSchema = new Schema({
  author: { type: Schema.Types.ObjectId, ref: "User", required: true },
  at: { type: Date, required: true },
  body: { type: String, required: true, maxlength: ticketLimits.noteLength }
});

const supportTicketSchema = new Schema({
  reference: { type: String, required: true, unique: true, match: /^UW-[A-Z\d]{4}-[A-Z\d]{4}$/ },
  subject: { type: String, required: true, maxlength: 500 },
  originalEmail: { type: Schema.Types.ObjectId, ref: "InboundEmail", default: null },
  sourceSubmission: { type: Schema.Types.ObjectId, ref: "ContactSubmission", default: null },
  messageIds: [{ type: Schema.Types.ObjectId, ref: "InboundEmail" }],
  contactName: { type: String, maxlength: 200 },
  contactEmail: { type: String, required: true, maxlength: 320 },
  category: { type: String, enum: ticketEmailCategories, required: true },
  status: { type: String, enum: Object.values(TicketStatus), default: TicketStatus.OPEN, required: true },
  priority: { type: String, enum: Object.values(TicketPriority), default: TicketPriority.NORMAL, required: true },
  assignedTo: { type: Schema.Types.ObjectId, ref: "User", default: null },
  revision: { type: Number, default: 0, min: 0, required: true },
  resolvedAt: Date,
  closedAt: Date,
  notes: { type: [noteSchema], default: [], select: false },
  activity: { type: [activitySchema], default: [], select: false },
  noteCount: { type: Number, default: 0, select: false },
  activityCount: { type: Number, default: 0, select: false }
}, { timestamps: true, autoIndex: true });

// An email or in-app submission can belong to at most one ticket.
supportTicketSchema.index({ originalEmail: 1 }, { unique: true, sparse: true });
supportTicketSchema.index({ sourceSubmission: 1 }, { unique: true, sparse: true });
supportTicketSchema.index({ messageIds: 1 }, { unique: true, sparse: true });
supportTicketSchema.index({ updatedAt: -1, _id: -1 });
supportTicketSchema.index({ status: 1, updatedAt: -1, _id: -1 });
supportTicketSchema.index({ assignedTo: 1, status: 1, updatedAt: -1 });
supportTicketSchema.index({ category: 1, updatedAt: -1 });

export type SupportTicket = InferSchemaType<typeof supportTicketSchema>;
export const SupportTicketModel = model("SupportTicket", supportTicketSchema);
