import { baseApi, unwrapResponse } from "../../services/baseApi";
import type { ApiResponse } from "../../types/api";
import type {
  CreateSynthesisInput,
  PublicSynthesisDocument,
  PublicSynthesisListQuery,
  PublicSynthesisListResponse,
  PublicSynthesisSummary,
  SourceSelectionInputItem,
  SynthesisAnalyzeResponse,
  SynthesisAssistAction,
  SynthesisAssistResponse,
  SynthesisCollectionDetailResponse,
  SynthesisCollectionSummary,
  SynthesisDashboardResponse,
  SynthesisDetailResponse,
  SynthesisDocument,
  SynthesisGenerateResponse,
  SynthesisPreviewResponse,
  SynthesisPublishResponse,
  SynthesisSourcesQuery,
  SynthesisSourcesResponse,
  SynthesisStatus,
  SynthesisTone,
  UpdateSynthesisDocumentInput,
  UpdateSynthesisSourcesInput
} from "./synthesis.types";

export const SYNTHESIS_AI_TIMEOUT_MS = 75_000;

const createClientRequestId = () =>
  `syn_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 8)}`;

export const synthesisApi = baseApi.injectEndpoints({
  endpoints: (builder) => ({
    synthesisDashboard: builder.query<
      SynthesisDashboardResponse,
      { status?: SynthesisStatus; page?: number; limit?: number } | void
    >({
      query: (params) => ({
        url: "/synthesis",
        params: params ?? undefined
      }),
      transformResponse: (response: ApiResponse<SynthesisDashboardResponse>) => unwrapResponse(response),
      providesTags: ["Synthesis", "SynthesisCollection"]
    }),

    synthesisSources: builder.query<SynthesisSourcesResponse, SynthesisSourcesQuery | void>({
      query: (params) => ({
        url: "/synthesis/sources",
        params: params ?? undefined
      }),
      transformResponse: (response: ApiResponse<SynthesisSourcesResponse>) => unwrapResponse(response),
      providesTags: ["Highlight", "Note"]
    }),

    synthesisCollections: builder.query<SynthesisCollectionSummary[], void>({
      query: () => "/synthesis/collections",
      transformResponse: (response: ApiResponse<SynthesisCollectionSummary[]>) => unwrapResponse(response),
      providesTags: ["SynthesisCollection"]
    }),

    synthesisCollectionDetail: builder.query<SynthesisCollectionDetailResponse, string>({
      query: (id) => `/synthesis/collections/${id}`,
      transformResponse: (response: ApiResponse<SynthesisCollectionDetailResponse>) => unwrapResponse(response),
      providesTags: (_result, _error, id) => [{ type: "SynthesisCollection", id }]
    }),

    createSynthesisCollection: builder.mutation<
      SynthesisCollectionSummary,
      { name: string; description?: string; items: SourceSelectionInputItem[] }
    >({
      query: (body) => ({
        url: "/synthesis/collections",
        method: "POST",
        body
      }),
      transformResponse: (response: ApiResponse<SynthesisCollectionSummary>) => unwrapResponse(response),
      invalidatesTags: ["SynthesisCollection", "Synthesis"]
    }),

    updateSynthesisCollection: builder.mutation<
      SynthesisCollectionSummary,
      { id: string; name?: string; description?: string; items?: SourceSelectionInputItem[] }
    >({
      query: ({ id, ...body }) => ({
        url: `/synthesis/collections/${id}`,
        method: "PATCH",
        body
      }),
      transformResponse: (response: ApiResponse<SynthesisCollectionSummary>) => unwrapResponse(response),
      invalidatesTags: (_result, _error, { id }) => [
        { type: "SynthesisCollection", id },
        "SynthesisCollection",
        "Synthesis"
      ]
    }),

    deleteSynthesisCollection: builder.mutation<null, string>({
      query: (id) => ({
        url: `/synthesis/collections/${id}`,
        method: "DELETE"
      }),
      transformResponse: (response: ApiResponse<null>) => unwrapResponse(response),
      invalidatesTags: ["SynthesisCollection", "Synthesis"]
    }),

    createSynthesis: builder.mutation<SynthesisDetailResponse, CreateSynthesisInput>({
      query: (body) => ({
        url: "/synthesis",
        method: "POST",
        body
      }),
      transformResponse: (response: ApiResponse<SynthesisDetailResponse>) => unwrapResponse(response),
      invalidatesTags: ["Synthesis", "SynthesisCollection"]
    }),

    synthesisById: builder.query<SynthesisDetailResponse, string>({
      query: (id) => `/synthesis/${id}`,
      transformResponse: (response: ApiResponse<SynthesisDetailResponse>) => unwrapResponse(response),
      providesTags: (_result, _error, id) => [{ type: "Synthesis", id }]
    }),

    updateSynthesisSources: builder.mutation<
      SynthesisDetailResponse,
      { id: string; body: UpdateSynthesisSourcesInput }
    >({
      query: ({ id, body }) => ({
        url: `/synthesis/${id}/sources`,
        method: "PATCH",
        body
      }),
      transformResponse: (response: ApiResponse<SynthesisDetailResponse>) => unwrapResponse(response),
      async onQueryStarted({ id }, { dispatch, queryFulfilled }) {
        try {
          const { data } = await queryFulfilled;
          dispatch(
            synthesisApi.util.updateQueryData("synthesisById", id, () => data)
          );
        } catch {
          // Handled by caller error toast/alert
        }
      },
      invalidatesTags: (_result, _error, { id }) => [{ type: "Synthesis", id }, "Synthesis"]
    }),

    updateSynthesisDocument: builder.mutation<
      SynthesisDocument,
      { id: string; body: UpdateSynthesisDocumentInput }
    >({
      query: ({ id, body }) => ({
        url: `/synthesis/${id}`,
        method: "PATCH",
        body
      }),
      transformResponse: (response: ApiResponse<SynthesisDocument>) => unwrapResponse(response),
      invalidatesTags: (_result, _error, { id }) => [{ type: "Synthesis", id }, "Synthesis"]
    }),

    analyzeSynthesisSources: builder.mutation<
      SynthesisAnalyzeResponse,
      { id: string; focusTopic?: string; preserveAccepted?: boolean; expectedRevision?: number }
    >({
      query: ({ id, ...body }) => {
        const clientRequestId = createClientRequestId();
        return {
          url: `/synthesis/${id}/analyze`,
          method: "POST",
          body: { ...body, clientRequestId },
          headers: { "X-Request-Id": clientRequestId },
          timeout: SYNTHESIS_AI_TIMEOUT_MS
        };
      },
      transformResponse: (response: ApiResponse<SynthesisAnalyzeResponse>) => unwrapResponse(response),
      async onQueryStarted({ id }, { dispatch, queryFulfilled }) {
        try {
          const { data } = await queryFulfilled;
          dispatch(
            synthesisApi.util.updateQueryData("synthesisById", id, (cached) => {
              if (cached && cached.synthesis.revision <= data.synthesis.revision) {
                cached.synthesis = data.synthesis;
              }
            })
          );
        } catch {
          // Handled by caller error banner/toast
        }
      },
      invalidatesTags: (_result, _error, { id }) => [{ type: "Synthesis", id }, "Synthesis"]
    }),

    generateSynthesisDraft: builder.mutation<
      SynthesisGenerateResponse,
      {
        id: string;
        customHeadings?: string[];
        tone?: SynthesisTone;
        includeReflectionPrompts?: boolean;
        replaceExistingSections?: boolean;
        expectedRevision?: number;
      }
    >({
      query: ({ id, ...body }) => {
        const clientRequestId = createClientRequestId();
        return {
          url: `/synthesis/${id}/generate`,
          method: "POST",
          body: { ...body, clientRequestId },
          headers: { "X-Request-Id": clientRequestId },
          timeout: SYNTHESIS_AI_TIMEOUT_MS
        };
      },
      transformResponse: (response: ApiResponse<SynthesisGenerateResponse>) => unwrapResponse(response),
      async onQueryStarted({ id }, { dispatch, queryFulfilled }) {
        try {
          const { data } = await queryFulfilled;
          dispatch(
            synthesisApi.util.updateQueryData("synthesisById", id, (cached) => {
              if (cached && cached.synthesis.revision <= data.synthesis.revision) {
                cached.synthesis = data.synthesis;
              }
            })
          );
        } catch {
          // Handled by caller error banner/toast
        }
      },
      invalidatesTags: (_result, _error, { id }) => [{ type: "Synthesis", id }, "Synthesis"]
    }),

    assistSynthesisSection: builder.mutation<
      SynthesisAssistResponse,
      {
        id: string;
        action: SynthesisAssistAction;
        sectionId?: string;
        secondarySectionId?: string;
        selectedText?: string;
        customPrompt?: string;
      }
    >({
      query: ({ id, ...body }) => {
        const clientRequestId = createClientRequestId();
        return {
          url: `/synthesis/${id}/assist`,
          method: "POST",
          body: { ...body, clientRequestId },
          headers: { "X-Request-Id": clientRequestId },
          timeout: SYNTHESIS_AI_TIMEOUT_MS
        };
      },
      transformResponse: (response: ApiResponse<SynthesisAssistResponse>) => unwrapResponse(response)
    }),

    synthesisPreview: builder.query<SynthesisPreviewResponse, string>({
      query: (id) => `/synthesis/${id}/preview`,
      transformResponse: (response: ApiResponse<SynthesisPreviewResponse>) => unwrapResponse(response),
      providesTags: (_result, _error, id) => [{ type: "Synthesis", id }]
    }),

    publishSynthesis: builder.mutation<
      SynthesisPublishResponse,
      { id: string; tags?: string[]; includeReflection?: boolean; expectedRevision?: number }
    >({
      query: ({ id, ...body }) => ({
        url: `/synthesis/${id}/publish`,
        method: "POST",
        body
      }),
      transformResponse: (response: ApiResponse<SynthesisPublishResponse>) => unwrapResponse(response),
      invalidatesTags: (_result, _error, { id }) => [{ type: "Synthesis", id }, "Synthesis"]
    }),

    unpublishSynthesis: builder.mutation<SynthesisDocument, string>({
      query: (id) => ({
        url: `/synthesis/${id}/unpublish`,
        method: "POST"
      }),
      transformResponse: (response: ApiResponse<SynthesisDocument>) => unwrapResponse(response),
      invalidatesTags: (_result, _error, id) => [{ type: "Synthesis", id }, "Synthesis"]
    }),

    archiveSynthesis: builder.mutation<SynthesisDocument, string>({
      query: (id) => ({
        url: `/synthesis/${id}/archive`,
        method: "POST"
      }),
      transformResponse: (response: ApiResponse<SynthesisDocument>) => unwrapResponse(response),
      invalidatesTags: (_result, _error, id) => [{ type: "Synthesis", id }, "Synthesis"]
    }),

    restoreSynthesis: builder.mutation<SynthesisDocument, string>({
      query: (id) => ({
        url: `/synthesis/${id}/restore`,
        method: "POST"
      }),
      transformResponse: (response: ApiResponse<SynthesisDocument>) => unwrapResponse(response),
      invalidatesTags: (_result, _error, id) => [{ type: "Synthesis", id }, "Synthesis"]
    }),

    deleteSynthesis: builder.mutation<null, string>({
      query: (id) => ({
        url: `/synthesis/${id}`,
        method: "DELETE"
      }),
      transformResponse: (response: ApiResponse<null>) => unwrapResponse(response),
      invalidatesTags: ["Synthesis"]
    }),

    publicSyntheses: builder.query<PublicSynthesisListResponse, PublicSynthesisListQuery | void>({
      query: (params) => ({
        url: "/synthesis/public",
        params: params ?? undefined
      }),
      transformResponse: (response: ApiResponse<PublicSynthesisSummary[]>) => ({
        items: unwrapResponse(response),
        meta: response.meta
      }),
      providesTags: ["Synthesis"]
    }),

    publicSynthesisById: builder.query<PublicSynthesisDocument, string>({
      query: (id) => `/synthesis/public/${id}`,
      transformResponse: (response: ApiResponse<PublicSynthesisDocument>) => unwrapResponse(response),
      providesTags: (_result, _error, id) => [{ type: "Synthesis", id: `public-${id}` }]
    })
  }),
  overrideExisting: false
});

export const {
  useSynthesisDashboardQuery,
  useSynthesisSourcesQuery,
  useSynthesisCollectionsQuery,
  useSynthesisCollectionDetailQuery,
  useCreateSynthesisCollectionMutation,
  useUpdateSynthesisCollectionMutation,
  useDeleteSynthesisCollectionMutation,
  useCreateSynthesisMutation,
  useSynthesisByIdQuery,
  useUpdateSynthesisSourcesMutation,
  useUpdateSynthesisDocumentMutation,
  useAnalyzeSynthesisSourcesMutation,
  useGenerateSynthesisDraftMutation,
  useAssistSynthesisSectionMutation,
  useSynthesisPreviewQuery,
  useLazySynthesisPreviewQuery,
  usePublishSynthesisMutation,
  useUnpublishSynthesisMutation,
  useArchiveSynthesisMutation,
  useRestoreSynthesisMutation,
  useDeleteSynthesisMutation,
  usePublicSynthesesQuery,
  usePublicSynthesisByIdQuery
} = synthesisApi;
