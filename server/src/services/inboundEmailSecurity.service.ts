import sanitizeHtml from "sanitize-html";
import type { AttachmentData, InboundAttachment } from "resend";
import { InboundEmailCategory } from "../models/InboundEmail";

const MAX_TEXT_BODY_CHARS = 256_000;
const MAX_HTML_BODY_CHARS = 512_000;
const MAX_ATTACHMENT_BYTES = 25 * 1024 * 1024;

export const INBOUND_RECIPIENT_ALLOWLIST: Readonly<Record<string, InboundEmailCategory>> = {
  "support@upwrite.dev": InboundEmailCategory.SUPPORT,
  "feedback@upwrite.dev": InboundEmailCategory.FEEDBACK,
  "bugs@upwrite.dev": InboundEmailCategory.BUG_REPORTS,
  "hello@upwrite.dev": InboundEmailCategory.GENERAL_ENQUIRIES
};

const CATEGORY_PRIORITY: readonly InboundEmailCategory[] = [
  InboundEmailCategory.BUG_REPORTS,
  InboundEmailCategory.SUPPORT,
  InboundEmailCategory.FEEDBACK,
  InboundEmailCategory.GENERAL_ENQUIRIES
];

const UNSAFE_ATTACHMENT_EXTENSIONS = new Set([
  ".exe",
  ".bat",
  ".cmd",
  ".com",
  ".scr",
  ".pif",
  ".js",
  ".mjs",
  ".cjs",
  ".jsx",
  ".ts",
  ".vbs",
  ".vbe",
  ".ps1",
  ".psm1",
  ".msi",
  ".msp",
  ".jar",
  ".sh",
  ".bash",
  ".zsh",
  ".php",
  ".py",
  ".rb",
  ".pl",
  ".html",
  ".htm",
  ".xhtml",
  ".svg",
  ".hta",
  ".cpl",
  ".lnk",
  ".reg",
  ".dll",
  ".sys",
  ".iso",
  ".img",
  ".dmg",
  ".apk"
]);

const SAFE_PREVIEW_CONTENT_TYPES = new Set([
  "text/plain",
  "text/csv",
  "application/pdf",
  "image/png",
  "image/jpeg",
  "image/webp",
  "image/gif"
]);

export const maskEmailForLog = (email?: string): string => {
  const normalized = (email ?? "").trim().toLowerCase();
  const [local, domain] = normalized.split("@");
  if (!local || !domain) return "***";
  return `${local.slice(0, Math.min(2, local.length))}***@${domain}`;
};

export const parseEmailAddress = (raw?: string | null): { name: string; email: string } => {
  const trimmed = String(raw ?? "").trim();
  if (!trimmed) return { name: "", email: "unknown@invalid.local" };

  const angleMatch = trimmed.match(/^(.*)<([^<>@\s]+@[^<>@\s]+)>$/);
  if (angleMatch) {
    const rawName = angleMatch[1].trim().replace(/^["']|["']$/g, "");
    const email = angleMatch[2].trim().toLowerCase();
    return { name: rawName.slice(0, 200), email };
  }

  const emailMatch = trimmed.match(/([^\s<>,"']+@[^\s<>,"']+)/);
  if (emailMatch) {
    return { name: "", email: emailMatch[1].trim().toLowerCase() };
  }

  return { name: "", email: "unknown@invalid.local" };
};

export const normalizeAddressList = (addresses?: readonly string[] | null): string[] => {
  if (!Array.isArray(addresses)) return [];
  const seen = new Set<string>();
  for (const item of addresses) {
    const parsed = parseEmailAddress(item);
    if (parsed.email && parsed.email !== "unknown@invalid.local") {
      seen.add(parsed.email.slice(0, 320));
    }
  }
  return Array.from(seen);
};

export const categorizeInboundRecipients = (params: {
  to?: readonly string[] | null;
  receivedFor?: readonly string[] | null;
  cc?: readonly string[] | null;
}): {
  category: InboundEmailCategory;
  matchedRecipients: string[];
  isUnknownRecipient: boolean;
} => {
  const candidates = normalizeAddressList([
    ...(params.to ?? []),
    ...(params.receivedFor ?? []),
    ...(params.cc ?? [])
  ]);

  const matchedRecipients = candidates.filter((addr) => addr in INBOUND_RECIPIENT_ALLOWLIST);
  if (!matchedRecipients.length) {
    return {
      category: InboundEmailCategory.UNCLASSIFIED,
      matchedRecipients: [],
      isUnknownRecipient: true
    };
  }

  const matchedCategories = new Set(matchedRecipients.map((addr) => INBOUND_RECIPIENT_ALLOWLIST[addr]));
  const chosen =
    CATEGORY_PRIORITY.find((cat) => matchedCategories.has(cat)) ??
    INBOUND_RECIPIENT_ALLOWLIST[matchedRecipients[0]] ??
    InboundEmailCategory.UNCLASSIFIED;

  return {
    category: chosen,
    matchedRecipients,
    isUnknownRecipient: false
  };
};

export const sanitizeInboundHtml = (rawHtml?: string | null): string => {
  if (!rawHtml || typeof rawHtml !== "string") return "";
  const bounded = rawHtml.slice(0, MAX_HTML_BODY_CHARS);

  const cleaned = sanitizeHtml(bounded, {
    allowedTags: [
      "p",
      "br",
      "div",
      "span",
      "blockquote",
      "pre",
      "code",
      "ul",
      "ol",
      "li",
      "strong",
      "b",
      "em",
      "i",
      "u",
      "s",
      "a",
      "h1",
      "h2",
      "h3",
      "h4",
      "h5",
      "h6",
      "hr",
      "table",
      "thead",
      "tbody",
      "tr",
      "th",
      "td"
    ],
    // Strip <img> tags completely to prevent remote tracking pixels & external SSRF/IP leaks.
    disallowedTagsMode: "discard",
    allowedAttributes: {
      a: ["href", "title", "rel", "target"],
      th: ["colspan", "rowspan"],
      td: ["colspan", "rowspan"]
    },
    allowedSchemes: ["http", "https", "mailto"],
    allowedSchemesAppliedToAttributes: ["href"],
    allowProtocolRelative: false,
    transformTags: {
      a: (_tagName, attribs) => ({
        tagName: "a",
        attribs: {
          ...(attribs.href ? { href: attribs.href } : {}),
          ...(attribs.title ? { title: attribs.title.slice(0, 200) } : {}),
          rel: "noopener noreferrer nofollow",
          target: "_blank"
        }
      })
    }
  });

  return cleaned.trim().slice(0, MAX_HTML_BODY_CHARS);
};

export const sanitizeInboundText = (rawText?: string | null, fallbackSanitizedHtml?: string): string => {
  if (typeof rawText === "string" && rawText.trim().length > 0) {
    return rawText.replace(/\r\n/g, "\n").slice(0, MAX_TEXT_BODY_CHARS).trim();
  }
  if (fallbackSanitizedHtml) {
    const stripped = sanitizeHtml(fallbackSanitizedHtml, { allowedTags: [], allowedAttributes: {} });
    return stripped.replace(/[ \t]+/g, " ").replace(/\n{3,}/g, "\n\n").trim().slice(0, MAX_TEXT_BODY_CHARS);
  }
  return "";
};

export const buildEmailSnippet = (textBody: string): string =>
  textBody.replace(/\s+/g, " ").trim().slice(0, 240);

export const sanitizeFilename = (rawFilename?: string | null): string => {
  const base = String(rawFilename ?? "attachment")
    .split(/[/\\]/)
    .pop() ?? "attachment";
  const cleaned = base
    .replace(/[\u0000-\u001f\u007f<>:"|?*]/g, "_")
    .replace(/^\.+/, "")
    .trim()
    .slice(0, 120);
  return cleaned || "attachment";
};

const extractExtension = (filename: string): string => {
  const idx = filename.lastIndexOf(".");
  if (idx <= 0 || idx === filename.length - 1) return "";
  return filename.slice(idx).toLowerCase();
};

export interface SanitizedAttachmentMeta {
  attachmentId: string;
  filename: string;
  safeFilename: string;
  contentType: string;
  size?: number;
  contentDisposition?: string;
  contentId?: string;
  allowedForPreview: boolean;
  blockedReason?: string;
}

export const sanitizeInboundAttachments = (
  inboundAttachments?: readonly InboundAttachment[] | null,
  detailedAttachments?: readonly AttachmentData[] | null
): SanitizedAttachmentMeta[] => {
  const detailById = new Map<string, AttachmentData>();
  if (Array.isArray(detailedAttachments)) {
    for (const item of detailedAttachments) {
      if (item?.id) detailById.set(item.id, item);
    }
  }

  type MergedAttachment = {
    id?: string;
    filename?: string | null;
    size?: number;
    content_type?: string | null;
    content_disposition?: string | null;
    content_id?: string | null;
  };

  const combined = new Map<string, { raw: MergedAttachment }>();
  for (const item of inboundAttachments ?? []) {
    if (item?.id) {
      combined.set(item.id, { raw: { ...item, ...(detailById.get(item.id) ?? {}) } });
    }
  }
  for (const [id, detail] of detailById.entries()) {
    if (!combined.has(id)) {
      combined.set(id, { raw: detail });
    }
  }

  const result: SanitizedAttachmentMeta[] = [];
  for (const [attachmentId, { raw }] of combined.entries()) {
    const originalFilename = String(raw.filename ?? "attachment").slice(0, 200);
    const safeFilename = sanitizeFilename(originalFilename);
    const ext = extractExtension(safeFilename);
    const contentType = String(raw.content_type ?? "application/octet-stream")
      .split(";")[0]
      .trim()
      .toLowerCase()
      .slice(0, 160);
    const size = typeof raw.size === "number" && Number.isFinite(raw.size) && raw.size >= 0 ? raw.size : undefined;

    let blockedReason: string | undefined;
    if (UNSAFE_ATTACHMENT_EXTENSIONS.has(ext)) {
      blockedReason = `Blocked executable or active file extension (${ext})`;
    } else if (typeof size === "number" && size > MAX_ATTACHMENT_BYTES) {
      blockedReason = "Attachment exceeds 25 MB safety limit";
    } else if (!SAFE_PREVIEW_CONTENT_TYPES.has(contentType)) {
      blockedReason = `Preview disabled for content type (${contentType})`;
    }

    // Intentionally omit raw.download_url so expiring signed URLs are never stored in MongoDB.
    result.push({
      attachmentId,
      filename: originalFilename,
      safeFilename,
      contentType,
      ...(typeof size === "number" ? { size } : {}),
      ...(raw.content_disposition ? { contentDisposition: String(raw.content_disposition).slice(0, 40) } : {}),
      ...(raw.content_id ? { contentId: String(raw.content_id).slice(0, 200) } : {}),
      allowedForPreview: !blockedReason,
      ...(blockedReason ? { blockedReason } : {})
    });
  }

  return result.slice(0, 50);
};

export const extractThreadingHeaders = (
  headers?: Record<string, string> | null,
  internetMessageId?: string | null
) => {
  const normalized: Record<string, string> = {};
  if (headers && typeof headers === "object") {
    for (const [k, v] of Object.entries(headers)) {
      if (typeof v === "string") normalized[k.toLowerCase()] = v.trim();
    }
  }

  const messageId = (internetMessageId || normalized["message-id"] || "").trim().slice(0, 500) || undefined;
  const inReplyTo = (normalized["in-reply-to"] || "").trim().slice(0, 500) || undefined;
  const rawRefs = normalized["references"] || "";
  const references = rawRefs
    ? rawRefs
        .split(/\s+/)
        .map((r) => r.trim())
        .filter(Boolean)
        .slice(0, 25)
    : [];

  return {
    ...(messageId ? { messageId } : {}),
    ...(inReplyTo ? { inReplyTo } : {}),
    ...(references.length ? { references } : {})
  };
};
