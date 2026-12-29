import { InboundEmailModel } from "../models/InboundEmail";
import { SupportTicketModel } from "../models/SupportTicket";
import { Types } from "mongoose";

const messageFields = "subject fromEmail fromName snippet receivedAt category";
const headerFields = "internetMessageId threadingHeaders";
type ThreadHeaders = { messageId?: string | null; inReplyTo?: string | null; references?: string[] | null };
type ThreadMessage = { fromEmail: string; internetMessageId?: string | null; threadingHeaders?: ThreadHeaders | null };

const headerIds = (value: string | null | undefined) => (value ?? "")
  .trim().split(/\s+/).slice(0, 25)
  .map((token) => /^<[^<>]+>$/.test(token) ? token.slice(1, -1) : token)
  .filter((token) => token.length <= 498 && /^[^<>@\s]+@[^<>@\s]+$/.test(token));

const ownIds = (mail: ThreadMessage) => [
  ...headerIds(mail.internetMessageId), ...headerIds(mail.threadingHeaders?.messageId)
];

const repliesTo = (mail: ThreadMessage) => [
  ...headerIds(mail.threadingHeaders?.inReplyTo),
  ...(mail.threadingHeaders?.references ?? []).slice(0, 25).flatMap(headerIds)
];

export const sharesThreadEvidence = (left: ThreadMessage, right: ThreadMessage) =>
  left.fromEmail === right.fromEmail &&
  (ownIds(left).some((id) => repliesTo(right).includes(id)) ||
    ownIds(right).some((id) => repliesTo(left).includes(id)));

const variants = (ids: string[]) => [...new Set(ids)].flatMap((id) => [id, `<${id}>`]);
const loadMessages = (ids: Types.ObjectId[]) =>
  InboundEmailModel.find({ _id: { $in: ids } }).select(`${messageFields} ${headerFields}`).sort({ receivedAt: 1, _id: 1 }).lean();

export const loadTicketConversation = async (ids: Types.ObjectId[], contactEmail: string) => {
  const linked = await loadMessages(ids);
  const knownIds = variants(linked.flatMap(ownIds));
  const knownParents = variants(linked.flatMap(repliesTo));
  const threadFilters = [
    ...(knownIds.length ? [
      { "threadingHeaders.inReplyTo": { $in: knownIds } },
      { "threadingHeaders.references": { $in: knownIds } }
    ] : []),
    ...(knownParents.length ? [
      { internetMessageId: { $in: knownParents } },
      { "threadingHeaders.messageId": { $in: knownParents } }
    ] : [])
  ];
  const possible = threadFilters.length ? await InboundEmailModel.find({
    _id: { $nin: ids }, fromEmail: contactEmail, $or: threadFilters
  }).select(`${messageFields} ${headerFields}`).sort({ receivedAt: -1, _id: -1 }).limit(50).lean() : [];
  const matching = possible.filter((candidate) => linked.some((mail) => sharesThreadEvidence(mail, candidate)));
  const occupied = matching.length ? await SupportTicketModel.find({
    messageIds: { $in: matching.map((mail) => mail._id) }
  }).select("messageIds").lean() : [];
  const alreadyLinked = new Set(occupied.flatMap((ticket) => ticket.messageIds.map(String)));
  const safeMessage = ({ _id, subject, fromEmail, fromName, snippet, receivedAt, category }: typeof linked[number]) =>
    ({ _id, subject, fromEmail, fromName, snippet, receivedAt, category });

  return {
    messages: linked.map(safeMessage),
    suggestions: matching.filter((mail) => !alreadyLinked.has(String(mail._id))).slice(0, 20).map(safeMessage)
  };
};

export const verifyTicketLink = async (ids: Types.ObjectId[], candidate: Types.ObjectId, contactEmail: string) => {
  const messages = await loadMessages([...ids, candidate]);
  const email = messages.find((mail) => mail._id.equals(candidate));
  return Boolean(email && email.fromEmail === contactEmail && messages.some(
    (mail) => !mail._id.equals(candidate) && sharesThreadEvidence(mail, email)
  ));
};
