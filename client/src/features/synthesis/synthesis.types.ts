import type { PaginationMeta, PaginationQuery } from "../../types/api";

export type SynthesisStatus = "draft" | "published" | "archived";
export type SynthesisVisibility = "private" | "public";
export type SynthesisContentOrigin = "ai" | "user" | "mixed";
export type SynthesisSourceItemType = "highlight" | "note";
export type SynthesisSuggestionStatus = "suggested" | "accepted" | "rejected";
export type SynthesisConnectionRelationship =
  | "related"
  | "similar"
  | "supporting"
  | "complementary"
  | "contradiction"
  | "dependency";

export type SynthesisTone = "analytical" | "explanatory" | "concise";

export type SynthesisAssistAction =
  | "explain-concept"
  | "connect-sections"
  | "find-repetition"
  | "improve-clarity"
  | "suggest-example"
  | "check-unsupported"
  | "suggest-questions";

export interface PassagePosition {
  startOffset?: number;
  endOffset?: number;
  prefix?: string;
  suffix?: string;
  revision?: number;
}

export interface SynthesisAuthorSummary {
  _id: string;
  name: string;
  username?: string;
  avatar?: string;
  bio?: string;
}

export interface SynthesisSourceItem {
  itemType: SynthesisSourceItemType;
  itemId: string;
  sourceType: "article";
  sourceId: string;
  selectedAt?: string;
}

export interface SourceSelectionInputItem {
  itemType: SynthesisSourceItemType;
  itemId: string;
  sourceId?: string;
}

export interface SynthesisConcept {
  id: string;
  name: string;
  description?: string;
  sourceItemIds: string[];
  status: SynthesisSuggestionStatus;
  origin?: "ai" | "user";
  position: number;
}

export interface SynthesisConnection {
  id: string;
  fromConceptId: string;
  toConceptId: string;
  relationship: SynthesisConnectionRelationship;
  explanation?: string;
  status: SynthesisSuggestionStatus;
}

export interface SynthesisSection {
  id: string;
  heading: string;
  content: string;
  contentOrigin: SynthesisContentOrigin;
  citationIds: string[];
  position: number;
}

export interface SynthesisCitation {
  id: string;
  sourceType: "article";
  sourceId: string;
  highlightId?: string;
  noteId?: string;
  passagePosition?: PassagePosition;
  snapshot?: string;
  articleTitle?: string;
  articleSlug?: string;
  authorName?: string;
}

export interface SynthesisReflectionAnswer {
  promptId: string;
  prompt?: string;
  question?: string;
  answer: string;
}

export interface SynthesisGenerationMetadata {
  model?: string;
  promptVersion?: string;
  generatedAt?: string;
  lastAnalyzedAt?: string;
  estimatedTokens?: number;
  includedCount?: number;
  truncatedCount?: number;
}

export interface SynthesisDocument {
  _id: string;
  user: string;
  title: string;
  description?: string;
  status: SynthesisStatus;
  visibility: SynthesisVisibility;
  sourceItems: SynthesisSourceItem[];
  concepts: SynthesisConcept[];
  connections: SynthesisConnection[];
  sections: SynthesisSection[];
  citations: SynthesisCitation[];
  takeaways: string[];
  openQuestions: string[];
  contradictions: string[];
  missingContext: string[];
  tags: string[];
  reflection?: string;
  reflectionPublic?: boolean;
  reflectionAnswers: SynthesisReflectionAnswer[];
  generationMetadata?: SynthesisGenerationMetadata;
  revision: number;
  createdAt: string;
  updatedAt: string;
  publishedAt?: string;
}

export interface SynthesisSummaryItem {
  _id: string;
  title: string;
  description?: string;
  status: SynthesisStatus;
  visibility: SynthesisVisibility;
  tags?: string[];
  sourcesCount?: number;
  sourceCount?: number;
  sourceItemsCount?: number;
  sectionsCount?: number;
  conceptsCount?: number;
  hasReflection?: boolean;
  revision: number;
  createdAt: string;
  updatedAt: string;
  publishedAt?: string;
}

export interface HydratedSourceArticle {
  _id: string;
  title: string;
  slug?: string;
  tags?: string[];
  readingTimeMinutes?: number;
  author?: SynthesisAuthorSummary;
}

export interface HydratedSourceItem {
  itemType: SynthesisSourceItemType;
  itemId: string;
  sourceType: "article";
  sourceId: string;
  selectedAt?: string;
  available: boolean;
  text?: string;
  body?: string;
  color?: string;
  visibility?: string;
  highlightId?: string;
  passagePosition?: PassagePosition;
  createdAt?: string;
  article?: HydratedSourceArticle;
}

export interface RecentSourceArticle {
  _id?: string;
  sourceId?: string;
  title: string;
  slug?: string;
  tags?: string[];
  readingTimeMinutes?: number;
  highlightsCount?: number;
  notesCount?: number;
  lastUsedAt?: string;
  author?: SynthesisAuthorSummary;
}

export interface SynthesisCollectionSummary {
  _id: string;
  user: string;
  name: string;
  description?: string;
  items: SynthesisSourceItem[];
  itemsCount: number;
  uniqueSourcesCount: number;
  createdAt: string;
  updatedAt: string;
}

export interface SynthesisDashboardSummary {
  totalDocuments: number;
  draftCount: number;
  publishedCount: number;
  archivedCount: number;
  totalSourcesUsed: number;
  availableHighlightsCount: number;
  availableNotesCount: number;
}

export interface SynthesisDashboardResponse {
  items: SynthesisSummaryItem[];
  continueWorking: SynthesisSummaryItem[];
  collections: SynthesisCollectionSummary[];
  recentSources: RecentSourceArticle[];
  summary: SynthesisDashboardSummary;
  meta: PaginationMeta;
}

export interface SynthesisSourcesQuery extends PaginationQuery {
  search?: string;
  topic?: string;
  sourceId?: string;
  from?: string;
  to?: string;
  itemType?: SynthesisSourceItemType;
}

export interface SynthesisSourcesResponse {
  items: HydratedSourceItem[];
  availableArticles: HydratedSourceArticle[];
  availableTopics: string[];
  meta: PaginationMeta;
}

export interface SynthesisDetailResponse {
  synthesis: SynthesisDocument;
  hydratedSources: HydratedSourceItem[];
  missingSourceCount: number;
}

export interface SynthesisCollectionDetailResponse {
  collection: SynthesisCollectionSummary;
  hydratedSources: HydratedSourceItem[];
  missingSourceCount: number;
}

export interface SynthesisSuggestedOutlineItem {
  heading: string;
  purpose: string;
}

export interface SynthesisContextMeta {
  includedCount: number;
  truncatedCount: number;
  estimatedTokens: number;
}

export interface SynthesisAnalyzeResponse {
  synthesis: SynthesisDocument;
  suggestedOutline: SynthesisSuggestedOutlineItem[];
  contextMeta: SynthesisContextMeta;
  requestId?: string;
}

export interface SynthesisGenerateResponse {
  synthesis: SynthesisDocument;
  contextMeta: SynthesisContextMeta;
  requestId?: string;
}

export interface SynthesisAssistResponse {
  action: SynthesisAssistAction;
  suggestion: string;
  notes: string | string[];
  referencedSources: Array<{
    itemId: string;
    itemType: SynthesisSourceItemType;
    sourceId: string;
    articleTitle?: string;
  }>;
  followUpQuestions: string[];
  model?: string;
  requestId?: string;
}

export interface SynthesisEditorSelection {
  sectionId: string;
  start: number;
  end: number;
  text: string;
}

export interface PublicVerifiedCitation {
  id: string;
  sourceType: "article";
  sourceId: string;
  highlightId?: string;
  articleTitle?: string;
  articleSlug?: string;
  authorName?: string;
  authorUsername?: string;
  article?: {
    _id: string;
    title: string;
    slug: string;
    author?: SynthesisAuthorSummary;
  };
  snapshot?: string;
  excerptAvailable?: boolean;
  articleAvailable?: boolean;
}

export interface SynthesisReadiness {
  readyToPublish: boolean;
  blockers: string[];
  warnings: string[];
  citationCount: number;
  verifiedCitationCount: number;
  unavailableCitationCount: number;
  sectionCount: number;
  hasReflection: boolean;
}

export interface PublicSynthesisSummary {
  _id: string;
  title: string;
  description?: string;
  tags: string[];
  author: SynthesisAuthorSummary;
  sectionsCount: number;
  sourcesCount: number;
  uniqueSourcesCount?: number;
  sourceItemsCount?: number;
  hasReflection: boolean;
  publishedAt?: string;
  updatedAt: string;
}

export interface PublicReferencedArticle {
  _id: string;
  title: string;
  slug: string;
  author?: SynthesisAuthorSummary;
}

export interface PublicSynthesisDocument {
  _id: string;
  title: string;
  description?: string;
  tags: string[];
  author: SynthesisAuthorSummary;
  concepts: Array<{
    id: string;
    name: string;
    description?: string;
    position: number;
  }>;
  sections: SynthesisSection[];
  takeaways: string[];
  openQuestions: string[];
  reflection?: string;
  citations: PublicVerifiedCitation[];
  referencedArticles?: PublicReferencedArticle[];
  publishedAt?: string;
  updatedAt: string;
}

export interface SynthesisPreviewResponse {
  previewDocument: PublicSynthesisDocument;
  readiness: SynthesisReadiness;
}

export interface SynthesisPublishResponse {
  synthesis: SynthesisDocument;
  citations: PublicVerifiedCitation[];
  readiness: SynthesisReadiness;
}

export interface CreateSynthesisInput {
  title?: string;
  description?: string;
  collectionId?: string;
  sourceItems?: SourceSelectionInputItem[];
  sections?: Array<{
    id?: string;
    heading: string;
    content: string;
    contentOrigin?: SynthesisContentOrigin;
    citationIds?: string[];
    position?: number;
  }>;
}

export interface UpdateSynthesisDocumentInput {
  expectedRevision?: number;
  title?: string;
  description?: string;
  concepts?: SynthesisConcept[];
  connections?: SynthesisConnection[];
  sections?: SynthesisSection[];
  citations?: SynthesisCitation[];
  takeaways?: string[];
  openQuestions?: string[];
  contradictions?: string[];
  missingContext?: string[];
  tags?: string[];
  reflection?: string;
  reflectionPublic?: boolean;
  reflectionAnswers?: SynthesisReflectionAnswer[];
}

export interface UpdateSynthesisSourcesInput {
  mode: "replace" | "add" | "remove";
  items: SourceSelectionInputItem[];
  expectedRevision?: number;
}

export interface PublicSynthesisListQuery extends PaginationQuery {
  author?: string;
  topic?: string;
}

export interface PublicSynthesisListResponse {
  items: PublicSynthesisSummary[];
  meta?: PaginationMeta;
}
