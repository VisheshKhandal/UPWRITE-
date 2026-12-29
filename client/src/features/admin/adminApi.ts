import { createApi, type BaseQueryFn, type FetchArgs, type FetchBaseQueryError } from "@reduxjs/toolkit/query/react";
import type { RootState } from "../../app/store";
import { baseQueryWithRefresh, unwrapResponse } from "../../services/baseApi";
import { denyStudio } from "../auth/authSlice";

export type MailCategory = "support" | "feedback" | "bug_reports" | "general_enquiries" | "unclassified";

export interface MailItem {
  _id: string;
  fromName?: string;
  fromEmail: string;
  to: string[];
  category: MailCategory;
  subject: string;
  snippet?: string;
  attachments: { safeFilename: string; contentType: string; size?: number }[];
  receivedAt: string;
  isRead: boolean;
  isArchived: boolean;
}

export interface MailDetail extends MailItem {
  textBody?: string;
  receivedFor?: string[];
}

export interface MailFilters {
  page: number;
  limit: number;
  category?: MailCategory;
  isRead?: boolean;
  isArchived?: boolean;
  search?: string;
}

export interface MailPage {
  items: MailItem[];
  pagination: { page: number; limit: number; total: number; totalPages: number };
}

export interface MailSummary {
  activeTotal: number;
  unreadTotal: number;
  archivedTotal: number;
  categories: Record<MailCategory, { count: number; unread: number }>;
}

export const canAccessStudio = (auth: RootState["auth"]) =>
  Boolean(auth.accessToken && auth.user?.role === "admin" && !auth.studioDenied);

export const studioBaseQuery: BaseQueryFn<FetchArgs, unknown, FetchBaseQueryError> = async (args, api, options) => {
  const getAuth = () => (api.getState() as RootState).auth;
  const { sessionEpoch, user } = getAuth();
  const forbidden = { error: { status: 403 as const, data: null } };
  if (!canAccessStudio(getAuth())) return forbidden;
  const result = await baseQueryWithRefresh({ ...args, cache: "no-store", timeout: 15000 }, api, options);
  if (getAuth().sessionEpoch !== sessionEpoch || getAuth().user?._id !== user?._id) return forbidden;
  if (result.error?.status === 403 || result.error?.status === 401) {
    api.dispatch(denyStudio());
  }
  return canAccessStudio(getAuth()) ? result : forbidden;
};

const root = "/admin/inbound-emails";
const messageTag = (id: string) => ({ type: "Message" as const, id });

export const adminApi = createApi({
  reducerPath: "studioApi",
  baseQuery: studioBaseQuery,
  // Studio is an in-memory workspace. Unsubscribed results are removed immediately.
  keepUnusedDataFor: 0,
  refetchOnFocus: true,
  refetchOnReconnect: true,
  tagTypes: ["Message", "List", "Summary"],
  endpoints: (build) => ({
    studioSummary: build.query<MailSummary, void>({
      query: () => ({ url: `${root}/summary` }),
      transformResponse: unwrapResponse<MailSummary>,
      providesTags: ["Summary"]
    }),
    studioMessages: build.query<MailPage, MailFilters>({
      query: (params) => ({ url: root, params }),
      transformResponse: unwrapResponse<MailPage>,
      providesTags: ["List"]
    }),
    studioMessage: build.query<MailDetail, string>({
      query: (id) => ({ url: `${root}/${id}` }),
      transformResponse: unwrapResponse<MailDetail>,
      providesTags: (_result, _error, id) => [messageTag(id)]
    }),
    setStudioRead: build.mutation<MailDetail, { id: string; isRead: boolean }>({
      query: ({ id, isRead }) => ({ url: `${root}/${id}/read`, method: "PATCH", body: { isRead } }),
      transformResponse: unwrapResponse<MailDetail>,
      invalidatesTags: (_result, _error, { id }) => ["List", "Summary", messageTag(id)],
      async onQueryStarted({ id, isRead }, { dispatch, queryFulfilled }) {
        const patch = dispatch(adminApi.util.updateQueryData("studioMessage", id, (draft) => {
          draft.isRead = isRead;
        }));
        try {
          await queryFulfilled;
        } catch {
          patch.undo();
        }
      }
    }),
    setStudioArchived: build.mutation<MailDetail, { id: string; isArchived: boolean }>({
      query: ({ id, isArchived }) => ({ url: `${root}/${id}/archive`, method: "PATCH", body: { isArchived } }),
      transformResponse: unwrapResponse<MailDetail>,
      invalidatesTags: (_result, _error, { id }) => ["List", "Summary", messageTag(id)]
    })
  })
});

export const {
  useStudioSummaryQuery,
  useStudioMessagesQuery,
  useStudioMessageQuery,
  useSetStudioReadMutation,
  useSetStudioArchivedMutation
} = adminApi;
