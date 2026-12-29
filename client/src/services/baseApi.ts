import { createApi, fetchBaseQuery, type BaseQueryFn, type FetchArgs, type FetchBaseQueryError } from "@reduxjs/toolkit/query/react";
import type { RootState } from "../app/store";
import { logout, setCredentials } from "../features/auth/authSlice";
import type { ApiResponse } from "../types/api";

const API_URL = import.meta.env.VITE_API_URL ?? "/api/v1";

const rawBaseQuery = fetchBaseQuery({
  baseUrl: API_URL,
  credentials: "include",
  prepareHeaders: (headers, { getState }) => {
    const token = (getState() as RootState).auth.accessToken;

    if (token && !headers.has("authorization")) {
      headers.set("authorization", `Bearer ${token}`);
    }

    return headers;
  }
});

let pendingRefresh: { epoch: number; promise: Promise<string | undefined> } | undefined;

export const baseQueryWithRefresh: BaseQueryFn<string | FetchArgs, unknown, FetchBaseQueryError> = async (
  args,
  api,
  extraOptions
) => {
  const url = typeof args === "string" ? args : args.url;
  const getAuth = () => (api.getState() as RootState).auth;
  const { sessionEpoch, accessToken } = getAuth();
  if (url === "/auth/logout" || url === "/auth/logout-all") {
    await pendingRefresh?.promise;
  }
  let result = await rawBaseQuery(args, api, extraOptions);
  const isRefreshRequest = url === "/auth/refresh";
  const hasSessionToken = Boolean(accessToken);
  const isPendingVerificationEndpoint = url === "/auth/verify-email" || url === "/auth/verification/resend";
  const skipAuthRefresh =
    isRefreshRequest ||
    url === "/auth/login" ||
    url === "/auth/register" ||
    url === "/auth/2fa/verify" ||
    url === "/auth/email-login/request" ||
    url === "/auth/email-login/resend" ||
    url === "/auth/email-login/verify" ||
    (!hasSessionToken && isPendingVerificationEndpoint);

  if (result.error?.status === 401 && !skipAuthRefresh && sessionEpoch === getAuth().sessionEpoch && !api.signal.aborted) {
    if (getAuth().accessToken === accessToken) {
      if (pendingRefresh?.epoch !== sessionEpoch) {
        // Refresh is shared across queries and must survive an individual query being cancelled.
        const signal = new AbortController().signal;
        const promise = (async () => {
          const refreshResult = await rawBaseQuery(
            { url: "/auth/refresh", method: "POST", cache: "no-store", timeout: 10000 },
            { ...api, signal },
            extraOptions
          );
          if (sessionEpoch !== getAuth().sessionEpoch) return;
          const response = refreshResult.data as ApiResponse<{ accessToken: string }> | undefined;
          if (response?.data?.accessToken) {
            api.dispatch(setCredentials({ accessToken: response.data.accessToken }));
            return response.data.accessToken;
          }
          api.dispatch(logout());
        })();
        pendingRefresh = { epoch: sessionEpoch, promise };
        void promise.finally(() => {
          if (pendingRefresh?.promise === promise) pendingRefresh = undefined;
        });
      }
      await pendingRefresh.promise;
    }
    if (sessionEpoch === getAuth().sessionEpoch && getAuth().accessToken && !api.signal.aborted) {
      result = await rawBaseQuery(args, api, extraOptions);
    }
  }

  if (result.error?.status === 401 && isRefreshRequest && sessionEpoch === getAuth().sessionEpoch) {
    api.dispatch(logout());
  }

  return result;
};

export const baseApi = createApi({
  reducerPath: "api",
  baseQuery: baseQueryWithRefresh,
  // Reload visible data after the connection comes back (pairs with the offline banner).
  refetchOnReconnect: true,
  tagTypes: [
    "Auth",
    "User",
    "Profile",
    "Feed",
    "Post",
    "Article",
    "Comment",
    "Bookmark",
    "Collection",
    "Saved",
    "Explore",
    "Notification",
    "Search",
    "Settings",
    "Highlight",
    "Note",
    "Flashcard",
    "StudyPack",
    "ReadingProgress",
    "KnowledgeArea",
    "Contact",
    "Synthesis",
    "SynthesisCollection"
  ],
  endpoints: () => ({})
});

export const unwrapResponse = <T>(response: ApiResponse<T>) => response.data;
