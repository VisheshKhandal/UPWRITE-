import type { ApiErrorShape } from "../types/api";

const authMessages = new Set(["Authentication required", "Unauthorized", "Invalid or expired access token"]);

export const isAuthError = (error: unknown) => {
  const apiError = error as ApiErrorShape;
  return apiError?.status === 401 || apiError?.status === "401" || authMessages.has(apiError?.data?.message ?? "") || apiError?.error === "Unauthorized";
};

export const isTimeoutError = (error: unknown) => {
  const apiError = error as ApiErrorShape;
  return apiError?.status === "TIMEOUT_ERROR";
};

export const isNetworkError = (error: unknown) => {
  const apiError = error as ApiErrorShape;
  const message = apiError?.error ?? apiError?.data?.message ?? "";
  return apiError?.status === "FETCH_ERROR" || message.toLowerCase().includes("failed to fetch");
};

const extractValidationDetail = (details: unknown): string | undefined => {
  if (!details) return undefined;
  if (Array.isArray(details)) {
    const first = details.find((item) => typeof item === "string" && item.trim());
    return typeof first === "string" ? first : undefined;
  }
  if (typeof details === "object") {
    for (const [field, value] of Object.entries(details as Record<string, unknown>)) {
      if (Array.isArray(value)) {
        const first = value.find((item) => typeof item === "string" && item.trim());
        if (typeof first === "string") {
          if (field === "body" || field === "query" || field === "params" || field === "request") {
            return first;
          }
          const label = field.replace(/([A-Z])/g, " $1").replace(/^./, (char) => char.toUpperCase());
          return `${label}: ${first}`;
        }
      }
    }
  }
  return undefined;
};

export const getErrorMessage = (error: unknown, fallback = "Something went wrong") => {
  const apiError = error as ApiErrorShape;
  if (isTimeoutError(error)) return "The request took too long to respond. Please try again.";
  if (isNetworkError(error)) return fallback;
  if (isAuthError(error)) return fallback;
  if (apiError?.status === 403 || apiError?.status === "403") return fallback;
  if (apiError?.status === 500 || apiError?.status === "500") return apiError?.data?.message ?? apiError?.error ?? fallback;
  const baseMessage = apiError?.data?.message ?? apiError?.error;
  if (baseMessage === "Validation failed" || baseMessage === "Database validation failed") {
    const detail = extractValidationDetail(apiError?.data?.details);
    if (detail) return detail;
  }
  return baseMessage ?? fallback;
};
