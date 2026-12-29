import crypto from "node:crypto";
import { Types } from "mongoose";
import { ConversationDirection, EmailConversationModel } from "../models/EmailConversation";
import { InboundEmailCategory, InboundEmailModel } from "../models/InboundEmail";
import { OutboundEmailModel } from "../models/OutboundEmail";
import { SupportTicketModel, TicketEvent, ticketLimits } from "../models/SupportTicket";
import { stripHeaderControlChars } from "./supportEmailTemplate";

const MESSAGE_ID_REGEX = /^<?([^\s<>@]+@[^\s<>@]+)>?$/;
const MAX_REFERENCE_IDS = 20;

export const normalizeMessageId = (raw?: string | null): string | undefined => {
  const cleaned = stripHeaderControlChars(String(raw ?? ""));
  if (!cleaned) return undefined;
  const match = cleaned.match(MESSAGE_ID_REGEX);
  if (!match) return undefined;
  const core = match[1].slice(0, 496);
  return `<${core}>`;
};

export const bareMessageId = (raw?: string | null): string | undefined => {
  const normalized = normalizeMessageId(raw);
  return normalized ? normalized.slice(1, -1) : undefined;
};

export const messageIdVariants = (ids: Array<string | undefined | null>): string[] => {
  const out = new Set<string>();
  for (const id of ids) {
    const normalized = normalizeMessageId(id);
    if (!normalized) continue;
    out.add(normalized);
    out.add(normalized.slice(1, -1));
  }
  return [...out];
};

export const generateOutboundMessageId = (): string => {
  const id = crypto.randomUUID().replace(/-/g, "");
  return `<uw-${id}@upwrite.dev>`;
};

export const normalizeConversationSubject = (subject?: string | null): string => {
  let cleaned = stripHeaderControlChars(String(subject ?? ""));
  while (/^(re|fwd|fw)\s*:\s*/i.test(cleaned)) {
    cleaned = cleaned.replace(/^(re|fwd|fw)\s*:\s*/i, "").trim();
  }
  return (cleaned || "(no subject)").slice(0, 500);
};

export const formatReplySubject = (subject?: string | null): string => {
  const cleaned = stripHeaderControlChars(String(subject ?? "")) || "(no subject)";
  if (/^re\s*:/i.test(cleaned)) {
    return cleaned.slice(0, 500);
  }
  return `Re: ${cleaned}`.slice(0, 500);
};

export const buildReplyThreadingHeaders = (params: {
  parentMessageId?: string | null;
  parentReferences?: readonly string[] | null;
}) => {
  const inReplyTo = normalizeMessageId(params.parentMessageId);
  const refs: string[] = [];
  const seen = new Set<string>();

  for (const ref of params.parentReferences ?? []) {
    const normalized = normalizeMessageId(ref);
    if (normalized && !seen.has(normalized)) {
      seen.add(normalized);
      refs.push(normalized);
    }
  }

  if (inReplyTo && !seen.has(inReplyTo)) {
    refs.push(inReplyTo);
  }

  const boundedRefs = refs.slice(-MAX_REFERENCE_IDS);
  return {
    inReplyTo,
    references: boundedRefs
  };
};

export interface InboundThreadingInput {
  inboundEmailId: Types.ObjectId;
  fromEmail: string;
  fromName?: string;
  to: string[];
  cc: string[];
  replyTo: string[];
  matchedRecipients: string[];
  category: InboundEmailCategory;
  subject: string;
  snippet: string;
  receivedAt: Date;
  internetMessageId?: string;
  inReplyTo?: string;
  references?: string[];
  existingConversationId?: Types.ObjectId | null;
}

const isParticipantAllowed = (
  fromEmail: string,
  conversation: { primaryContactEmail?: string | null; participants?: string[] | null }
) => {
  const normalizedFrom = fromEmail.trim().toLowerCase();
  if (!normalizedFrom) return false;
  if (conversation.primaryContactEmail?.toLowerCase() === normalizedFrom) return true;
  return (conversation.participants ?? []).some((p) => p.toLowerCase() === normalizedFrom);
};

export const resolveOrCreateConversationForInbound = async (
  input: InboundThreadingInput
): Promise<{ conversationId: Types.ObjectId; matchedByThreading: boolean }> => {
  if (input.existingConversationId) {
    const existingConv = await EmailConversationModel.findById(input.existingConversationId);
    if (existingConv) {
      return { conversationId: existingConv._id, matchedByThreading: true };
    }
  }

  const candidateIds = messageIdVariants([
    input.inReplyTo,
    ...(input.references ?? []).slice(-MAX_REFERENCE_IDS)
  ]);

  let matchedConversationId: Types.ObjectId | null = null;

  if (candidateIds.length > 0) {
    // 1. Check outbound support emails sent by Studio (Message-ID matches In-Reply-To / References)
    const matchedOutbound = await OutboundEmailModel.findOne({
      $or: [
        { internetMessageId: { $in: candidateIds } },
        { localMessageId: { $in: candidateIds } }
      ],
      conversationId: { $ne: null }
    })
      .sort({ createdAt: -1 })
      .select("conversationId to cc bcc")
      .lean();

    if (matchedOutbound?.conversationId) {
      const conv = await EmailConversationModel.findById(matchedOutbound.conversationId);
      const isRecipientOfOutbound = [...(matchedOutbound.to ?? []), ...(matchedOutbound.cc ?? []), ...(matchedOutbound.bcc ?? [])]
        .some((addr) => addr.toLowerCase() === input.fromEmail.toLowerCase());
      if (conv && (isParticipantAllowed(input.fromEmail, conv) || isRecipientOfOutbound)) {
        matchedConversationId = conv._id;
      }
    }

    // 2. Check existing inbound emails with matching Message-IDs (only if participant matches to prevent spoofed References)
    if (!matchedConversationId) {
      const matchedInbound = await InboundEmailModel.findOne({
        _id: { $ne: input.inboundEmailId },
        $or: [
          { internetMessageId: { $in: candidateIds } },
          { "threadingHeaders.messageId": { $in: candidateIds } }
        ],
        conversationId: { $ne: null }
      })
        .sort({ receivedAt: -1 })
        .select("conversationId fromEmail")
        .lean();

      if (matchedInbound?.conversationId) {
        const conv = await EmailConversationModel.findById(matchedInbound.conversationId);
        if (conv && isParticipantAllowed(input.fromEmail, conv)) {
          matchedConversationId = conv._id;
        }
      }
    }
  }

  const participants = Array.from(
    new Set([input.fromEmail, ...input.to, ...input.cc, ...input.replyTo].map((e) => e.toLowerCase()).filter(Boolean))
  ).slice(0, 30);

  if (matchedConversationId) {
    const updatedConv = await EmailConversationModel.findByIdAndUpdate(
      matchedConversationId,
      {
        $addToSet: { participants: { $each: participants } },
        $set: {
          lastMessageAt: input.receivedAt,
          lastMessageDirection: ConversationDirection.INBOUND,
          lastMessageSnippet: input.snippet.slice(0, 280),
          isArchived: false
        },
        $inc: { messageCount: 1, unreadCount: 1 }
      },
      { new: true }
    );

    if (updatedConv) {
      await InboundEmailModel.updateOne(
        { _id: input.inboundEmailId },
        { $set: { conversationId: updatedConv._id } }
      );

      // If this conversation is linked to a SupportTicket and sender matches the ticket contact, link safely.
      if (updatedConv.supportTicketId) {
        const ticket = await SupportTicketModel.findById(updatedConv.supportTicketId)
          .select("_id contactEmail messageIds activityCount")
          .lean();
        if (
          ticket &&
          ticket.contactEmail.toLowerCase() === input.fromEmail.toLowerCase() &&
          !ticket.messageIds.some((id) => id.equals(input.inboundEmailId)) &&
          ticket.messageIds.length < ticketLimits.messages &&
          ticket.activityCount < ticketLimits.activity
        ) {
          await SupportTicketModel.updateOne(
            { _id: ticket._id, messageIds: { $ne: input.inboundEmailId } },
            {
              $push: {
                messageIds: input.inboundEmailId,
                activity: {
                  kind: TicketEvent.EMAIL_LINKED,
                  actor: ticket._id,
                  at: new Date(),
                  target: input.inboundEmailId
                }
              },
              $inc: { revision: 1, activityCount: 1 }
            }
          ).catch(() => undefined);
        }
      }

      return { conversationId: updatedConv._id, matchedByThreading: true };
    }
  }

  // Fallback: create a fresh conversation for unmatched inbound emails (never merge solely by subject/sender).
  const created = await EmailConversationModel.create({
    subject: input.subject || "(no subject)",
    normalizedSubject: normalizeConversationSubject(input.subject),
    primaryContactEmail: input.fromEmail.toLowerCase(),
    primaryContactName: input.fromName ?? "",
    supportSenderEmail: input.matchedRecipients[0] ?? undefined,
    participants,
    category: input.category,
    rootMessageId: normalizeMessageId(input.internetMessageId),
    lastMessageAt: input.receivedAt,
    lastMessageDirection: ConversationDirection.INBOUND,
    lastMessageSnippet: input.snippet.slice(0, 280),
    messageCount: 1,
    unreadCount: 1,
    isArchived: false
  });

  await InboundEmailModel.updateOne(
    { _id: input.inboundEmailId },
    { $set: { conversationId: created._id } }
  );

  return { conversationId: created._id, matchedByThreading: false };
};
