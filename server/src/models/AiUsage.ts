import { Schema, model, type InferSchemaType } from "mongoose";

const aiUsageSchema = new Schema(
  {
    user: { type: Schema.Types.ObjectId, ref: "User", required: true },
    dateKey: { type: String, required: true, trim: true }, // Format: "YYYY-MM-DD" (UTC)
    count: { type: Number, default: 0, min: 0 },
    lastAction: { type: String, trim: true },
    expiresAt: { type: Date, required: true }
  },
  { timestamps: true }
);

// Ek user ka ek din mein sirf ek document banega
aiUsageSchema.index({ user: 1, dateKey: 1 }, { unique: true });
// 45 din baad MongoDB purane usage logs khud delete kar dega
aiUsageSchema.index({ expiresAt: 1 }, { expireAfterSeconds: 0 });

export type AiUsage = InferSchemaType<typeof aiUsageSchema>;
export const AiUsageModel = model("AiUsage", aiUsageSchema);