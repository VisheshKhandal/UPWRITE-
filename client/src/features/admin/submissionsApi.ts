import { unwrapResponse } from "../../services/baseApi";
import { adminApi, type MailCategory } from "./adminApi";
import type { ConversationDetail, OutboundEmailItem, SupportSenderAddress } from "./communicationsApi";

export type SubmissionType = "bug_report" | "feature_request" | "general_feedback" | "support_request" | "creator_contact";
export type SubmissionStatus = "open" | "in_review" | "planned" | "resolved" | "closed" | "spam";

export interface SubmissionItem {
  _id: string;
  type: SubmissionType;
  status: SubmissionStatus;
  priority: "low" | "medium" | "high" | "urgent";
  name?: string;
  email: string;
  title?: string;
  message: string;
  source: "in_app" | "in_app_feedback";
  studioCategory: MailCategory;
  isRead: boolean;
  isArchived: boolean;
  supportTicketId?: string | null;
  conversationId?: string | null;
  emailDelivery?: {
    confirmationStatus?: "pending" | "sent" | "failed" | "skipped";
    adminNotificationStatus?: "pending" | "sent" | "failed" | "skipped";
    lastError?: string;
  };
  createdAt: string;
  updatedAt: string;
}

export interface SubmissionDetail extends SubmissionItem {
  expectedBehavior?: string;
  actualBehavior?: string;
  expectedBenefit?: string;
  satisfactionRating?: number;
  screenshot?: { secureUrl?: string; url?: string };
  metadata?: {
    browser?: string;
    operatingSystem?: string;
    theme?: string;
    viewport?: string;
    currentRoute?: string;
    submittedAt?: string;
  };
  ticket?: {
    _id: string;
    reference: string;
    status: string;
    priority: string;
  } | null;
  conversation?: ConversationDetail | null;
}

export interface SubmissionSummary {
  activeTotal: number;
  unreadTotal: number;
  archivedTotal: number;
  types: Record<SubmissionType, { count: number; unread: number }>;
}

export interface SubmissionPage {
  items: SubmissionItem[];
  pagination: { page: number; limit: number; total: number; totalPages: number };
}

const root = "/admin/submissions";

export const submissionsApi = adminApi.injectEndpoints({
  endpoints: (build) => ({
    submissionsSummary: build.query<SubmissionSummary, void>({
      query: () => ({ url: `${root}/summary` }),
      transformResponse: unwrapResponse<SubmissionSummary>,
      providesTags: ["Summary"]
    }),
    submissionsList: build.query<
      SubmissionPage,
      { page: number; limit: number; type?: SubmissionType; status?: SubmissionStatus; isRead?: boolean; isArchived?: boolean; search?: string }
    >({
      query: (params) => ({ url: root, params }),
      transformResponse: unwrapResponse<SubmissionPage>,
      providesTags: ["List"]
    }),
    submissionDetail: build.query<SubmissionDetail, string>({
      query: (id) => ({ url: `${root}/${id}` }),
      transformResponse: unwrapResponse<SubmissionDetail>,
      providesTags: ["Message"]
    }),
    updateSubmissionStatus: build.mutation<SubmissionItem, { id: string; status: SubmissionStatus }>({
      query: ({ id, status }) => ({ url: `${root}/${id}/status`, method: "PATCH", body: { status } }),
      transformResponse: unwrapResponse<SubmissionItem>,
      invalidatesTags: ["List", "Summary", "Message"]
    }),
    setSubmissionRead: build.mutation<SubmissionItem, { id: string; isRead: boolean }>({
      query: ({ id, isRead }) => ({ url: `${root}/${id}/read`, method: "PATCH", body: { isRead } }),
      transformResponse: unwrapResponse<SubmissionItem>,
      invalidatesTags: ["List", "Summary", "Message"]
    }),
    setSubmissionArchived: build.mutation<SubmissionItem, { id: string; isArchived: boolean }>({
      query: ({ id, isArchived }) => ({ url: `${root}/${id}/archive`, method: "PATCH", body: { isArchived } }),
      transformResponse: unwrapResponse<SubmissionItem>,
      invalidatesTags: ["List", "Summary", "Message"]
    }),
    createTicketFromSubmission: build.mutation<{ _id: string; reference: string }, string>({
      query: (id) => ({ url: `${root}/${id}/ticket`, method: "POST" }),
      transformResponse: unwrapResponse<{ _id: string; reference: string }>,
      invalidatesTags: ["List", "Summary", "Message"]
    }),
    replyToSubmission: build.mutation<
      OutboundEmailItem,
      { id: string; from?: SupportSenderAddress; subject?: string; htmlBody?: string; textBody?: string }
    >({
      query: ({ id, ...body }) => ({ url: `${root}/${id}/reply`, method: "POST", body }),
      transformResponse: unwrapResponse<OutboundEmailItem>,
      invalidatesTags: ["List", "Summary", "Message"]
    })
  })
});

export const {
  useSubmissionsSummaryQuery,
  useSubmissionsListQuery,
  useSubmissionDetailQuery,
  useUpdateSubmissionStatusMutation,
  useSetSubmissionReadMutation,
  useSetSubmissionArchivedMutation,
  useCreateTicketFromSubmissionMutation,
  useReplyToSubmissionMutation
} = submissionsApi;
