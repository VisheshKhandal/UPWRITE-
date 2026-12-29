import { randomBytes } from "node:crypto";
import { Types, type FilterQuery } from "mongoose";
import { activeAdministrators } from "../middleware/studioAccess";
import { InboundEmailModel } from "../models/InboundEmail";
import {
  SupportTicketModel, TicketEvent, TicketPriority, TicketStatus, ticketEmailCategories,
  ticketLimits, type SupportTicket
} from "../models/SupportTicket";
import { UserModel } from "../models/User";
import { AppError } from "../utils/AppError";
import type { TicketListInput } from "../validations/supportTicket.validation";
import { loadTicketConversation, verifyTicketLink } from "./supportTicketConversation";

const fields = "reference subject originalEmail contactName contactEmail category status priority assignedTo revision resolvedAt closedAt createdAt updatedAt";
const shell = (id: string) => SupportTicketModel.findById(id).select(`${fields} messageIds +noteCount +activityCount`).lean();
type TicketShell = NonNullable<Awaited<ReturnType<typeof shell>>>;

const ticketNotFound = () => new AppError("Support ticket not found", 404);
const staleTicket = () => new AppError("This ticket changed. Refresh it and try again.", 409);
const escaped = (text: string) => text.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
const duplicate = (error: unknown) => typeof error === "object" && error !== null && "code" in error && error.code === 11000;
const paging = (page: number, limit: number, total: number) => ({ page, limit, total, totalPages: Math.max(1, Math.ceil(total / limit)) });
const staffFields = "name username";

export const ticketTransitions: Record<TicketStatus, readonly TicketStatus[]> = {
  [TicketStatus.OPEN]: [TicketStatus.IN_PROGRESS, TicketStatus.WAITING, TicketStatus.RESOLVED],
  [TicketStatus.IN_PROGRESS]: [TicketStatus.OPEN, TicketStatus.WAITING, TicketStatus.RESOLVED],
  [TicketStatus.WAITING]: [TicketStatus.OPEN, TicketStatus.IN_PROGRESS, TicketStatus.RESOLVED],
  [TicketStatus.RESOLVED]: [TicketStatus.OPEN, TicketStatus.CLOSED],
  [TicketStatus.CLOSED]: [TicketStatus.OPEN]
};

const state = async (id: string, revision?: number) => {
  const ticket = await shell(id);
  if (!ticket) throw ticketNotFound();
  if (revision !== undefined && ticket.revision !== revision) throw staleTicket();
  return ticket;
};

const allocateReference = () => {
  const reference = randomBytes(4).toString("hex").toUpperCase();
  return `UW-${reference.slice(0, 4)}-${reference.slice(4)}`;
};

const findAssociation = (emailId: string) =>
  SupportTicketModel.findOne({ messageIds: emailId }).select("_id reference").lean();

type Change = {
  kind: TicketEvent;
  fields?: Partial<Pick<SupportTicket, "status" | "priority">> & {
    assignedTo?: Types.ObjectId | null;
    resolvedAt?: Date | null;
    closedAt?: Date | null;
  };
  from?: string;
  to?: string;
  target?: Types.ObjectId;
  note?: string;
  messageId?: Types.ObjectId;
};

async function applyChange(ticket: TicketShell, actorId: string, change: Change) {
  if (ticket.activityCount >= ticketLimits.activity) {
    throw new AppError("This ticket has reached its activity limit", 409);
  }
  const actor = new Types.ObjectId(actorId);
  const at = new Date();
  const push: Record<string, unknown> = {
    activity: { kind: change.kind, actor, at, from: change.from, to: change.to, target: change.target }
  };
  const increment: Record<string, number> = { revision: 1, activityCount: 1 };
  if (change.note !== undefined) {
    if (ticket.noteCount >= ticketLimits.notes) throw new AppError("This ticket has reached its private note limit", 409);
    push.notes = { _id: change.target, author: actor, at, body: change.note };
    increment.noteCount = 1;
  }
  if (change.messageId) {
    if (ticket.messageIds.length >= ticketLimits.messages) throw new AppError("This ticket has reached its message limit", 409);
    push.messageIds = change.messageId;
  }

  try {
    const updated = await SupportTicketModel.findOneAndUpdate(
      { _id: ticket._id, revision: ticket.revision },
      { $set: change.fields ?? {}, $inc: increment, $push: push },
      { new: true, runValidators: true }
    ).select(fields).lean();
    if (!updated) throw staleTicket();
    return { ...updated, allowedStatuses: ticketTransitions[updated.status] };
  } catch (error) {
    if (duplicate(error)) throw new AppError("This message already belongs to another ticket", 409);
    throw error;
  }
}

type ActivityRow = {
  _id: Types.ObjectId; kind: TicketEvent; actor: Types.ObjectId; at: Date; from?: string; to?: string; target?: Types.ObjectId;
};
type NoteRow = { _id: Types.ObjectId; author: Types.ObjectId; at: Date; body: string };

async function history<T>(id: string, field: "notes" | "activity", page: number, limit: number) {
  const countField = field === "notes" ? "noteCount" : "activityCount";
  const [result] = await SupportTicketModel.aggregate<{ items: T[]; total: number }>([
    { $match: { _id: new Types.ObjectId(id) } },
    { $project: {
      _id: 0, total: `$${countField}`,
      items: { $slice: [{ $reverseArray: `$${field}` }, (page - 1) * limit, limit] }
    } }
  ]);
  if (!result) throw ticketNotFound();
  return { items: result.items, pagination: paging(page, limit, result.total) };
}

async function staffNames(ids: string[]) {
  const staff = ids.length ? await UserModel.find({ _id: { $in: [...new Set(ids)] } }).select(staffFields).lean() : [];
  return new Map(staff.map((person) => [String(person._id), person.name || person.username]));
}

export const supportTickets = {
  async list(input: TicketListInput) {
    const { page, limit, status, category, priority, assignedTo, search } = input;
    const filter: FilterQuery<SupportTicket> = {};
    if (status) filter.status = status;
    if (category) filter.category = category;
    if (priority) filter.priority = priority;
    if (assignedTo) filter.assignedTo = assignedTo === "unassigned" ? null : assignedTo;
    if (search) {
      const pattern = new RegExp(escaped(search), "i");
      filter.$or = [{ reference: pattern }, { subject: pattern }, { contactName: pattern }, { contactEmail: pattern }];
    }
    const [items, total] = await Promise.all([
      SupportTicketModel.find(filter).select(fields).sort({ updatedAt: -1, _id: -1 }).skip((page - 1) * limit).limit(limit).lean(),
      SupportTicketModel.countDocuments(filter)
    ]);
    return { items, pagination: paging(page, limit, total) };
  },

  async summary() {
    const grouped = await SupportTicketModel.aggregate<{ _id: TicketStatus; count: number; unassigned: number }>([
      { $group: { _id: "$status", count: { $sum: 1 }, unassigned: { $sum: { $cond: [{ $eq: ["$assignedTo", null] }, 1, 0] } } } }
    ]);
    const statuses = Object.fromEntries(Object.values(TicketStatus).map((status) => [status, 0])) as Record<TicketStatus, number>;
    let total = 0;
    let activeUnassigned = 0;
    for (const row of grouped) {
      statuses[row._id] = row.count;
      total += row.count;
      if (row._id !== TicketStatus.RESOLVED && row._id !== TicketStatus.CLOSED) activeUnassigned += row.unassigned;
    }
    return { total, statuses, activeUnassigned };
  },

  assignees: () => UserModel.find(activeAdministrators).select(staffFields).sort({ name: 1, _id: 1 }).lean(),
  byEmail: findAssociation,

  async detail(id: string) {
    const ticket = await SupportTicketModel.findById(id).select(fields).lean();
    if (!ticket) throw ticketNotFound();
    return { ...ticket, allowedStatuses: ticketTransitions[ticket.status] };
  },

  async create(emailId: string, actor: string) {
    await SupportTicketModel.init();
    const existing = await findAssociation(emailId);
    if (existing) return { ticket: existing, created: false };
    const email = await InboundEmailModel.findById(emailId).select("subject fromName fromEmail category").lean();
    if (!email) throw new AppError("Inbound email not found", 404);
    if (!ticketEmailCategories.includes(email.category)) throw new AppError("Tickets can be created from support, feedback or bug reports", 422);
    for (let attempt = 0; attempt < 5; attempt += 1) {
      try {
        const ticket = await SupportTicketModel.create({
          reference: allocateReference(), subject: email.subject || "(No subject)",
          originalEmail: email._id, messageIds: [email._id], contactName: email.fromName, contactEmail: email.fromEmail,
          category: email.category, activityCount: 1,
          activity: [{ kind: TicketEvent.CREATED, actor, at: new Date() }]
        });
        return { ticket: { _id: ticket._id, reference: ticket.reference }, created: true };
      } catch (error) {
        if (!duplicate(error)) throw error;
        const attached = await findAssociation(emailId);
        if (attached) return { ticket: attached, created: false };
      }
    }
    throw new AppError("Could not allocate a ticket reference. Try again.", 503);
  },

  async setStatus(id: string, revision: number, status: TicketStatus, actor: string) {
    const ticket = await state(id, revision);
    if (ticket.status === status) return this.detail(id);
    if (!ticketTransitions[ticket.status].includes(status)) throw new AppError("This status transition is not allowed", 422);
    const reopening = [TicketStatus.RESOLVED, TicketStatus.CLOSED].includes(ticket.status) && status === TicketStatus.OPEN;
    const kind = reopening ? TicketEvent.REOPENED : status === TicketStatus.RESOLVED ? TicketEvent.RESOLVED :
      status === TicketStatus.CLOSED ? TicketEvent.CLOSED : TicketEvent.STATUS_CHANGED;
    return applyChange(ticket, actor, {
      kind, from: ticket.status, to: status,
      fields: {
        status,
        ...(reopening ? { closedAt: null, resolvedAt: null } : {}),
        ...(status === TicketStatus.RESOLVED ? { resolvedAt: new Date() } : {}),
        ...(status === TicketStatus.CLOSED ? { closedAt: new Date() } : {})
      }
    });
  },

  async setPriority(id: string, revision: number, priority: TicketPriority, actor: string) {
    const ticket = await state(id, revision);
    if (ticket.priority === priority) return this.detail(id);
    return applyChange(ticket, actor, {
      kind: TicketEvent.PRIORITY_CHANGED, from: ticket.priority, to: priority, fields: { priority }
    });
  },

  async assign(id: string, revision: number, assignee: string | null, actor: string) {
    const ticket = await state(id, revision);
    const previous = ticket.assignedTo ? String(ticket.assignedTo) : null;
    if (previous === assignee) return this.detail(id);
    if (assignee && !await UserModel.exists({ _id: assignee, ...activeAdministrators })) {
      throw new AppError("Choose an active administrator", 422);
    }
    return applyChange(ticket, actor, {
      kind: TicketEvent.ASSIGNMENT_CHANGED, from: previous ?? undefined, to: assignee ?? undefined,
      fields: { assignedTo: assignee ? new Types.ObjectId(assignee) : null }
    });
  },

  async addNote(id: string, revision: number, note: string, actor: string) {
    const ticket = await state(id, revision);
    return applyChange(ticket, actor, { kind: TicketEvent.NOTE_ADDED, note, target: new Types.ObjectId() });
  },

  async notes(id: string, page: number, limit: number) {
    const result = await history<NoteRow>(id, "notes", page, limit);
    const names = await staffNames(result.items.map((item) => String(item.author)));
    return { ...result, items: result.items.map((item) => ({ ...item, authorName: names.get(String(item.author)) })) };
  },

  async activity(id: string, page: number, limit: number) {
    const result = await history<ActivityRow>(id, "activity", page, limit);
    const names = await staffNames(result.items.flatMap((item) => [
      String(item.actor),
      ...(item.kind === TicketEvent.ASSIGNMENT_CHANGED ? [item.from, item.to].filter((value): value is string => Boolean(value)) : [])
    ]));
    return { ...result, items: result.items.map((item) => ({
      ...item, actorName: names.get(String(item.actor)),
      ...(item.kind === TicketEvent.ASSIGNMENT_CHANGED ? {
        from: item.from ? names.get(item.from) ?? "Unavailable administrator" : "Unassigned",
        to: item.to ? names.get(item.to) ?? "Unavailable administrator" : "Unassigned"
      } : {})
    })) };
  },

  async conversation(id: string) {
    const ticket = await state(id);
    return loadTicketConversation(ticket.messageIds, ticket.contactEmail);
  },

  async linkEmail(id: string, revision: number, emailId: string, actor: string) {
    await SupportTicketModel.init();
    const ticket = await state(id, revision);
    const messageId = new Types.ObjectId(emailId);
    if (ticket.messageIds.some((current) => current.equals(messageId))) return this.detail(id);
    if (await findAssociation(emailId)) throw new AppError("This message already belongs to another ticket", 409);
    if (!await verifyTicketLink(ticket.messageIds, messageId, ticket.contactEmail)) {
      throw new AppError("The message has no matching thread headers for this ticket", 422);
    }
    return applyChange(ticket, actor, { kind: TicketEvent.EMAIL_LINKED, messageId, target: messageId });
  }
};
