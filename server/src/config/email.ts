import { Resend } from "resend";
import { DEFAULT_EMAIL_FROM, env, extractEmailAddress } from "./env";

const personalEmailDomains = new Set([
  "gmail.com",
  "googlemail.com",
  "yahoo.com",
  "outlook.com",
  "hotmail.com",
  "live.com",
  "icloud.com"
]);

const getEmailDomain = (email: string) => extractEmailAddress(email)?.split("@")[1]?.toLowerCase();

export const isPersonalEmailSender = (email: string) => {
  const domain = getEmailDomain(email);
  return Boolean(domain && personalEmailDomains.has(domain));
};

let resendSingleton: Resend | null = null;
let cachedApiKey: string | undefined;
let receivingResendSingleton: Resend | null = null;
let cachedReceivingApiKey: string | undefined;
let supportResendSingleton: Resend | null = null;
let cachedSupportApiKey: string | undefined;

export const getResendClient = (): Resend | null => {
  const apiKey = env.SENDING_EMAIL_RESEND_API_KEY ?? env.RESEND_API_KEY;
  if (!apiKey) return null;

  if (!resendSingleton || cachedApiKey !== apiKey) {
    resendSingleton = new Resend(apiKey);
    cachedApiKey = apiKey;
  }

  return resendSingleton;
};

export const getReceivingResendClient = (): Resend | null => {
  const apiKey = env.RECEIVING_EMAIL_RESEND_API_KEY;
  if (!apiKey) return null;

  if (!receivingResendSingleton || cachedReceivingApiKey !== apiKey) {
    receivingResendSingleton = new Resend(apiKey);
    cachedReceivingApiKey = apiKey;
  }

  return receivingResendSingleton;
};

export const getSupportResendClient = (): Resend | null => {
  const apiKey = env.SUPPORT_EMAIL_RESEND_API_KEY;
  if (!apiKey) return null;

  if (!supportResendSingleton || cachedSupportApiKey !== apiKey) {
    supportResendSingleton = new Resend(apiKey);
    cachedSupportApiKey = apiKey;
  }

  return supportResendSingleton;
};

export interface SupportSenderIdentity {
  email: "support@upwrite.dev" | "feedback@upwrite.dev" | "bugs@upwrite.dev" | "hello@upwrite.dev";
  name: string;
  formatted: string;
  categories: readonly string[];
}

export const SUPPORT_SENDER_IDENTITIES: readonly SupportSenderIdentity[] = [
  {
    email: "support@upwrite.dev",
    name: "Upwrite Support",
    formatted: "Upwrite Support <support@upwrite.dev>",
    categories: ["support"]
  },
  {
    email: "feedback@upwrite.dev",
    name: "Upwrite Feedback",
    formatted: "Upwrite Feedback <feedback@upwrite.dev>",
    categories: ["feedback"]
  },
  {
    email: "bugs@upwrite.dev",
    name: "Upwrite Bugs",
    formatted: "Upwrite Bugs <bugs@upwrite.dev>",
    categories: ["bug_reports"]
  },
  {
    email: "hello@upwrite.dev",
    name: "Upwrite",
    formatted: "Upwrite <hello@upwrite.dev>",
    categories: ["general_enquiries", "unclassified"]
  }
];

const SUPPORT_SENDER_MAP = new Map(
  SUPPORT_SENDER_IDENTITIES.map((identity) => [identity.email, identity])
);

export const resolveApprovedSupportSender = (rawAddress?: string): SupportSenderIdentity | null => {
  const normalized = extractEmailAddress(rawAddress);
  if (!normalized) return null;
  return SUPPORT_SENDER_MAP.get(normalized as SupportSenderIdentity["email"]) ?? null;
};

export const suggestSupportSender = (params: {
  matchedRecipients?: readonly string[];
  to?: readonly string[];
  category?: string;
}): SupportSenderIdentity => {
  for (const candidate of [...(params.matchedRecipients ?? []), ...(params.to ?? [])]) {
    const resolved = resolveApprovedSupportSender(candidate);
    if (resolved) return resolved;
  }
  if (params.category) {
    const byCategory = SUPPORT_SENDER_IDENTITIES.find((item) => item.categories.includes(params.category!));
    if (byCategory) return byCategory;
  }
  return SUPPORT_SENDER_IDENTITIES[0];
};

export const getWebhookVerificationClient = (): Resend => {
  // Resend.webhooks.verify() runs local HMAC/Svix verification without making network calls.
  return getReceivingResendClient() ?? getResendClient() ?? new Resend("re_webhook_verify_only");
};

export const PUBLIC_BRAND_URL = "https://upwrite.dev";
export const PUBLIC_LOGO_URL = `${PUBLIC_BRAND_URL}/icon-192.png`;

export const emailConfig = {
  mode: env.EMAIL_MODE,
  from: env.EMAIL_FROM || DEFAULT_EMAIL_FROM,
  fromName: env.EMAIL_FROM_NAME || "Upwrite",
  fromAddress: extractEmailAddress(env.EMAIL_FROM) ?? "noreply@send.upwrite.dev",
  replyToEmail: env.REPLY_TO_EMAIL,
  adminEmail: env.ADMIN_EMAIL,
  appUrl: env.CLIENT_URL,
  publicBrandUrl: PUBLIC_BRAND_URL,
  publicLogoUrl: PUBLIC_LOGO_URL,
  timeoutMs: env.EMAIL_TIMEOUT_MS,
  maxRetries: env.EMAIL_MAX_RETRIES,
  isConfigured: Boolean(env.SENDING_EMAIL_RESEND_API_KEY ?? env.RESEND_API_KEY),
  isSupportConfigured: Boolean(env.SUPPORT_EMAIL_RESEND_API_KEY)
};
