import { Schema, model, Types, type InferSchemaType } from "mongoose";

export enum AuthTokenPurpose {
  EMAIL_VERIFICATION = "email_verification",
  EMAIL_LOGIN = "email_login",
  PASSWORD_RESET = "password_reset"
}

const authTokenSchema = new Schema(
  {
    user: { type: Schema.Types.ObjectId, ref: "User", required: true, index: true },
    email: { type: String, required: true, lowercase: true, trim: true },
    purpose: {
      type: String,
      enum: Object.values(AuthTokenPurpose),
      required: true,
      index: true
    },
    tokenHash: { type: String, required: true, index: true },
    attempts: { type: Number, default: 0, min: 0 },
    maxAttempts: { type: Number, default: 5, min: 1 },
    lastSentAt: { type: Date, default: Date.now },
    expiresAt: { type: Date, required: true },
    consumedAt: Date,
    invalidatedAt: Date
  },
  { timestamps: true }
);

authTokenSchema.index({ expiresAt: 1 }, { expireAfterSeconds: 0 });
authTokenSchema.index({ user: 1, purpose: 1, createdAt: -1 });
authTokenSchema.index({ purpose: 1, tokenHash: 1 });

export type AuthToken = InferSchemaType<typeof authTokenSchema> & {
  user: Types.ObjectId;
};

export const AuthTokenModel = model("AuthToken", authTokenSchema);
