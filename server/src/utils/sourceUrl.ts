import net from "node:net";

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

const SENSITIVE_QUERY_PARAM_PATTERN =
  /^(token|access_token|id_token|refresh_token|auth|auth_token|code|secret|sig|signature|key|api_key|apikey|password|passwd|session|sessionid|jwt|x-amz-signature|x-amz-credential|x-amz-security-token|expires|credential)$/i;

const BLOCKED_HOSTNAMES = new Set([
  "localhost",
  "localhost.localdomain",
  "ip6-localhost",
  "ip6-loopback",
  "metadata",
  "metadata.google.internal",
  "0.0.0.0"
]);

export interface NormalizedExternalSourceUrl {
  url: string;
  dedupeKey: string;
  hostname: string;
  hasSensitiveQuery: boolean;
}

export class SourceUrlValidationError extends Error {
  public readonly code: "INVALID_URL" | "BLOCKED_URL";

  constructor(message: string, code: "INVALID_URL" | "BLOCKED_URL" = "INVALID_URL") {
    super(message);
    this.name = "SourceUrlValidationError";
    this.code = code;
  }
}

export const sanitizePlainText = (value: unknown, maxLength: number): string | undefined => {
  if (typeof value !== "string") return undefined;
  const cleaned = value
    .replace(/<[^>]*>/g, " ")
    .replace(/[\u0000-\u001f\u007f]/g, " ")
    .replace(/\s+/g, " ")
    .trim();
  if (!cleaned) return undefined;
  return cleaned.length > maxLength ? `${cleaned.slice(0, maxLength - 1).trimEnd()}…` : cleaned;
};

const stripZoneId = (ip: string) => {
  const idx = ip.indexOf("%");
  return idx === -1 ? ip : ip.slice(0, idx);
};

const ipv4ToUint32 = (ip: string): number | null => {
  const parts = ip.split(".");
  if (parts.length !== 4) return null;
  let value = 0;
  for (const part of parts) {
    if (!/^\d+$/.test(part)) return null;
    const octet = Number(part);
    if (!Number.isInteger(octet) || octet < 0 || octet > 255) return null;
    value = ((value << 8) | octet) >>> 0;
  }
  return value;
};

const inIpv4Cidr = (ipNum: number, baseIp: string, prefixLength: number): boolean => {
  const baseNum = ipv4ToUint32(baseIp);
  if (baseNum === null) return false;
  const mask = prefixLength === 0 ? 0 : (~0 << (32 - prefixLength)) >>> 0;
  return (ipNum & mask) === (baseNum & mask);
};

const isBlockedIpv4 = (ip: string): boolean => {
  const num = ipv4ToUint32(ip);
  if (num === null) return true;
  return (
    inIpv4Cidr(num, "0.0.0.0", 8) || // Current network / unspecified
    inIpv4Cidr(num, "10.0.0.0", 8) || // Private RFC 1918
    inIpv4Cidr(num, "100.64.0.0", 10) || // CGNAT / RFC 6598
    inIpv4Cidr(num, "127.0.0.0", 8) || // Loopback
    inIpv4Cidr(num, "169.254.0.0", 16) || // Link-local & cloud metadata
    inIpv4Cidr(num, "172.16.0.0", 12) || // Private RFC 1918
    inIpv4Cidr(num, "192.0.0.0", 24) || // IETF protocol assignments
    inIpv4Cidr(num, "192.0.2.0", 24) || // TEST-NET-1
    inIpv4Cidr(num, "192.88.99.0", 24) || // 6to4 relay anycast
    inIpv4Cidr(num, "192.168.0.0", 16) || // Private RFC 1918
    inIpv4Cidr(num, "198.18.0.0", 15) || // Benchmarking
    inIpv4Cidr(num, "198.51.100.0", 24) || // TEST-NET-2
    inIpv4Cidr(num, "203.0.113.0", 24) || // TEST-NET-3
    inIpv4Cidr(num, "224.0.0.0", 4) || // Multicast
    inIpv4Cidr(num, "240.0.0.0", 4) // Reserved / broadcast
  );
};

const expandIpv6Hextets = (rawIp: string): number[] | null => {
  let ip = stripZoneId(rawIp).toLowerCase();
  // Convert trailing IPv4 dotted notation (e.g. ::ffff:127.0.0.1 or ::127.0.0.1) to 2 hextets
  const lastColon = ip.lastIndexOf(":");
  if (lastColon !== -1 && ip.slice(lastColon + 1).includes(".")) {
    const ipv4 = ip.slice(lastColon + 1);
    const num = ipv4ToUint32(ipv4);
    if (num === null) return null;
    const high = ((num >>> 16) & 0xffff).toString(16);
    const low = (num & 0xffff).toString(16);
    ip = `${ip.slice(0, lastColon + 1)}${high}:${low}`;
  }

  const doubleColonParts = ip.split("::");
  if (doubleColonParts.length > 2) return null;

  const left = doubleColonParts[0] ? doubleColonParts[0].split(":").filter(Boolean) : [];
  const right = doubleColonParts.length === 2 && doubleColonParts[1] ? doubleColonParts[1].split(":").filter(Boolean) : [];
  const missing = 8 - (left.length + right.length);
  if (doubleColonParts.length === 1 && missing !== 0) return null;
  if (doubleColonParts.length === 2 && missing < 0) return null;

  const fullStrings = [...left, ...Array(Math.max(0, missing)).fill("0"), ...right];
  if (fullStrings.length !== 8) return null;

  const hextets: number[] = [];
  for (const part of fullStrings) {
    if (!/^[0-9a-f]{1,4}$/.test(part)) return null;
    hextets.push(Number.parseInt(part, 16));
  }
  return hextets;
};

export const isBlockedIpAddress = (rawIp: string): boolean => {
  const ip = stripZoneId(rawIp).trim().replace(/^\[|\]$/g, "");
  const version = net.isIP(ip);
  if (version === 4) {
    return isBlockedIpv4(ip);
  }
  if (version === 6) {
    const h = expandIpv6Hextets(ip);
    if (!h) return true;

    const allZeroExceptLast = h.slice(0, 7).every((part) => part === 0);
    // :: (unspecified) or ::1 (loopback)
    if (allZeroExceptLast && (h[7] === 0 || h[7] === 1)) return true;

    // IPv4-mapped ::ffff:0:0/96 or IPv4-compatible ::0:0/96 or 64:ff9b::/96 or 64:ff9b:1::/48
    const isIpv4Mapped =
      h[0] === 0 && h[1] === 0 && h[2] === 0 && h[3] === 0 && h[4] === 0 && (h[5] === 0xffff || h[5] === 0);
    const isNat64 =
      (h[0] === 0x0064 && h[1] === 0xff9b && h[2] === 0 && h[3] === 0 && h[4] === 0 && h[5] === 0) ||
      (h[0] === 0x0064 && h[1] === 0xff9b && h[2] === 0x0001);
    if (isIpv4Mapped || isNat64) {
      const embeddedIpv4 = `${(h[6] >>> 8) & 0xff}.${h[6] & 0xff}.${(h[7] >>> 8) & 0xff}.${h[7] & 0xff}`;
      if (isBlockedIpv4(embeddedIpv4)) return true;
    }

    // fc00::/7 Unique Local Addresses (fc00..fdff)
    if ((h[0] & 0xfe00) === 0xfc00) return true;
    // fe80::/10 Link-local & fec0::/10 deprecated site-local
    if ((h[0] & 0xffc0) === 0xfe80 || (h[0] & 0xffc0) === 0xfec0) return true;
    // ff00::/8 Multicast
    if ((h[0] & 0xff00) === 0xff00) return true;
    // 100::/64 Discard-Only
    if (h[0] === 0x0100 && h[1] === 0 && h[2] === 0 && h[3] === 0) return true;
    // 2001:db8::/32 Documentation
    if (h[0] === 0x2001 && h[1] === 0x0db8) return true;
    // 2001::/32 Teredo (can encapsulate private IPv4) & 2002::/16 6to4
    if ((h[0] === 0x2001 && h[1] === 0x0000) || h[0] === 0x2002) return true;

    return false;
  }
  return true;
};

export const isBlockedHostname = (rawHostname: string): boolean => {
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
  if (net.isIP(unbracketed) !== 0) {
    return isBlockedIpAddress(unbracketed);
  }

  // Must look like a public multi-label domain (single-label hostnames like `redis`, `intranet` are internal)
  if (!hostname.includes(".")) return true;
  return false;
};

export const hasSensitiveQueryParams = (url: URL): boolean => {
  for (const [key, value] of url.searchParams.entries()) {
    if (SENSITIVE_QUERY_PARAM_PATTERN.test(key)) return true;
    if (value.length >= 64) return true;
  }
  return false;
};

export const normalizeExternalSourceUrl = (rawInput: string): NormalizedExternalSourceUrl => {
  const trimmed = rawInput.trim();
  if (!trimmed || trimmed.length > 2048 || /[\s\u0000-\u001f\u007f]/.test(trimmed)) {
    throw new SourceUrlValidationError("Enter a valid public HTTPS URL.", "INVALID_URL");
  }

  let candidate = trimmed;
  if (candidate.startsWith("//")) {
    throw new SourceUrlValidationError("Enter a complete public HTTPS URL.", "INVALID_URL");
  }

  const hasExplicitScheme = /^[a-zA-Z][a-zA-Z\d+\-.]*:/.test(candidate);
  if (!hasExplicitScheme) {
    candidate = `https://${candidate}`;
  }

  let parsed: URL;
  try {
    parsed = new URL(candidate);
  } catch {
    throw new SourceUrlValidationError("Enter a valid public HTTPS URL.", "INVALID_URL");
  }

  if (parsed.protocol !== "https:") {
    throw new SourceUrlValidationError("Only public HTTPS URLs are supported.", "BLOCKED_URL");
  }

  if (parsed.username || parsed.password) {
    throw new SourceUrlValidationError("URLs containing credentials are not allowed.", "BLOCKED_URL");
  }

  if (parsed.port && parsed.port !== "443") {
    throw new SourceUrlValidationError("Nonstandard ports are not allowed.", "BLOCKED_URL");
  }

  const hostname = parsed.hostname.toLowerCase().replace(/\.+$/, "");
  if (isBlockedHostname(hostname)) {
    throw new SourceUrlValidationError("Local, private, and internal destinations are not allowed.", "BLOCKED_URL");
  }

  parsed.protocol = "https:";
  parsed.port = "";
  parsed.hostname = hostname;

  const keptParams: Array<[string, string]> = [];
  for (const [key, value] of parsed.searchParams.entries()) {
    if (!TRACKING_QUERY_PARAMS.has(key.toLowerCase())) {
      keptParams.push([key, value]);
    }
  }

  const cleanSearch = new URLSearchParams();
  for (const [key, value] of keptParams) {
    cleanSearch.append(key, value);
  }
  parsed.search = cleanSearch.toString() ? `?${cleanSearch.toString()}` : "";

  const normalizedUrl = parsed.toString();

  // Deduplication key normalizes trailing slashes and parameter order while keeping the navigation URL intact.
  const dedupeSearch = new URLSearchParams();
  const sortedParams = [...keptParams].sort((a, b) => a[0].localeCompare(b[0]) || a[1].localeCompare(b[1]));
  for (const [key, value] of sortedParams) {
    dedupeSearch.append(key, value);
  }
  const cleanPathname = parsed.pathname.length > 1 ? parsed.pathname.replace(/\/+$/, "") : parsed.pathname;
  const dedupeQuery = dedupeSearch.toString() ? `?${dedupeSearch.toString()}` : "";
  const dedupeKey = `https://${hostname}${cleanPathname}${dedupeQuery}`;

  return {
    url: normalizedUrl,
    dedupeKey,
    hostname,
    hasSensitiveQuery: hasSensitiveQueryParams(parsed)
  };
};

export interface MatchedUpwriteArticleUrl {
  username: string;
  slug: string;
}

export const matchUpwriteArticleUrl = (
  rawInput: string,
  allowedOrigins: ReadonlyArray<string>
): MatchedUpwriteArticleUrl | null => {
  const trimmed = rawInput.trim();
  if (!trimmed || trimmed.length > 2048 || /[\s\u0000-\u001f\u007f]/.test(trimmed)) return null;

  let candidate = trimmed;
  if (!/^[a-zA-Z][a-zA-Z\d+\-.]*:/.test(candidate)) {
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

  const normalizedOrigins = new Set(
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

  if (!normalizedOrigins.has(parsed.origin.toLowerCase())) {
    return null;
  }

  const match = /^\/articles\/([^/]+)\/([^/]+)\/?$/.exec(parsed.pathname);
  if (!match) return null;

  try {
    const username = decodeURIComponent(match[1]).trim().toLowerCase();
    const slug = decodeURIComponent(match[2]).trim().toLowerCase();
    if (!username || !slug) return null;
    return { username, slug };
  } catch {
    return null;
  }
};
