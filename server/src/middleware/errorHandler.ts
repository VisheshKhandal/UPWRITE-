import type { ErrorRequestHandler } from "express";
import mongoose from "mongoose";
import { ZodError } from "zod";
import { env } from "../config/env";
import { AppError } from "../utils/AppError";

export const notFoundHandler = () => {
  throw new AppError("Route not found", 404);
};

export const errorHandler: ErrorRequestHandler = (error, _req, res, _next) => {
  let statusCode = error.statusCode || 500;
  let message = error.message || "Internal server error";
  let details = error.details;

  if (error instanceof ZodError) {
    statusCode = 400;
    const fieldErrors: Record<string, string[]> = {};
    const readableIssues: string[] = [];

    for (const issue of error.issues) {
      const pathParts = issue.path.filter(
        (part, index) => !(index === 0 && (part === "body" || part === "query" || part === "params"))
      );
      const fieldKey = pathParts.length > 0 ? pathParts.map(String).join(".") : "request";
      if (!fieldErrors[fieldKey]) fieldErrors[fieldKey] = [];
      fieldErrors[fieldKey].push(issue.message);

      const label = fieldKey
        .split(".")[0]
        .replace(/([A-Z])/g, " $1")
        .replace(/^./, (char) => char.toUpperCase());
      readableIssues.push(pathParts.length > 0 ? `${label}: ${issue.message}` : issue.message);
    }

    message = readableIssues[0] ?? "Validation failed";
    details = fieldErrors;
  }

  if (error instanceof mongoose.Error.CastError) {
    statusCode = 400;
    message = "Invalid resource id";
  }

  if (error instanceof mongoose.Error.ValidationError) {
    statusCode = 400;
    message = "Database validation failed";
    details = Object.values(error.errors).map((item) => item.message);
  }

  if (error?.code === 11000) {
    statusCode = 409;
    message = "Duplicate resource";
    details = error.keyValue;
  }

  const payload: Record<string, unknown> = {
    success: false,
    message,
    ...(details ? { details } : {})
  };

  if (!env.isProduction) {
    payload.stack = error.stack;
  }

  res.status(statusCode).json(payload);
};
