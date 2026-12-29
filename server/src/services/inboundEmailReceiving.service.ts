import type {
  AttachmentData,
  GetReceivingEmailOptions,
  GetReceivingEmailResponse,
  ListAttachmentsResponse,
  ListReceivingEmailsOptions,
  ListReceivingEmailsResponse,
  RequestOptions,
  Resend
} from "resend";
import { emailConfig, getReceivingResendClient } from "../config/email";
import { AppError } from "../utils/AppError";
import { maskEmailForLog } from "./inboundEmailSecurity.service";

export interface ReceivingClientLike {
  emails: {
    receiving: {
      get(
        id: string,
        options?: GetReceivingEmailOptions,
        requestOptions?: RequestOptions
      ): Promise<GetReceivingEmailResponse>;
      list(
        options?: ListReceivingEmailsOptions,
        requestOptions?: RequestOptions
      ): Promise<ListReceivingEmailsResponse>;
      attachments: {
        list(
          options: { emailId: string },
          requestOptions?: RequestOptions
        ): Promise<ListAttachmentsResponse>;
        get(
          options: { emailId: string; id: string },
          requestOptions?: RequestOptions
        ): Promise<{ data: AttachmentData | null; error: { name: string; statusCode: number | null; message: string } | null }>;
      };
    };
  };
}

export interface InboundEmailReceivingServiceOptions {
  getClient?: () => ReceivingClientLike | null;
  timeoutMs?: number;
  maxRetries?: number;
  sleep?: (ms: number) => Promise<void>;
}

const TRANSIENT_ERROR_NAMES = new Set([
  "rate_limit_exceeded",
  "internal_server_error",
  "service_unavailable",
  "application_error"
]);

const NON_RETRYABLE_ERROR_NAMES = new Set([
  "missing_api_key",
  "invalid_api_key",
  "restricted_api_key",
  "suspended_api_key",
  "not_found",
  "validation_error",
  "invalid_parameter"
]);

const defaultSleep = (ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms));

const isTransientResendError = (name?: string, statusCode?: number | null) => {
  if (name && NON_RETRYABLE_ERROR_NAMES.has(name)) return false;
  if (name && TRANSIENT_ERROR_NAMES.has(name)) return true;
  if (statusCode === 429) return true;
  if (typeof statusCode === "number" && statusCode >= 500) return true;
  return false;
};

const isTransientThrownError = (error: unknown) => {
  if (!(error instanceof Error)) return true;
  if (error.name === "AbortError") return true;
  const msg = error.message.toLowerCase();
  return (
    msg.includes("timeout") ||
    msg.includes("aborted") ||
    msg.includes("network") ||
    msg.includes("econnreset") ||
    msg.includes("etimedout") ||
    msg.includes("enotfound") ||
    msg.includes("fetch failed")
  );
};

const mapReceivingError = (name: string | undefined, statusCode: number | null | undefined, transient: boolean) => {
  if (name === "missing_api_key" || name === "invalid_api_key" || name === "restricted_api_key" || name === "suspended_api_key") {
    return new AppError("Inbound email service is misconfigured", 503);
  }
  if (name === "not_found" || statusCode === 404) {
    return new AppError("Inbound email not found at provider", 404);
  }
  if (name === "rate_limit_exceeded" || statusCode === 429) {
    return new AppError("Inbound email provider rate limit reached", 429);
  }
  return new AppError(
    transient ? "Inbound email provider temporarily unavailable" : "Failed to retrieve inbound email",
    502
  );
};

export const createInboundEmailReceivingService = (options: InboundEmailReceivingServiceOptions = {}) => {
  const resolveClient = options.getClient ?? (() => getReceivingResendClient() as Resend | null);
  const timeoutMs = options.timeoutMs ?? emailConfig.timeoutMs;
  const maxRetries = options.maxRetries ?? emailConfig.maxRetries;
  const sleep = options.sleep ?? defaultSleep;

  const executeWithRetry = async <T>(
    operationName: string,
    fn: (client: ReceivingClientLike, signal: AbortSignal) => Promise<{
      data: T | null;
      error: { name: string; statusCode?: number | null; message?: string } | null;
    }>
  ): Promise<T> => {
    const client = resolveClient();
    if (!client) {
      console.error("[inbound-email] Resend receiving client unavailable: missing RECEIVING_EMAIL_RESEND_API_KEY", {
        operation: operationName
      });
      throw new AppError("Inbound email receiving is not configured", 503);
    }

    const totalAttempts = Math.max(1, maxRetries + 1);
    let lastError: AppError | null = null;

    for (let attempt = 1; attempt <= totalAttempts; attempt += 1) {
      const controller = new AbortController();
      let timer: ReturnType<typeof setTimeout> | undefined;

      try {
        const timeoutPromise = new Promise<never>((_resolve, reject) => {
          timer = setTimeout(() => {
            controller.abort();
            const err = new Error(`Inbound email request (${operationName}) timed out after ${timeoutMs}ms`);
            err.name = "AbortError";
            reject(err);
          }, timeoutMs);
        });

        const response = await Promise.race([fn(client, controller.signal), timeoutPromise]);
        if (timer) clearTimeout(timer);

        if (response.error) {
          const transient = isTransientResendError(response.error.name, response.error.statusCode);
          console.error("[inbound-email] Resend receiving API returned error", {
            operation: operationName,
            attempt,
            totalAttempts,
            errorName: response.error.name,
            statusCode: response.error.statusCode,
            transient
          });
          lastError = mapReceivingError(response.error.name, response.error.statusCode, transient);
          if (transient && attempt < totalAttempts) {
            const backoffMs = Math.min(2000, 300 * 2 ** (attempt - 1)) + Math.floor(Math.random() * 100);
            await sleep(backoffMs);
            continue;
          }
          throw lastError;
        }

        if (!response.data) {
          throw new AppError(`Inbound email provider returned empty data for ${operationName}`, 502);
        }

        return response.data;
      } catch (error) {
        if (timer) clearTimeout(timer);
        if (error instanceof AppError) {
          throw error;
        }
        const transient = isTransientThrownError(error);
        console.error("[inbound-email] Resend receiving API threw exception", {
          operation: operationName,
          attempt,
          totalAttempts,
          errorName: error instanceof Error ? error.name : "UnknownError",
          transient
        });
        lastError = new AppError("Inbound email provider request failed", 502);
        if (transient && attempt < totalAttempts) {
          const backoffMs = Math.min(2000, 300 * 2 ** (attempt - 1)) + Math.floor(Math.random() * 100);
          await sleep(backoffMs);
          continue;
        }
        throw lastError;
      }
    }

    throw lastError ?? new AppError("Inbound email provider request failed", 502);
  };

  return {
    async getReceivedEmail(emailId: string) {
      const data = await executeWithRetry("receiving.get", (client, signal) =>
        client.emails.receiving.get(emailId, { html_format: "cid" }, { signal })
      );
      console.info("[inbound-email] Retrieved received email", {
        resendEmailId: data.id,
        from: maskEmailForLog(data.from),
        recipientCount: Array.isArray(data.to) ? data.to.length : 0,
        attachmentCount: Array.isArray(data.attachments) ? data.attachments.length : 0
      });
      return data;
    },

    async listReceivedEmails(listOptions: ListReceivingEmailsOptions = {}) {
      return executeWithRetry("receiving.list", (client, signal) =>
        client.emails.receiving.list(listOptions, { signal })
      );
    },

    async listReceivedAttachments(emailId: string) {
      return executeWithRetry("receiving.attachments.list", (client, signal) =>
        client.emails.receiving.attachments.list({ emailId }, { signal })
      );
    },

    async getReceivedAttachment(emailId: string, attachmentId: string) {
      return executeWithRetry("receiving.attachments.get", (client, signal) =>
        client.emails.receiving.attachments.get({ emailId, id: attachmentId }, { signal })
      );
    }
  };
};

export const inboundEmailReceivingService = createInboundEmailReceivingService();
