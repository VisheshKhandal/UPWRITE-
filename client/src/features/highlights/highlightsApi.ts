import { baseApi, unwrapResponse } from "../../services/baseApi";

export interface Highlight {
  user?: string;
  _id: string;
  article: string;
  text: string;
  color?: string;
  prefix?: string;
  suffix?: string;
  revision?: string;
  noteCount?: number;
  startOffset?: number;
  endOffset?: number;
  createdAt: string;
}

export interface LibraryHighlightArticle {
  _id: string;
  title: string;
  slug: string;
  tags?: string[];
  readingTimeMinutes?: number;
  author?: {
    _id: string;
    name: string;
    username: string;
    avatar?: { url?: string; secureUrl?: string };
  };
}

export interface LibraryHighlight extends Omit<Highlight, "article"> {
  article: LibraryHighlightArticle | null;
}

export const highlightsApi = baseApi.injectEndpoints({
  endpoints: (builder) => ({
    highlights: builder.query<LibraryHighlight[], { q?: string } | void>({
      query: (params) => ({ url: "/highlights", params: params?.q ? { q: params.q } : undefined }),
      transformResponse: unwrapResponse<LibraryHighlight[]>,
      providesTags: [{ type: "Highlight", id: "LIST" }]
    }),
    highlightsByArticle: builder.query<Highlight[], string>({
      query: (article) => ({ url: "/highlights", params: { article } }),
      transformResponse: unwrapResponse<Highlight[]>,
      providesTags: (_result, _error, article) => [
        { type: "Highlight", id: article },
        { type: "Highlight", id: "LIST" }
      ]
    }),
    createHighlight: builder.mutation<Highlight, Partial<Highlight> & { article: string; text: string }>({
      query: (body) => ({ url: "/highlights", method: "POST", body }),
      transformResponse: unwrapResponse<Highlight>,
      invalidatesTags: (_result, _error, body) => [
        { type: "Highlight", id: body.article },
        { type: "Highlight", id: "LIST" }
      ]
    }),
    deleteHighlight: builder.mutation<unknown, { id: string; article?: string }>({
      query: ({ id }) => ({ url: `/highlights/${id}`, method: "DELETE" }),
      invalidatesTags: (_result, _error, { article }) => [
        ...(article ? [{ type: "Highlight" as const, id: article }] : []),
        { type: "Highlight", id: "LIST" },
        { type: "Note", id: "LIST" }
      ]
    })
  })
});

export const {
  useHighlightsQuery,
  useHighlightsByArticleQuery,
  useCreateHighlightMutation,
  useDeleteHighlightMutation
} = highlightsApi;
