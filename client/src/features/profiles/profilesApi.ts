import { baseApi, unwrapResponse } from "../../services/baseApi";
import type { ApiResponse, PaginationQuery } from "../../types/api";
import type { ImageAsset, User } from "../../types/models";

export interface FollowUserSummary {
  _id: string;
  name: string;
  username: string;
  avatar?: ImageAsset;
  bio?: string;
}

export interface FollowConnectionItem {
  _id: string;
  follower?: FollowUserSummary;
  following?: FollowUserSummary;
  createdAt?: string;
}

export interface UpdateProfileInput {
  name?: string;
  bio?: string;
  skills?: string[];
  interests?: string[];
  socialLinks?: User["socialLinks"];
}

export type PortfolioArtifactKind = "article" | "synthesis";

export interface PublicPortfolioArtifact {
  kind: PortfolioArtifactKind;
  _id: string;
  title: string;
  summary: string;
  slug?: string;
  authorUsername: string;
  tags: string[];
  readingTimeMinutes?: number;
  sectionsCount?: number;
  publishedAt?: string;
}

export interface PublicPortfolioTopicEvidence {
  topic: string;
  artifacts: PublicPortfolioArtifact[];
}

export interface PublicPortfolioResponse {
  enabled: boolean;
  description: string;
  topics: string[];
  topicEvidence: PublicPortfolioTopicEvidence[];
  featured: PublicPortfolioArtifact[];
  recentArtifacts: PublicPortfolioArtifact[];
}

export interface PortfolioFeaturedRef {
  kind: PortfolioArtifactKind;
  id: string;
}

export interface OwnerPortfolioWorkspaceResponse {
  settings: {
    enabled: boolean;
    description: string;
    topics: string[];
    featuredArtifacts: PortfolioFeaturedRef[];
  };
  eligibleArtifacts: PublicPortfolioArtifact[];
  suggestedTopics: string[];
}

export interface UpdatePortfolioInput {
  enabled?: boolean;
  description?: string;
  topics?: string[];
  featuredArtifacts?: PortfolioFeaturedRef[];
}

export const profilesApi = baseApi.injectEndpoints({
  endpoints: (builder) => ({
    profile: builder.query<User, string>({
      query: (username) => `/profiles/${username}`,
      transformResponse: (response: ApiResponse<User>) => unwrapResponse(response),
      providesTags: (_result, _error, username) => [{ type: "Profile", id: username }]
    }),
    updateProfile: builder.mutation<User, UpdateProfileInput>({
      query: (body) => ({ url: "/profiles/me", method: "PATCH", body }),
      transformResponse: (response: ApiResponse<User>) => unwrapResponse(response),
      invalidatesTags: ["Profile", "Auth", "User"]
    }),
    publicPortfolio: builder.query<PublicPortfolioResponse, string>({
      query: (username) => `/profiles/${username}/portfolio`,
      transformResponse: (response: ApiResponse<PublicPortfolioResponse>) => unwrapResponse(response),
      providesTags: (_result, _error, username) => [
        { type: "Profile", id: `portfolio-${username}` },
        "Article",
        "Synthesis"
      ]
    }),
    ownerPortfolioWorkspace: builder.query<OwnerPortfolioWorkspaceResponse, void>({
      query: () => "/profiles/me/portfolio",
      transformResponse: (response: ApiResponse<OwnerPortfolioWorkspaceResponse>) => unwrapResponse(response),
      providesTags: ["Profile", "Article", "Synthesis"]
    }),
    updatePortfolio: builder.mutation<OwnerPortfolioWorkspaceResponse["settings"], UpdatePortfolioInput>({
      query: (body) => ({ url: "/profiles/me/portfolio", method: "PATCH", body }),
      transformResponse: (response: ApiResponse<OwnerPortfolioWorkspaceResponse["settings"]>) =>
        unwrapResponse(response),
      invalidatesTags: ["Profile", "Auth", "User"]
    }),
    followers: builder.query<FollowConnectionItem[], { id: string } & PaginationQuery>({
      query: ({ id, ...params }) => ({ url: `/follows/${id}/followers`, params }),
      transformResponse: (response: ApiResponse<FollowConnectionItem[]>) => unwrapResponse(response),
      providesTags: ["Profile"]
    }),
    following: builder.query<FollowConnectionItem[], { id: string } & PaginationQuery>({
      query: ({ id, ...params }) => ({ url: `/follows/${id}/following`, params }),
      transformResponse: (response: ApiResponse<FollowConnectionItem[]>) => unwrapResponse(response),
      providesTags: ["Profile"]
    }),
    follow: builder.mutation<{ following: boolean; changed: boolean }, { id: string; username?: string }>({
      query: ({ id }) => ({ url: `/follows/${id}`, method: "POST" }),
      transformResponse: (response: ApiResponse<{ following: boolean; changed: boolean }>) => unwrapResponse(response),
      async onQueryStarted({ username }, { dispatch, queryFulfilled }) {
        const patch = username
          ? dispatch(
              profilesApi.util.updateQueryData("profile", username, (draft) => {
                draft.isFollowing = true;
                if (draft.stats) draft.stats.followersCount += 1;
              })
            )
          : null;
        try {
          await queryFulfilled;
        } catch {
          patch?.undo();
        }
      },
      invalidatesTags: ["Profile", "Feed", "Article", "Post", "Saved", "Explore", "Search"]
    }),
    unfollow: builder.mutation<{ following: boolean; changed: boolean }, { id: string; username?: string }>({
      query: ({ id }) => ({ url: `/follows/${id}`, method: "DELETE" }),
      transformResponse: (response: ApiResponse<{ following: boolean; changed: boolean }>) => unwrapResponse(response),
      async onQueryStarted({ username }, { dispatch, queryFulfilled }) {
        const patch = username
          ? dispatch(
              profilesApi.util.updateQueryData("profile", username, (draft) => {
                draft.isFollowing = false;
                if (draft.stats) draft.stats.followersCount = Math.max(0, draft.stats.followersCount - 1);
              })
            )
          : null;
        try {
          await queryFulfilled;
        } catch {
          patch?.undo();
        }
      },
      invalidatesTags: ["Profile", "Feed", "Article", "Post", "Saved", "Explore", "Search"]
    })
  })
});

export const {
  useProfileQuery,
  useUpdateProfileMutation,
  usePublicPortfolioQuery,
  useOwnerPortfolioWorkspaceQuery,
  useUpdatePortfolioMutation,
  useFollowersQuery,
  useFollowingQuery,
  useFollowMutation,
  useUnfollowMutation
} = profilesApi;
