import { baseApi, unwrapResponse } from "../../services/baseApi";
import type { ApiResponse, PaginationQuery } from "../../types/api";
import type { ContentVisibility, ImageAsset, Post, PostType } from "../../types/models";
export const POST_TITLE_MAX_LENGTH = 120;
export const POST_BODY_MAX_LENGTH = 5000;
export const POST_MAX_SOURCES = 5;

export type CreatePostSourceInput =
  | {
      sourceId?: string;
      kind: "upwrite_article";
      articleId: string;
    }
  | {
      sourceId?: string;
      kind: "external_link";
      url: string;
      title?: string;
      siteName?: string;
      authorName?: string;
      excerpt?: string;
    };

export interface CreatePostInput {
  title?: string;
  type?: PostType;
  body: string;
  visibility?: ContentVisibility;
  tags?: string[];
  media?: ImageAsset[];
  sources?: CreatePostSourceInput[];
}

export interface PreviewExternalSourceResponse {
  status: "ready" | "unavailable";
  url: string;
  dedupeKey: string;
  hostname: string;
  title: string;
  siteName?: string;
  authorName?: string;
  excerpt?: string;
  message?: string;
}

export interface ResolvedArticleSourceResponse {
  articleId: string;
  available: boolean;
  title?: string;
  slug?: string;
  readingTimeMinutes?: number;
  author?: {
    _id: string;
    name: string;
    username: string;
    avatar?: ImageAsset;
  };
}

export const postsApi = baseApi.injectEndpoints({
  endpoints: (builder) => ({
    posts: builder.query<Post[], (PaginationQuery & { author?: string; authorId?: string }) | void>({
      query: (params) => ({ url: "/posts", params: params ?? undefined }),
      transformResponse: (response: ApiResponse<Post[]>) => unwrapResponse(response),
      providesTags: ["Post"]
    }),
    post: builder.query<Post, string>({
      query: (id) => `/posts/${id}`,
      transformResponse: (response: ApiResponse<Post>) => unwrapResponse(response),
      providesTags: (_result, _error, id) => [{ type: "Post", id }]
    }),
    createPost: builder.mutation<Post, CreatePostInput>({
      query: (body) => ({ url: "/posts", method: "POST", body }),
      transformResponse: (response: ApiResponse<Post>) => unwrapResponse(response),
      invalidatesTags: ["Post", "Feed"]
    }),
    updatePost: builder.mutation<Post, { id: string; body: Partial<CreatePostInput> }>({
      query: ({ id, body }) => ({ url: `/posts/${id}`, method: "PATCH", body }),
      transformResponse: (response: ApiResponse<Post>) => unwrapResponse(response),
      invalidatesTags: (_result, _error, { id }) => [{ type: "Post", id }, "Feed"]
    }),
    deletePost: builder.mutation<null, string>({
      query: (id) => ({ url: `/posts/${id}`, method: "DELETE" }),
      transformResponse: (response: ApiResponse<null>) => unwrapResponse(response),
      invalidatesTags: ["Post", "Feed"]
    }),
    previewPostSource: builder.mutation<PreviewExternalSourceResponse, { url: string }>({
      query: (body) => ({ url: "/posts/sources/preview", method: "POST", body }),
      transformResponse: (response: ApiResponse<PreviewExternalSourceResponse>) => unwrapResponse(response)
    }),
    resolveArticleSource: builder.query<ResolvedArticleSourceResponse, { articleId?: string; url?: string }>({
      query: (params) => ({ url: "/posts/sources/resolve-article", params }),
      transformResponse: (response: ApiResponse<ResolvedArticleSourceResponse>) => unwrapResponse(response)
    })
  })
});

export const {
  usePostsQuery,
  usePostQuery,
  useCreatePostMutation,
  useUpdatePostMutation,
  useDeletePostMutation,
  usePreviewPostSourceMutation,
  useLazyResolveArticleSourceQuery
} = postsApi;
