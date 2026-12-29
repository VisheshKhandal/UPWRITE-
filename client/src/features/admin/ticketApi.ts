import { unwrapResponse } from "../../services/baseApi";
import { adminApi, type MailItem } from "./adminApi";

export const ticketStatuses = ["open", "in_progress", "waiting_for_user", "resolved", "closed"] as const;
export const ticketPriorities = ["low", "normal", "high", "urgent"] as const;
export const convertibleCategories = ["support", "feedback", "bug_reports"] as const;

export type TicketStatus = typeof ticketStatuses[number];
export type TicketPriority = typeof ticketPriorities[number];
export type TicketCategory = typeof convertibleCategories[number];
export type TicketRef = { _id: string; reference: string };
export type Ticket = TicketRef & {
  subject: string;
  originalEmail: string;
  contactName?: string;
  contactEmail: string;
  category: TicketCategory;
  status: TicketStatus;
  priority: TicketPriority;
  assignedTo: string | null;
  revision: number;
  resolvedAt?: string | null;
  closedAt?: string | null;
  createdAt: string;
  updatedAt: string;
};
export type TicketDetail = Ticket & { allowedStatuses: TicketStatus[] };
export type TicketSummary = { total: number; activeUnassigned: number; statuses: Record<TicketStatus, number> };
export type TicketAssignee = { _id: string; name: string; username: string };
export type TicketFilters = {
  status?: TicketStatus;
  priority?: TicketPriority;
  category?: TicketCategory;
  assignedTo?: string;
  search?: string;
  page: number;
  limit: number;
};
export type TicketPage<T> = { items: T[]; pagination: { page: number; limit: number; total: number; totalPages: number } };
type TicketThreadMessage = Pick<MailItem, "_id" | "subject" | "fromName" | "fromEmail" | "category" | "snippet" | "receivedAt">;
export type TicketConversation = { messages: TicketThreadMessage[]; suggestions: TicketThreadMessage[] };
export type TicketNote = { _id: string; at: string; authorName?: string; body: string };
export type TicketActivity = {
  _id: string;
  kind: "created" | "status_changed" | "resolved" | "closed" | "reopened" | "priority_changed" | "assignment_changed" | "note_added" | "email_linked";
  at: string;
  actorName?: string;
  from?: string;
  to?: string;
};

const root = "/admin/tickets";
const ticketTag = (id: string) => ({ type: "Ticket" as const, id });
const ticketEmailTag = (id: string) => ({ type: "TicketEmail" as const, id });
const changedTags = (id: string) => [ticketTag(id), "TicketList", "TicketSummary"] as const;
type Change = { id: string; revision: number };
type HistoryArgs = { id: string; page: number; limit: number };

const ticketApi = adminApi.enhanceEndpoints({
  addTagTypes: ["Ticket", "TicketList", "TicketSummary", "TicketEmail"]
}).injectEndpoints({
  endpoints: (build) => ({
    tickets: build.query<TicketPage<Ticket>, TicketFilters>({
      query: (params) => ({ url: root, params }),
      transformResponse: unwrapResponse<TicketPage<Ticket>>,
      providesTags: ["TicketList"]
    }),
    ticketSummary: build.query<TicketSummary, void>({
      query: () => ({ url: `${root}/summary` }),
      transformResponse: unwrapResponse<TicketSummary>,
      providesTags: ["TicketSummary"]
    }),
    ticketAssignees: build.query<TicketAssignee[], void>({
      query: () => ({ url: `${root}/assignees` }),
      transformResponse: unwrapResponse<TicketAssignee[]>
    }),
    ticketByEmail: build.query<TicketRef | null, string>({
      query: (id) => ({ url: `${root}/by-email/${id}` }),
      transformResponse: unwrapResponse<TicketRef | null>,
      providesTags: (_result, _error, id) => [ticketEmailTag(id)]
    }),
    ticketDetail: build.query<TicketDetail, string>({
      query: (id) => ({ url: `${root}/${id}` }),
      transformResponse: unwrapResponse<TicketDetail>,
      providesTags: (_result, _error, id) => [ticketTag(id)]
    }),
    createTicket: build.mutation<TicketRef, string>({
      query: (emailId) => ({ url: root, method: "POST", body: { emailId } }),
      transformResponse: unwrapResponse<TicketRef>,
      invalidatesTags: (_result, _error, emailId) => ["TicketList", "TicketSummary", ticketEmailTag(emailId)]
    }),
    setTicketStatus: build.mutation<TicketDetail, Change & { status: TicketStatus }>({
      query: ({ id, ...body }) => ({ url: `${root}/${id}/status`, method: "PATCH", body }),
      transformResponse: unwrapResponse<TicketDetail>,
      invalidatesTags: (_result, _error, { id }) => changedTags(id)
    }),
    setTicketPriority: build.mutation<TicketDetail, Change & { priority: TicketPriority }>({
      query: ({ id, ...body }) => ({ url: `${root}/${id}/priority`, method: "PATCH", body }),
      transformResponse: unwrapResponse<TicketDetail>,
      invalidatesTags: (_result, _error, { id }) => changedTags(id),
      async onQueryStarted({ id, priority, revision }, { dispatch, queryFulfilled }) {
        const patch = dispatch(ticketApi.util.updateQueryData("ticketDetail", id, (ticket) => {
          if (ticket.revision === revision) ticket.priority = priority;
        }));
        try {
          await queryFulfilled;
        } catch {
          patch.undo();
        }
      }
    }),
    assignTicket: build.mutation<TicketDetail, Change & { assignedTo: string | null }>({
      query: ({ id, ...body }) => ({ url: `${root}/${id}/assignment`, method: "PATCH", body }),
      transformResponse: unwrapResponse<TicketDetail>,
      invalidatesTags: (_result, _error, { id }) => changedTags(id)
    }),
    ticketNotes: build.query<TicketPage<TicketNote>, HistoryArgs>({
      query: ({ id, ...params }) => ({ url: `${root}/${id}/notes`, params }),
      transformResponse: unwrapResponse<TicketPage<TicketNote>>,
      providesTags: (_result, _error, { id }) => [ticketTag(id)]
    }),
    addTicketNote: build.mutation<TicketDetail, Change & { body: string }>({
      query: ({ id, ...body }) => ({ url: `${root}/${id}/notes`, method: "POST", body }),
      transformResponse: unwrapResponse<TicketDetail>,
      invalidatesTags: (_result, _error, { id }) => changedTags(id)
    }),
    ticketActivity: build.query<TicketPage<TicketActivity>, HistoryArgs>({
      query: ({ id, ...params }) => ({ url: `${root}/${id}/activity`, params }),
      transformResponse: unwrapResponse<TicketPage<TicketActivity>>,
      providesTags: (_result, _error, { id }) => [ticketTag(id)]
    }),
    ticketConversation: build.query<TicketConversation, string>({
      query: (id) => ({ url: `${root}/${id}/conversation` }),
      transformResponse: unwrapResponse<TicketConversation>,
      providesTags: (_result, _error, id) => [ticketTag(id), "TicketEmail"]
    }),
    linkTicketEmail: build.mutation<TicketDetail, Change & { emailId: string }>({
      query: ({ id, ...body }) => ({ url: `${root}/${id}/conversation`, method: "POST", body }),
      transformResponse: unwrapResponse<TicketDetail>,
      invalidatesTags: (_result, _error, { id, emailId }) => [...changedTags(id), ticketEmailTag(emailId)]
    })
  })
});

export const {
  useTicketsQuery, useTicketSummaryQuery, useTicketAssigneesQuery, useTicketByEmailQuery,
  useTicketDetailQuery, useCreateTicketMutation, useSetTicketStatusMutation, useSetTicketPriorityMutation,
  useAssignTicketMutation, useTicketNotesQuery, useAddTicketNoteMutation, useTicketActivityQuery,
  useTicketConversationQuery, useLinkTicketEmailMutation
} = ticketApi;
