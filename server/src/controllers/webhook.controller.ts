import type { Request, Response } from "express";
import { asyncHandler } from "../utils/asyncHandler";
import { sendSuccess } from "../utils/apiResponse";
import { AppError } from "../utils/AppError";
import { inboundEmailIngestionService } from "../services/inboundEmailIngestion.service";

const readHeaderString = (value: string | string[] | undefined): string | undefined => {
  if (typeof value === "string") return value;
  if (Array.isArray(value)) return value[0];
  return undefined;
};

export const webhookController = {
  handleResendWebhook: asyncHandler(async (req: Request, res: Response) => {
    const rawBody = Buffer.isBuffer(req.body)
      ? req.body.toString("utf8")
      : typeof req.body === "string"
        ? req.body
        : undefined;

    if (rawBody === undefined) {
      throw new AppError("Raw JSON webhook body is required for signature verification", 400);
    }

    const result = await inboundEmailIngestionService.ingestWebhook({
      rawBody,
      headers: {
        id: readHeaderString(req.headers["svix-id"]),
        timestamp: readHeaderString(req.headers["svix-timestamp"]),
        signature: readHeaderString(req.headers["svix-signature"])
      }
    });

    return sendSuccess(res, result, "Webhook processed", 200);
  })
};
