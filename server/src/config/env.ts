import dotenv from "dotenv";
import { z } from "zod";

dotenv.config();

const personalEmailDomains = new Set([
  "gmail.com",
  "googlemail.com",
  "yahoo.com",
  "outlook.com",
  "hotmail.com",
  "live.com",
  "icloud.com"
]);

export const DEFAULT_EMAIL_FROM = "Upwrite <noreply@send.upwrite.dev>";

const emptyToUndefined = (value: unknown) => {
  if (typeof value !== "string") return value;
  const trimmed = value.trim();
  return trimmed === "" ? undefined : trimmed;
};

const optionalTrimmedString = z.preprocess(emptyToUndefined, z.string().trim().optional());
const optionalEmailString = z.preprocess(emptyToUndefined, z.string().trim().email().optional());
const optionalUrlString = z.preprocess(emptyToUndefined, z.string().trim().url().optional());

export const extractEmailAddress = (value?: string): string | undefined => {
  if (!value) return undefined;
  const trimmed = value.trim().replace(/^["']|["']$/g, "");
  if (!trimmed) return undefined;
  const angleMatch = trimmed.match(/<([^<>@\s]+@[^<>@\s]+\.[^<>@\s]+)>$/);
  if (angleMatch) return angleMatch[1].toLowerCase();
  return trimmed.toLowerCase();
};

const getEmailDomain = (email?: string) => extractEmailAddress(email)?.split("@")[1]?.toLowerCase();

const isValidEmailAddress = (value?: string) => {
  const address = extractEmailAddress(value);
  return Boolean(address && z.string().email().safeParse(address).success);
};

export const envSchema = z.object({
  NODE_ENV: z.enum(["development", "test", "production"]).default("development"),
  PORT: z.coerce.number().int().positive().default(5000),
  API_VERSION: z.string().default("v1"),
  MONGO_URI: z.string().min(1, "MONGO_URI is required"),
  CLIENT_ORIGIN: z.string().default("http://localhost:5173"),
  CLIENT_ORIGINS: optionalTrimmedString,
  CLIENT_URL: optionalTrimmedString,
  COOKIE_DOMAIN: optionalTrimmedString,
  GOOGLE_CLIENT_ID: optionalTrimmedString,
  GOOGLE_CLIENT_SECRET: optionalTrimmedString,
  GOOGLE_CALLBACK_URL: optionalUrlString,
  GITHUB_CLIENT_ID: optionalTrimmedString,
  GITHUB_CLIENT_SECRET: optionalTrimmedString,
  GITHUB_CALLBACK_URL: optionalUrlString,
  ACCESS_TOKEN_SECRET: z.string().min(24, "ACCESS_TOKEN_SECRET must be at least 24 characters"),
  REFRESH_TOKEN_SECRET: z.string().min(24, "REFRESH_TOKEN_SECRET must be at least 24 characters"),
  ACCESS_TOKEN_EXPIRES_IN: z.string().default("15m"),
  REFRESH_TOKEN_EXPIRES_IN_DAYS: z.coerce.number().int().positive().default(30),
  CLOUDINARY_CLOUD_NAME: optionalTrimmedString,
  CLOUDINARY_API_KEY: optionalTrimmedString,
  CLOUDINARY_API_SECRET: optionalTrimmedString,
  OPENROUTER_API_KEY: optionalTrimmedString,
  OPENROUTER_MODEL: z.string().default("openrouter/free"),
  GEMINI_API_KEY: optionalTrimmedString,
  GEMINI_MODEL: z.string().default("gemini-2.5-flash"),
  AI_DAILY_LIMIT: z.coerce.number().int().positive().default(30),
  SENDING_EMAIL_RESEND_API_KEY: optionalTrimmedString,
  RECEIVING_EMAIL_RESEND_API_KEY: optionalTrimmedString,
  SUPPORT_EMAIL_RESEND_API_KEY: optionalTrimmedString,
  RESEND_WEBHOOK_SECRET: optionalTrimmedString,
  RESEND_API_KEY: optionalTrimmedString,
  EMAIL_MODE: z.enum(["development", "production"]).default("development"),
  EMAIL_FROM: optionalTrimmedString,
  EMAIL_FROM_NAME: z.string().trim().default("Upwrite"),
  EMAIL_FROM_ADDRESS: optionalEmailString,
  REPLY_TO_EMAIL: optionalTrimmedString,
  ADMIN_EMAIL: optionalEmailString,
  EMAIL_TIMEOUT_MS: z.coerce.number().int().positive().max(30000).default(10000),
  EMAIL_MAX_RETRIES: z.coerce.number().int().min(0).max(5).default(2),
  RATE_LIMIT_WINDOW_MS: z.coerce.number().int().positive().default(15 * 60 * 1000),
  RATE_LIMIT_MAX: z.coerce.number().int().positive().default(200),
  UPLOAD_MAX_FILE_SIZE_MB: z.coerce.number().int().positive().default(5)
}).superRefine((value, ctx) => {
  const resendApiKey = value.SENDING_EMAIL_RESEND_API_KEY ?? value.RESEND_API_KEY;
  if (value.NODE_ENV === "production" && !resendApiKey) {
    ctx.addIssue({
      code: z.ZodIssueCode.custom,
      path: ["SENDING_EMAIL_RESEND_API_KEY"],
      message: "SENDING_EMAIL_RESEND_API_KEY is required in production"
    });
  }

  if (value.EMAIL_FROM) {
    const hasAt = value.EMAIL_FROM.includes("@");
    if (hasAt && !isValidEmailAddress(value.EMAIL_FROM)) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ["EMAIL_FROM"],
        message: "EMAIL_FROM must be a valid email or 'Name <email@domain>' string"
      });
    } else if (!hasAt && !value.EMAIL_FROM_ADDRESS) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ["EMAIL_FROM"],
        message: "EMAIL_FROM must include an email address (e.g. 'Upwrite <noreply@send.upwrite.dev>')"
      });
    }
  }

  if (value.REPLY_TO_EMAIL && !z.string().email().safeParse(value.REPLY_TO_EMAIL).success) {
    if (value.NODE_ENV === "production") {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ["REPLY_TO_EMAIL"],
        message: "REPLY_TO_EMAIL must be a valid email address"
      });
    }
  }

  const effectiveFrom =
    value.EMAIL_FROM && value.EMAIL_FROM.includes("@")
      ? value.EMAIL_FROM
      : value.EMAIL_FROM_ADDRESS
        ? `${value.EMAIL_FROM || value.EMAIL_FROM_NAME} <${value.EMAIL_FROM_ADDRESS}>`
        : DEFAULT_EMAIL_FROM;

  const senderDomain = getEmailDomain(effectiveFrom);

  if (value.NODE_ENV === "production" && senderDomain && personalEmailDomains.has(senderDomain)) {
    ctx.addIssue({
      code: z.ZodIssueCode.custom,
      path: ["EMAIL_FROM"],
      message: "EMAIL_FROM must use a Resend verified domain in production, not Gmail/Yahoo/Outlook"
    });
  }
});

export const parseEnv = (rawEnv: NodeJS.ProcessEnv) => {
  const parsed = envSchema.safeParse(rawEnv);
  if (!parsed.success) {
    return { success: false as const, error: parsed.error };
  }

  const resendApiKey = parsed.data.SENDING_EMAIL_RESEND_API_KEY ?? parsed.data.RESEND_API_KEY;
  const rawFrom = parsed.data.EMAIL_FROM;
  const emailFrom =
    rawFrom && rawFrom.includes("@")
      ? rawFrom
      : parsed.data.EMAIL_FROM_ADDRESS
        ? `${rawFrom || parsed.data.EMAIL_FROM_NAME} <${parsed.data.EMAIL_FROM_ADDRESS}>`
        : DEFAULT_EMAIL_FROM;

  const validReplyTo =
    parsed.data.REPLY_TO_EMAIL && z.string().email().safeParse(parsed.data.REPLY_TO_EMAIL).success
      ? parsed.data.REPLY_TO_EMAIL
      : undefined;

  const primaryClientUrl = (parsed.data.CLIENT_URL ?? parsed.data.CLIENT_ORIGIN).trim().replace(/\/+$/, "");
  const clientOrigins = Array.from(
    new Set([
      ...(parsed.data.CLIENT_ORIGINS ?? "")
        .split(",")
        .map((origin) => origin.trim().replace(/\/+$/, ""))
        .filter(Boolean),
      parsed.data.CLIENT_ORIGIN.trim().replace(/\/+$/, ""),
      primaryClientUrl
    ])
  );

  return {
    success: true as const,
    data: {
      ...parsed.data,
      SENDING_EMAIL_RESEND_API_KEY: resendApiKey,
      RESEND_API_KEY: resendApiKey,
      EMAIL_FROM: emailFrom,
      REPLY_TO_EMAIL: validReplyTo,
      CLIENT_URL: primaryClientUrl,
      CLIENT_ORIGINS: clientOrigins,
      isProduction: parsed.data.NODE_ENV === "production",
      isDevelopment: parsed.data.NODE_ENV === "development",
      isTest: parsed.data.NODE_ENV === "test"
    }
  };
};

const parsed = parseEnv(process.env);

if (!parsed.success) {
  console.error("Invalid environment configuration:");
  console.error(parsed.error.flatten().fieldErrors);
  process.exit(1);
}

export const env = parsed.data;
