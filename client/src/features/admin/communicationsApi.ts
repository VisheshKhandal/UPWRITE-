import { unwrapResponse } from "../../services/baseApi";
import { adminApi, type MailCategory } from "./adminApi";

export type SupportSenderAddress =
  | "support@upwrite.dev"
  | "feedback@upwrite.dev"
  | "bugs@upwrite.dev"
  | "hello@upwrite.dev";

export interface SupportSenderIdentity {
  email: SupportSenderAddress;
  name: string;
  formatted: string;
  categories: readonly string[];
}

export interface SupportSendersResponse {
  isSupportConfigured: boolean;
  senders: SupportSenderIdentity[];
}

export type OutboundDeliveryStatus =
  | "draft"
  | "pending"
  | "sending"
  | "accepted"
  | "sent"
  | "delivered"
  | "delivery_delayed"
  | "bounced"
  | "complained"
  | "failed"
  | "uncertain_delivery";

export interface CommunicationsSummary {
  sentTotal: number;
  draftsTotal: number;
  attentionTotal: number;
}

export interface ConversationMessage {
  _id: string;
  direction: "inbound" | "outbound";
  timestamp: string;
  fromName: string;
  fromEmail: string;
  to: string[];
  cc: string[];
  subject: string;
  textBody: string;
  sanitizedHtml?: string;
  snippet?: string;
  attachments: { safeFilename: string; contentType: string; size?: number }[];
  isRead: boolean;
  isArchived: boolean;
  deliveryStatus: OutboundDeliveryStatus | null;
  failureReason?: string;
  deliveredAt?: string;
}

export interface ConversationDetail {
  conversation: {
    _id: string;
    subject: string;
    primaryContactEmail: string;
    primaryContactName?: string;
    supportSenderEmail?: string;
    category: MailCategory;
    supportTicketId?: string | null;
    messageCount: number;
    unreadCount: number;
    isArchived: boolean;
    lastMessageAt: string;
  } | null;
  ticket: {
    _id: string;
    reference: string;
    status: string;
    priority: string;
    category: MailCategory;
    subject: string;
  } | null;
  messages: ConversationMessage[];
  pagination: { page: number; limit: number; total: number; totalPages: number };
}

export interface OutboundEmailItem {
  _id: string;
  localMessageId: string;
  resendEmailId?: string;
  conversationId?: string | null;
  supportTicketId?: string | null;
  replyToInboundEmailId?: string | null;
  fromAddress: SupportSenderAddress;
  fromName: string;
  to: string[];
  cc: string[];
  bcc?: string[];
  subject: string;
  snippet?: string;
  textBody?: string;
  sanitizedHtml?: string;
  deliveryStatus: OutboundDeliveryStatus;
  failureReason?: string;
  sentAt?: string;
  deliveredAt?: string;
  createdAt: string;
  updatedAt: string;
}

export interface OutboundEmailPage {
  items: OutboundEmailItem[];
  pagination: { page: number; limit: number; total: number; totalPages: number };
}

export interface ComposeEmailPayload {
  from: SupportSenderAddress;
  to: string[];
  cc?: string[];
  bcc?: string[];
  subject: string;
  htmlBody?: string;
  textBody?: string;
  draftId?: string;
  conversationId?: string;
  supportTicketId?: string;
  replyToInboundEmailId?: string;
}

export interface ReplyEmailPayload {
  from?: SupportSenderAddress;
  to?: string[];
  cc?: string[];
  bcc?: string[];
  subject?: string;
  htmlBody?: string;
  textBody?: string;
  draftId?: string;
  inboundEmailId?: string;
  conversationId?: string;
  supportTicketId?: string;
}

export interface SaveDraftPayload {
  draftId?: string;
  from?: SupportSenderAddress;
  to?: string[];
  cc?: string[];
  bcc?: string[];
  subject?: string;
  htmlBody?: string;
  textBody?: string;
  conversationId?: string;
  supportTicketId?: string;
  replyToInboundEmailId?: string;
}

const commRoot = "/admin/communications";

export const communicationsApi = adminApi.injectEndpoints({
  endpoints: (build) => ({
    supportSenders: build.query<SupportSendersResponse, void>({
      query: () => ({ url: `${commRoot}/senders` }),
      transformResponse: unwrapResponse<SupportSendersResponse>
    }),
    communicationsSummary: build.query<CommunicationsSummary, void>({
      query: () => ({ url: `${commRoot}/summary` }),
      transformResponse: unwrapResponse<CommunicationsSummary>,
      providesTags: ["Summary"]
    }),
    conversationDetail: build.query<ConversationDetail, { id: string; page?: number; limit?: number }>({
      query: ({ id, page = 1, limit = 50 }) => ({
        url: `${commRoot}/conversations/${id}`,
        params: { page, limit }
      }),
      transformResponse: unwrapResponse<ConversationDetail>,
      providesTags: ["Message"]
    }),
    conversationByInbound: build.query<ConversationDetail, string>({
      query: (id) => ({ url: `${commRoot}/conversations/by-inbound/${id}` }),
      transformResponse: unwrapResponse<ConversationDetail>,
      providesTags: ["Message"]
    }),
    conversationByTicket: build.query<ConversationDetail, string>({
      query: (id) => ({ url: `${commRoot}/conversations/by-ticket/${id}` }),
      transformResponse: unwrapResponse<ConversationDetail>,
      providesTags: ["Message"]
    }),
    sentEmails: build.query<OutboundEmailPage, { page: number; limit: number; status?: OutboundDeliveryStatus; search?: string }>({
      query: (params) => ({ url: `${commRoot}/sent`, params }),
      transformResponse: unwrapResponse<OutboundEmailPage>,
      providesTags: ["List"]
    }),
    draftEmails: build.query<OutboundEmailPage, { page: number; limit: number }>({
      query: (params) => ({ url: `${commRoot}/drafts`, params }),
      transformResponse: unwrapResponse<OutboundEmailPage>,
      providesTags: ["List"]
    }),
    composeSupportEmail: build.mutation<OutboundEmailItem, ComposeEmailPayload>({
      query: (body) => ({ url: `${commRoot}/compose`, method: "POST", body }),
      transformResponse: unwrapResponse<OutboundEmailItem>,
      invalidatesTags: ["List", "Summary", "Message"]
    }),
    replySupportEmail: build.mutation<OutboundEmailItem, ReplyEmailPayload>({
      query: (body) => ({ url: `${commRoot}/reply`, method: "POST", body }),
      transformResponse: unwrapResponse<OutboundEmailItem>,
      invalidatesTags: ["List", "Summary", "Message"]
    }),
    retryOutboundEmail: build.mutation<OutboundEmailItem, string>({
      query: (id) => ({ url: `${commRoot}/messages/${id}/retry`, method: "POST" }),
      transformResponse: unwrapResponse<OutboundEmailItem>,
      invalidatesTags: ["List", "Summary", "Message"]
    }),
    saveSupportDraft: build.mutation<OutboundEmailItem, SaveDraftPayload>({
      query: (body) => ({ url: `${commRoot}/drafts`, method: "POST", body }),
      transformResponse: unwrapResponse<OutboundEmailItem>,
      invalidatesTags: ["List", "Summary"]
    }),
    updateSupportDraft: build.mutation<OutboundEmailItem, SaveDraftPayload & { draftId: string }>({
      query: ({ draftId, ...body }) => ({ url: `${commRoot}/drafts/${draftId}`, method: "PATCH", body }),
      transformResponse: unwrapResponse<OutboundEmailItem>,
      invalidatesTags: ["List", "Summary"]
    }),
    discardSupportDraft: build.mutation<{ deleted: true; id: string }, string>({
      query: (id) => ({ url: `${commRoot}/drafts/${id}`, method: "DELETE" }),
      transformResponse: unwrapResponse<{ deleted: true; id: string }>,
      invalidatesTags: ["List", "Summary"]
    })
  })
});

export const {
  useSupportSendersQuery,
  useCommunicationsSummaryQuery,
  useConversationDetailQuery,
  useConversationByInboundQuery,
  useConversationByTicketQuery,
  useSentEmailsQuery,
  useDraftEmailsQuery,
  useComposeSupportEmailMutation,
  useReplySupportEmailMutation,
  useRetryOutboundEmailMutation,
  useSaveSupportDraftMutation,
  useUpdateSupportDraftMutation,
  useDiscardSupportDraftMutation
} = communicationsApi;
