import { baseApi, unwrapResponse } from "../../services/baseApi";
import {
  calculateSm2Review,
  formatIntervalLabel,
  type ReviewRating
} from "./spacedRepetition";

export { formatIntervalLabel, type ReviewRating };

export interface ReviewFlashcard {
  _id: string;
  article?: string;
  collection?: string;
  topics?: string[];
  articleMeta?: {
    title?: string;
    slug?: string;
    tags?: string[];
    authorUsername?: string;
  };
  front: string;
  back: string;
  sourceText?: string;
  difficulty: "easy" | "medium" | "hard";
  dueAt: string;
  lastReviewedAt?: string;
  interval: number;
  easeFactor: number;
  repetitions?: number;
  lapses?: number;
  createdAt: string;
}

export const nextReview = (card: ReviewFlashcard, rating: ReviewRating) =>
  calculateSm2Review(card, rating);

export type CreateFlashcardInput = {
  article?: string;
  collection?: string;
  topics?: string[];
  front: string;
  back: string;
  sourceText?: string;
  difficulty?: ReviewFlashcard["difficulty"];
};

export type UpdateFlashcardInput = {
  id: string;
  collection?: string | null;
  topics?: string[];
  front?: string;
  back?: string;
  sourceText?: string;
  difficulty?: ReviewFlashcard["difficulty"];
  dueAt?: string;
  lastReviewedAt?: string;
  interval?: number;
  easeFactor?: number;
  repetitions?: number;
  lapses?: number;
};

export const flashcardsApi = baseApi.injectEndpoints({
  endpoints: (builder) => ({
    flashcards: builder.query<ReviewFlashcard[], { article?: string; due?: boolean; topic?: string } | void>({
      query: (params) => ({ url: "/flashcards", params: params ?? undefined }),
      transformResponse: unwrapResponse<ReviewFlashcard[]>,
      providesTags: ["Flashcard"]
    }),
    createFlashcard: builder.mutation<ReviewFlashcard, CreateFlashcardInput>({
      query: (body) => ({ url: "/flashcards", method: "POST", body }),
      transformResponse: unwrapResponse<ReviewFlashcard>,
      invalidatesTags: ["Flashcard"]
    }),
    updateFlashcard: builder.mutation<ReviewFlashcard, UpdateFlashcardInput>({
      query: ({ id, ...body }) => ({ url: `/flashcards/${id}`, method: "PATCH", body }),
      transformResponse: unwrapResponse<ReviewFlashcard>,
      invalidatesTags: ["Flashcard"]
    }),
    deleteFlashcard: builder.mutation<null, string>({
      query: (id) => ({ url: `/flashcards/${id}`, method: "DELETE" }),
      transformResponse: unwrapResponse<null>,
      invalidatesTags: ["Flashcard", "StudyPack"]
    })
  })
});

export const {
  useFlashcardsQuery,
  useCreateFlashcardMutation,
  useUpdateFlashcardMutation,
  useDeleteFlashcardMutation
} = flashcardsApi;
