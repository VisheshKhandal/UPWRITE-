export const TRACKING_QUERY_PARAMS = new Set([
  "utm_source",
  "utm_medium",
  "utm_campaign",
  "utm_term",
  "utm_content",
  "utm_id",
  "utm_source_platform",
  "utm_creative_format",
  "utm_marketing_tactic",
  "fbclid",
  "gclid",
  "dclid",
  "gbraid",
  "wbraid",
  "mc_cid",
  "mc_eid",
  "igshid",
  "si",
  "ref_src",
  "_hsenc",
  "_hsmi",
  "mkt_tok",
  "vero_id",
  "wickedid",
  "yclid"
]);

const BLOCKED_HOSTNAMES = new Set([
  "localhost",
  "localhost.localdomain",
  "ip6-localhost",
  "ip6-loopback",
  "metadata",
  "metadata.google.internal",
  "0.0.0.0"
]);

export class ClientSourceUrlError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "ClientSourceUrlError";
  }
}

export const getConfiguredUpwriteOrigins = (): string[] => {
  const origins: string[] = [];
  if (typeof window !== "undefined" && window.location?.origin) {
    origins.push(window.location.origin);
  }
  const configured = (import.meta as { env?: Record<string, string | undefined> }).env?.VITE_APP_ORIGIN;
  if (configured) {
    configured
      .split(",")
      .map((item) => item.trim())
      .filter(Boolean)
      .forEach((item) => origins.push(item));
  }
  return Array.from(new Set(origins));
};

const ipv4ToNum = (ip: string): number | null => {
  const parts = ip.split(".");
  if (parts.length !== 4) return null;
  let value = 0;
  for (const part of parts) {
    if (!/^\d+$/.test(part)) return null;
    const n = Number(part);
    if (!Number.isInteger(n) || n < 0 || n > 255) return null;
    value = ((value << 8) | n) >>> 0;
  }
  return value;
};

const isBlockedLiteralIpv4 = (ip: string): boolean => {
  const num = ipv4ToNum(ip);
  if (num === null) return false;
  const inCidr = (base: string, prefix: number) => {
    const baseNum = ipv4ToNum(base)!;
    const mask = (~0 << (32 - prefix)) >>> 0;
    return (num & mask) === (baseNum & mask);
  };
  return (
    inCidr("0.0.0.0", 8) ||
    inCidr("10.0.0.0", 8) ||
    inCidr("100.64.0.0", 10) ||
    inCidr("127.0.0.0", 8) ||
    inCidr("169.254.0.0", 16) ||
    inCidr("172.16.0.0", 12) ||
    inCidr("192.0.0.0", 24) ||
    inCidr("192.0.2.0", 24) ||
    inCidr("192.88.99.0", 24) ||
    inCidr("192.168.0.0", 16) ||
    inCidr("198.18.0.0", 15) ||
    inCidr("198.51.100.0", 24) ||
    inCidr("203.0.113.0", 24) ||
    inCidr("224.0.0.0", 4) ||
    inCidr("240.0.0.0", 4)
  );
};

const isBlockedHostname = (rawHostname: string): boolean => {
  const hostname = rawHostname.trim().toLowerCase().replace(/\.+$/, "");
  if (!hostname) return true;
  if (BLOCKED_HOSTNAMES.has(hostname)) return true;
  if (
    hostname.endsWith(".localhost") ||
    hostname.endsWith(".local") ||
    hostname.endsWith(".internal") ||
    hostname.endsWith(".arpa")
  ) {
    return true;
  }

  const unbracketed = hostname.replace(/^\[|\]$/g, "");
  // IPv6 literal checks
  if (unbracketed.includes(":")) {
    const cleanV6 = unbracketed.split("%")[0].toLowerCase();
    if (
      cleanV6 === "::1" ||
      cleanV6 === "::" ||
      cleanV6.startsWith("fc") ||
      cleanV6.startsWith("fd") ||
      cleanV6.startsWith("fe8") ||
      cleanV6.startsWith("fe9") ||
      cleanV6.startsWith("fea") ||
      cleanV6.startsWith("feb") ||
      cleanV6.startsWith("ff") ||
      cleanV6.startsWith("::ffff:127.") ||
      cleanV6.startsWith("::ffff:10.") ||
      cleanV6.startsWith("::ffff:169.254.") ||
      cleanV6.startsWith("::ffff:192.168.") ||
      cleanV6.startsWith("::ffff:7f")
    ) {
      return true;
    }
    return true; // Block arbitrary literal IPv6 addresses on client too
  }

  if (/^\d+\.\d+\.\d+\.\d+$/.test(unbracketed)) {
    return isBlockedLiteralIpv4(unbracketed);
  }

  if (!hostname.includes(".")) return true;
  return false;
};

export interface ClassifiedUpwriteArticleUrl {
  kind: "upwrite_article_url";
  url: string;
  username: string;
  slug: string;
}

export interface ClassifiedExternalUrl {
  kind: "external_link";
  url: string;
  dedupeKey: string;
  hostname: string;
}

export type ClassifiedSourceInput = ClassifiedUpwriteArticleUrl | ClassifiedExternalUrl;

export const matchUpwriteArticleUrl = (
  rawInput: string,
  allowedOrigins: ReadonlyArray<string>
): ClassifiedUpwriteArticleUrl | null => {
  const trimmed = rawInput.trim();
  if (!trimmed || trimmed.length > 2048 || /[\s\u0000-\u001f\u007f]/.test(trimmed)) return null;

  let candidate = trimmed;
  if (trimmed.startsWith("/articles/")) {
    const base = allowedOrigins[0];
    if (!base) return null;
    candidate = `${base.replace(/\/+$/, "")}${trimmed}`;
  } else if (!/^[a-zA-Z][a-zA-Z\d+\-.]*:/.test(candidate)) {
    candidate = `https://${candidate}`;
  }

  let parsed: URL;
  try {
    parsed = new URL(candidate);
  } catch {
    return null;
  }

  if (parsed.username || parsed.password) return null;
  if (parsed.protocol !== "https:" && parsed.protocol !== "http:") return null;

  const allowedSet = new Set(
    allowedOrigins
      .map((origin) => {
        try {
          return new URL(origin).origin.toLowerCase();
        } catch {
          return "";
        }
      })
      .filter(Boolean)
  );

  if (!allowedSet.has(parsed.origin.toLowerCase())) return null;

  const match = /^\/articles\/([^/]+)\/([^/]+)\/?$/.exec(parsed.pathname);
  if (!match) return null;

  try {
    const username = decodeURIComponent(match[1]).trim().toLowerCase();
    const slug = decodeURIComponent(match[2]).trim().toLowerCase();
    if (!username || !slug) return null;
    return {
      kind: "upwrite_article_url",
      url: parsed.toString(),
      username,
      slug
    };
  } catch {
    return null;
  }
};

export const normalizeExternalUrlInput = (rawInput: string): ClassifiedExternalUrl => {
  const trimmed = rawInput.trim();
  if (!trimmed || trimmed.length > 2048 || /[\s\u0000-\u001f\u007f]/.test(trimmed)) {
    throw new ClientSourceUrlError("Enter a valid public HTTPS URL (e.g. https://react.dev).");
  }
  if (trimmed.startsWith("//") || trimmed.startsWith("/")) {
    throw new ClientSourceUrlError("Enter a complete public HTTPS URL or a supported Upwrite article link.");
  }

  const candidate = /^[a-zA-Z][a-zA-Z\d+\-.]*:/.test(trimmed) ? trimmed : `https://${trimmed}`;

  let parsed: URL;
  try {
    parsed = new URL(candidate);
  } catch {
    throw new ClientSourceUrlError("Enter a valid public HTTPS URL.");
  }

  if (parsed.protocol !== "https:") {
    throw new ClientSourceUrlError("Only public HTTPS links are supported.");
  }
  if (parsed.username || parsed.password) {
    throw new ClientSourceUrlError("Links with embedded credentials are not allowed.");
  }
  if (parsed.port && parsed.port !== "443") {
    throw new ClientSourceUrlError("Links with nonstandard ports are not allowed.");
  }

  const hostname = parsed.hostname.toLowerCase().replace(/\.+$/, "");
  if (isBlockedHostname(hostname)) {
    throw new ClientSourceUrlError("Local, private, and internal addresses are not allowed.");
  }

  parsed.protocol = "https:";
  parsed.port = "";
  parsed.hostname = hostname;

  const kept: Array<[string, string]> = [];
  for (const [key, value] of parsed.searchParams.entries()) {
    if (!TRACKING_QUERY_PARAMS.has(key.toLowerCase())) {
      kept.push([key, value]);
    }
  }

  const cleanSearch = new URLSearchParams();
  for (const [key, value] of kept) cleanSearch.append(key, value);
  parsed.search = cleanSearch.toString() ? `?${cleanSearch.toString()}` : "";

  const dedupeSearch = new URLSearchParams();
  const sorted = [...kept].sort((a, b) => a[0].localeCompare(b[0]) || a[1].localeCompare(b[1]));
  for (const [key, value] of sorted) dedupeSearch.append(key, value);
  const cleanPathname = parsed.pathname.length > 1 ? parsed.pathname.replace(/\/+$/, "") : parsed.pathname;
  const dedupeQuery = dedupeSearch.toString() ? `?${dedupeSearch.toString()}` : "";

  return {
    kind: "external_link",
    url: parsed.toString(),
    dedupeKey: `https://${hostname}${cleanPathname}${dedupeQuery}`,
    hostname
  };
};

export const classifySourceInput = (
  rawInput: string,
  allowedOrigins: ReadonlyArray<string> = getConfiguredUpwriteOrigins()
): ClassifiedSourceInput => {
  const internalMatch = matchUpwriteArticleUrl(rawInput, allowedOrigins);
  if (internalMatch) return internalMatch;
  return normalizeExternalUrlInput(rawInput);
};

export const isSafeExternalHref = (url: string): boolean => {
  try {
    const parsed = new URL(url);
    return parsed.protocol === "https:" && !parsed.username && !parsed.password;
  } catch {
    return false;
  }
};

export const extractSinglePastedUrl = (
  pastedText: string,
  allowedOrigins: ReadonlyArray<string> = getConfiguredUpwriteOrigins()
): ClassifiedSourceInput | null => {
  const trimmed = pastedText.trim();
  if (!trimmed || /[\s\r\n]/.test(trimmed)) return null;
  if (!/^https?:\/\//i.test(trimmed) && !/^[a-z0-9-]+(\.[a-z0-9-]+)+\/\S*$/i.test(trimmed)) {
    return null;
  }
  try {
    return classifySourceInput(trimmed, allowedOrigins);
  } catch {
    return null;
  }
};
