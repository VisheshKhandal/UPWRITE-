import { baseApi, unwrapResponse } from "../../services/baseApi";
import type { ApiResponse } from "../../types/api";
import type { User } from "../../types/models";

export interface VerificationDispatchMeta {
  sent: boolean;
  emailId?: string;
  cooldownSeconds: number;
  expiresMinutes: number;
}

export interface RegisterVerificationResult {
  requiresEmailVerification: true;
  verificationToken: string;
  user: User;
  verification?: VerificationDispatchMeta;
}

interface AuthResult {
  user: User;
  accessToken: string;
}

interface VerifyEmailResult {
  user: User;
  accessToken: string;
  alreadyVerified: boolean;
}

export interface EmailLoginChallengeResult {
  accepted: boolean;
  challengeToken: string;
  cooldownSeconds: number;
  expiresMinutes: number;
}

export type EmailLoginVerifyResult =
  | AuthResult
  | { requiresTwoFactor: true; challengeToken: string };

export type LoginResult =
  | AuthResult
  | { requiresTwoFactor: true; challengeToken: string }
  | {
      requiresEmailVerification: true;
      verificationToken: string;
      email: string;
      verificationEmailSent?: boolean;
      cooldownSeconds?: number;
    };

export const authApi = baseApi.injectEndpoints({
  endpoints: (builder) => ({
    register: builder.mutation<RegisterVerificationResult, { name: string; username: string; email: string; password: string }>({
      query: (body) => ({ url: "/auth/register", method: "POST", body }),
      transformResponse: (response: ApiResponse<RegisterVerificationResult>) => unwrapResponse(response)
    }),
    verifyEmail: builder.mutation<VerifyEmailResult, { code: string; verificationToken?: string }>({
      query: ({ code, verificationToken }) => ({
        url: "/auth/verify-email",
        method: "POST",
        body: { code },
        ...(verificationToken ? { headers: { authorization: `Bearer ${verificationToken}` } } : {})
      }),
      transformResponse: (response: ApiResponse<VerifyEmailResult>) => unwrapResponse(response),
      invalidatesTags: ["Auth", "User", "Settings"]
    }),
    resendVerificationEmail: builder.mutation<VerificationDispatchMeta, { verificationToken?: string } | void>({
      query: (arg) => ({
        url: "/auth/verification/resend",
        method: "POST",
        ...(arg && "verificationToken" in arg && arg.verificationToken
          ? { headers: { authorization: `Bearer ${arg.verificationToken}` } }
          : {})
      }),
      transformResponse: (response: ApiResponse<VerificationDispatchMeta>) => unwrapResponse(response),
      invalidatesTags: ["Settings"]
    }),
    login: builder.mutation<LoginResult, { emailOrUsername: string; password: string }>({
      query: (body) => ({ url: "/auth/login", method: "POST", body }),
      transformResponse: (response: ApiResponse<LoginResult>) => unwrapResponse(response)
    }),
    requestEmailLogin: builder.mutation<EmailLoginChallengeResult, { email: string }>({
      query: (body) => ({ url: "/auth/email-login/request", method: "POST", body }),
      transformResponse: (response: ApiResponse<EmailLoginChallengeResult>) => unwrapResponse(response)
    }),
    resendEmailLogin: builder.mutation<EmailLoginChallengeResult, { challengeToken: string }>({
      query: (body) => ({ url: "/auth/email-login/resend", method: "POST", body }),
      transformResponse: (response: ApiResponse<EmailLoginChallengeResult>) => unwrapResponse(response)
    }),
    verifyEmailLogin: builder.mutation<EmailLoginVerifyResult, { challengeToken: string; code: string }>({
      query: (body) => ({ url: "/auth/email-login/verify", method: "POST", body }),
      transformResponse: (response: ApiResponse<EmailLoginVerifyResult>) => unwrapResponse(response)
    }),
    verifyTwoFactorLogin: builder.mutation<
      | AuthResult
      | {
          requiresEmailVerification: true;
          verificationToken: string;
          email: string;
          verificationEmailSent?: boolean;
          cooldownSeconds?: number;
        },
      { challengeToken: string; code: string }
    >({
      query: (body) => ({ url: "/auth/2fa/verify", method: "POST", body }),
      transformResponse: (
        response: ApiResponse<
          | AuthResult
          | {
              requiresEmailVerification: true;
              verificationToken: string;
              email: string;
              verificationEmailSent?: boolean;
              cooldownSeconds?: number;
            }
        >
      ) => unwrapResponse(response)
    }),
    refresh: builder.mutation<{ accessToken: string }, void>({
      query: () => ({ url: "/auth/refresh", method: "POST" }),
      transformResponse: (response: ApiResponse<{ accessToken: string }>) => unwrapResponse(response)
    }),
    logoutUser: builder.mutation<null, void>({
      query: () => ({ url: "/auth/logout", method: "POST" }),
      transformResponse: (response: ApiResponse<null>) => unwrapResponse(response),
      invalidatesTags: ["Auth"]
    }),
    logoutAll: builder.mutation<null, void>({
      query: () => ({ url: "/auth/logout-all", method: "POST" }),
      transformResponse: (response: ApiResponse<null>) => unwrapResponse(response),
      invalidatesTags: ["Auth"]
    }),
    me: builder.query<User, void>({
      query: () => "/auth/me",
      transformResponse: (response: ApiResponse<User>) => unwrapResponse(response),
      providesTags: ["Auth", "User"]
    }),
    completeIntro: builder.mutation<{ introCompleted: boolean }, void>({
      query: () => ({ url: "/auth/intro", method: "POST" }),
      transformResponse: (response: ApiResponse<{ introCompleted: boolean }>) => unwrapResponse(response),
      invalidatesTags: ["Auth", "User"]
    }),
    forgotPassword: builder.mutation<null, { email: string }>({
      query: (body) => ({ url: "/auth/forgot-password", method: "POST", body }),
      transformResponse: (response: ApiResponse<null>) => unwrapResponse(response)
    }),
    resetPassword: builder.mutation<null, { token: string; password: string }>({
      query: (body) => ({ url: "/auth/reset-password", method: "POST", body }),
      transformResponse: (response: ApiResponse<null>) => unwrapResponse(response)
    })
  })
});

export const {
  useRegisterMutation,
  useVerifyEmailMutation,
  useResendVerificationEmailMutation,
  useLoginMutation,
  useRequestEmailLoginMutation,
  useResendEmailLoginMutation,
  useVerifyEmailLoginMutation,
  useVerifyTwoFactorLoginMutation,
  useRefreshMutation,
  useLogoutUserMutation,
  useLogoutAllMutation,
  useMeQuery,
  useLazyMeQuery,
  useCompleteIntroMutation,
  useForgotPasswordMutation,
  useResetPasswordMutation
} = authApi;
