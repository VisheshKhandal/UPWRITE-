import { Schema, model, type InferSchemaType } from "mongoose";
import { ContentVisibility } from "../types/content";
export enum PostType {
  LEARNING = "learning",
  ACHIEVEMENT = "achievement",
  INSIGHT = "insight",
  UPDATE = "update"
}

export enum PostSourceKind {
  UPWRITE_ARTICLE = "upwrite_article",
  EXTERNAL_LINK = "external_link"
}

export const POST_TITLE_MAX_LENGTH = 120;
export const POST_BODY_MAX_LENGTH = 5000;
export const POST_MAX_SOURCES = 5;

const postSourceSchema = new Schema(
  {
    sourceId: { type: String, required: true, trim: true, maxlength: 64 },
    kind: { type: String, enum: Object.values(PostSourceKind), required: true },
    article: { type: Schema.Types.ObjectId, ref: "Article" },
    url: { type: String, trim: true, maxlength: 2048 },
    normalizedKey: { type: String, trim: true, maxlength: 2048 },
    title: { type: String, trim: true, maxlength: 160 },
    hostname: { type: String, trim: true, maxlength: 255 },
    siteName: { type: String, trim: true, maxlength: 80 },
    authorName: { type: String, trim: true, maxlength: 80 },
    excerpt: { type: String, trim: true, maxlength: 280 }
  },
  { _id: false }
);

const engagementSchema = new Schema(
  {
    likesCount: { type: Number, default: 0, min: 0 },
    commentsCount: { type: Number, default: 0, min: 0 },
    bookmarksCount: { type: Number, default: 0, min: 0 },
    sharesCount: { type: Number, default: 0, min: 0 }
  },
  { _id: false }
);

const postSchema = new Schema(
  {
    author: { type: Schema.Types.ObjectId, ref: "User", required: true, index: true },
    title: { type: String, trim: true, maxlength: POST_TITLE_MAX_LENGTH },
    type: { type: String, enum: Object.values(PostType), default: PostType.UPDATE },
    visibility: {
      type: String,
      enum: Object.values(ContentVisibility),
      default: ContentVisibility.PUBLIC,
      index: true
    },
    body: { type: String, required: true, trim: true, maxlength: POST_BODY_MAX_LENGTH },
    tags: [{ type: String, trim: true, lowercase: true }],
    media: [
      {
        url: String,
        publicId: String,
        resourceType: { type: String, default: "image" }
      }
    ],
    sources: {
      type: [postSourceSchema],
      default: undefined
    },
    engagement: { type: engagementSchema, default: {} },
    deletedAt: Date
  },
  { timestamps: true }
);

postSchema.index({ author: 1, createdAt: -1 });
postSchema.index({ tags: 1, createdAt: -1 });
postSchema.index({ createdAt: -1 });
postSchema.index({ "sources.article": 1 });
postSchema.index({ title: "text", body: "text", tags: "text" });

export type Post = InferSchemaType<typeof postSchema>;
export const PostModel = model("Post", postSchema);
