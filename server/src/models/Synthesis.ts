import { Schema, model, type InferSchemaType } from "mongoose";

export enum SynthesisStatus {
  DRAFT = "draft",
  PUBLISHED = "published",
  ARCHIVED = "archived"
}

export enum SynthesisVisibility {
  PRIVATE = "private",
  PUBLIC = "public"
}

export enum SynthesisContentOrigin {
  AI = "ai",
  USER = "user",
  MIXED = "mixed"
}

export enum SynthesisSourceItemType {
  HIGHLIGHT = "highlight",
  NOTE = "note"
}

export enum SynthesisSuggestionStatus {
  SUGGESTED = "suggested",
  ACCEPTED = "accepted",
  REJECTED = "rejected"
}

export enum SynthesisConnectionRelationship {
  RELATED = "related",
  SIMILAR = "similar",
  SUPPORTING = "supporting",
  COMPLEMENTARY = "complementary",
  CONTRADICTION = "contradiction",
  DEPENDENCY = "dependency"
}

export const SYNTHESIS_TITLE_MAX_LENGTH = 180;
export const SYNTHESIS_DESCRIPTION_MAX_LENGTH = 500;
export const SYNTHESIS_MAX_SOURCE_ITEMS = 60;
export const SYNTHESIS_MAX_CONCEPTS = 30;
export const SYNTHESIS_MAX_CONNECTIONS = 40;
export const SYNTHESIS_MAX_SECTIONS = 25;
export const SYNTHESIS_SECTION_HEADING_MAX_LENGTH = 160;
export const SYNTHESIS_SECTION_CONTENT_MAX_LENGTH = 15000;
export const SYNTHESIS_REFLECTION_MAX_LENGTH = 8000;
export const SYNTHESIS_SNAPSHOT_MAX_LENGTH = 1200;

const synthesisSourceItemSchema = new Schema(
  {
    itemType: {
      type: String,
      enum: Object.values(SynthesisSourceItemType),
      required: true
    },
    itemId: { type: Schema.Types.ObjectId, required: true },
    sourceType: { type: String, enum: ["article"], default: "article", required: true },
    sourceId: { type: Schema.Types.ObjectId, ref: "Article", required: true },
    selectedAt: { type: Date, default: Date.now }
  },
  { _id: false }
);

const synthesisConceptSchema = new Schema(
  {
    id: { type: String, required: true, trim: true, maxlength: 64 },
    name: { type: String, required: true, trim: true, maxlength: 120 },
    description: { type: String, trim: true, maxlength: 600 },
    sourceItemIds: [{ type: String, trim: true, maxlength: 64 }],
    status: {
      type: String,
      enum: Object.values(SynthesisSuggestionStatus),
      default: SynthesisSuggestionStatus.ACCEPTED
    },
    origin: {
      type: String,
      enum: ["ai", "user"],
      default: "user"
    },
    position: { type: Number, default: 0, min: 0 }
  },
  { _id: false }
);

const synthesisConnectionSchema = new Schema(
  {
    id: { type: String, required: true, trim: true, maxlength: 64 },
    fromConceptId: { type: String, required: true, trim: true, maxlength: 64 },
    toConceptId: { type: String, required: true, trim: true, maxlength: 64 },
    relationship: {
      type: String,
      enum: Object.values(SynthesisConnectionRelationship),
      default: SynthesisConnectionRelationship.RELATED
    },
    explanation: { type: String, trim: true, maxlength: 500, default: "" },
    status: {
      type: String,
      enum: Object.values(SynthesisSuggestionStatus),
      default: SynthesisSuggestionStatus.SUGGESTED
    }
  },
  { _id: false }
);

const synthesisSectionSchema = new Schema(
  {
    id: { type: String, required: true, trim: true, maxlength: 64 },
    heading: {
      type: String,
      required: true,
      trim: true,
      maxlength: SYNTHESIS_SECTION_HEADING_MAX_LENGTH
    },
    content: {
      type: String,
      default: "",
      maxlength: SYNTHESIS_SECTION_CONTENT_MAX_LENGTH
    },
    contentOrigin: {
      type: String,
      enum: Object.values(SynthesisContentOrigin),
      default: SynthesisContentOrigin.USER
    },
    citationIds: [{ type: String, trim: true, maxlength: 64 }],
    position: { type: Number, default: 0, min: 0 }
  },
  { _id: false }
);

const synthesisCitationSchema = new Schema(
  {
    id: { type: String, required: true, trim: true, maxlength: 64 },
    sourceType: { type: String, enum: ["article"], default: "article", required: true },
    sourceId: { type: Schema.Types.ObjectId, ref: "Article", required: true },
    highlightId: { type: Schema.Types.ObjectId, ref: "Highlight" },
    noteId: { type: Schema.Types.ObjectId, ref: "ReaderNote" },
    passagePosition: {
      startOffset: Number,
      endOffset: Number,
      prefix: String,
      suffix: String,
      revision: String
    },
    snapshot: { type: String, trim: true, maxlength: SYNTHESIS_SNAPSHOT_MAX_LENGTH }
  },
  { _id: false }
);

const synthesisReflectionAnswerSchema = new Schema(
  {
    promptId: { type: String, required: true, trim: true, maxlength: 64 },
    prompt: { type: String, required: true, trim: true, maxlength: 240 },
    answer: { type: String, default: "", trim: true, maxlength: 2000 }
  },
  { _id: false }
);

const synthesisSchema = new Schema(
  {
    user: { type: Schema.Types.ObjectId, ref: "User", required: true, index: true },
    title: {
      type: String,
      required: true,
      trim: true,
      default: "Untitled synthesis",
      maxlength: SYNTHESIS_TITLE_MAX_LENGTH
    },
    description: {
      type: String,
      trim: true,
      default: "",
      maxlength: SYNTHESIS_DESCRIPTION_MAX_LENGTH
    },
    status: {
      type: String,
      enum: Object.values(SynthesisStatus),
      default: SynthesisStatus.DRAFT,
      index: true
    },
    visibility: {
      type: String,
      enum: Object.values(SynthesisVisibility),
      default: SynthesisVisibility.PRIVATE,
      index: true
    },
    collectionId: { type: Schema.Types.ObjectId, ref: "SynthesisCollection" },
    sourceItems: { type: [synthesisSourceItemSchema], default: [] },
    concepts: { type: [synthesisConceptSchema], default: [] },
    connections: { type: [synthesisConnectionSchema], default: [] },
    sections: { type: [synthesisSectionSchema], default: [] },
    citations: { type: [synthesisCitationSchema], default: [] },
    takeaways: [{ type: String, trim: true, maxlength: 400 }],
    openQuestions: [{ type: String, trim: true, maxlength: 400 }],
    contradictions: [{ type: String, trim: true, maxlength: 500 }],
    missingContext: [{ type: String, trim: true, maxlength: 500 }],
    tags: [{ type: String, trim: true, lowercase: true, maxlength: 50 }],
    reflection: {
      type: String,
      default: "",
      maxlength: SYNTHESIS_REFLECTION_MAX_LENGTH
    },
    reflectionPublic: { type: Boolean, default: true },
    reflectionAnswers: { type: [synthesisReflectionAnswerSchema], default: [] },
    generationMetadata: {
      model: { type: String, trim: true, maxlength: 120 },
      promptVersion: { type: String, trim: true, maxlength: 40 },
      generatedAt: Date
    },
    revision: { type: Number, default: 1, min: 1 },
    publishedAt: Date,
    deletedAt: Date
  },
  { timestamps: true }
);

synthesisSchema.index({ user: 1, updatedAt: -1 });
synthesisSchema.index({ user: 1, status: 1, updatedAt: -1 });
synthesisSchema.index({ user: 1, visibility: 1, publishedAt: -1 });
synthesisSchema.index({ status: 1, visibility: 1, publishedAt: -1 });

export type Synthesis = InferSchemaType<typeof synthesisSchema>;
export const SynthesisModel = model("Synthesis", synthesisSchema);
