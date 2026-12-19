import { Schema, model, type InferSchemaType } from "mongoose";
import { SynthesisSourceItemType } from "./Synthesis";

export const SYNTHESIS_COLLECTION_NAME_MAX_LENGTH = 120;
export const SYNTHESIS_COLLECTION_DESCRIPTION_MAX_LENGTH = 400;

const collectionItemSchema = new Schema(
  {
    itemType: {
      type: String,
      enum: Object.values(SynthesisSourceItemType),
      required: true
    },
    itemId: { type: Schema.Types.ObjectId, required: true },
    sourceId: { type: Schema.Types.ObjectId, ref: "Article", required: true },
    selectedAt: { type: Date, default: Date.now }
  },
  { _id: false }
);

const synthesisCollectionSchema = new Schema(
  {
    user: { type: Schema.Types.ObjectId, ref: "User", required: true, index: true },
    name: {
      type: String,
      required: true,
      trim: true,
      maxlength: SYNTHESIS_COLLECTION_NAME_MAX_LENGTH
    },
    description: {
      type: String,
      trim: true,
      default: "",
      maxlength: SYNTHESIS_COLLECTION_DESCRIPTION_MAX_LENGTH
    },
    items: { type: [collectionItemSchema], default: [] },
    deletedAt: Date
  },
  { timestamps: true }
);

synthesisCollectionSchema.index({ user: 1, updatedAt: -1 });

export type SynthesisCollection = InferSchemaType<typeof synthesisCollectionSchema>;
export const SynthesisCollectionModel = model("SynthesisCollection", synthesisCollectionSchema);
