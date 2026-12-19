import { baseApi, unwrapResponse } from "../../services/baseApi";
import type { LibraryHighlightArticle } from "../highlights/highlightsApi";

export interface ReaderNote {
  user?: string;
  _id: string;
  article: string;
  highlight?: string;
  body: string;
  visibility: "private" | "public";
  createdAt: string;
  updatedAt: string;
}

export interface LibraryReaderNote extends Omit<ReaderNote, "article"> {
  article: LibraryHighlightArticle | null;
  highlightQuote?: string;
  highlightColor?: string;
}

export const notesApi = baseApi.injectEndpoints({
  endpoints: (builder) => ({
    notes: builder.query<LibraryReaderNote[], { q?: string } | void>({
      query: (params) => ({ url: "/notes", params: params?.q ? { q: params.q } : undefined }),
      transformResponse: unwrapResponse<LibraryReaderNote[]>,
      providesTags: [{ type: "Note", id: "LIST" }]
    }),
    notesByArticle: builder.query<ReaderNote[], string>({
      query: (article) => ({ url: "/notes", params: { article } }),
      transformResponse: unwrapResponse<ReaderNote[]>,
      providesTags: (_result, _error, article) => [
        { type: "Note", id: article },
        { type: "Note", id: "LIST" }
      ]
    }),
    createNote: builder.mutation<ReaderNote, { article: string; body: string; highlight?: string; visibility?: "private" | "public" }>({
      query: (body) => ({ url: "/notes", method: "POST", body }),
      transformResponse: unwrapResponse<ReaderNote>,
      invalidatesTags: (_result, _error, body) => [
        { type: "Note", id: body.article },
        { type: "Note", id: "LIST" },
        { type: "Highlight", id: "LIST" }
      ]
    }),
    updateNote: builder.mutation<ReaderNote, Partial<ReaderNote> & { id: string; article?: string }>({
      query: ({ id, ...body }) => ({ url: `/notes/${id}`, method: "PATCH", body }),
      transformResponse: unwrapResponse<ReaderNote>,
      invalidatesTags: (_result, _error, body) => [
        ...(body.article ? [{ type: "Note" as const, id: body.article }] : []),
        { type: "Note", id: "LIST" }
      ]
    }),
    deleteNote: builder.mutation<unknown, { id: string; article?: string }>({
      query: ({ id }) => ({ url: `/notes/${id}`, method: "DELETE" }),
      invalidatesTags: (_result, _error, { article }) => [
        ...(article ? [{ type: "Note" as const, id: article }] : []),
        { type: "Note", id: "LIST" },
        { type: "Highlight", id: "LIST" }
      ]
    })
  })
});

export const {
  useNotesQuery,
  useNotesByArticleQuery,
  useCreateNoteMutation,
  useUpdateNoteMutation,
  useDeleteNoteMutation
} = notesApi;
