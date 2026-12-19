import dns from "node:dns";
import type { IncomingMessage } from "node:http";
import https from "node:https";
import {
  isBlockedIpAddress,
  normalizeExternalSourceUrl,
  sanitizePlainText,
  SourceUrlValidationError
} from "../utils/sourceUrl";

export interface UrlMetadataPreviewResult {
  status: "ready" | "unavailable";
  url: string;
  dedupeKey: string;
  hostname: string;
  title: string;
  siteName?: string;
  authorName?: string;
  excerpt?: string;
  message?: string;
}

export interface DnsResolvedAddress {
  address: string;
  family: 4 | 6;
}

export type DnsLookupFn = (hostname: string) => Promise<DnsResolvedAddress[]>;

export type RequestOnceFn = (
  target: ResolvedTarget,
  remainingMs: number
) => Promise<{ statusCode: number; headers: IncomingMessage["headers"]; body: string }>;

interface UrlPreviewServiceDeps {
  dnsLookup?: DnsLookupFn;
  requestImpl?: RequestOnceFn;
  timeoutMs?: number;
  maxRedirects?: number;
  maxBytes?: number;
  maxConcurrency?: number;
  cacheTtlMs?: number;
  maxCacheEntries?: number;
}

const DEFAULT_TIMEOUT_MS = 4000;
const DEFAULT_MAX_REDIRECTS = 3;
const DEFAULT_MAX_BYTES = 256 * 1024;
const DEFAULT_MAX_CONCURRENCY = 6;
const DEFAULT_CACHE_TTL_MS = 5 * 60 * 1000;
const DEFAULT_MAX_CACHE_ENTRIES = 200;

const defaultDnsLookup: DnsLookupFn = async (hostname: string) => {
  const results = await dns.promises.lookup(hostname, { all: true, verbatim: true });
  return results.map((entry) => ({
    address: entry.address,
    family: entry.family === 6 ? 6 : 4
  }));
};

const NAMED_HTML_ENTITIES: Record<string, string> = {
  amp: "&",
  lt: "<",
  gt: ">",
  quot: '"',
  apos: "'",
  nbsp: " "
};

export const decodeHtmlEntities = (input: string): string =>
  input.replace(/&(#x[0-9a-f]+|#\d+|[a-z]+);/gi, (full, entity: string) => {
    const lower = entity.toLowerCase();
    if (lower.startsWith("#x")) {
      const code = Number.parseInt(lower.slice(2), 16);
      return Number.isFinite(code) && code > 0 && code <= 0x10ffff ? String.fromCodePoint(code) : full;
    }
    if (lower.startsWith("#")) {
      const code = Number.parseInt(lower.slice(1), 10);
      return Number.isFinite(code) && code > 0 && code <= 0x10ffff ? String.fromCodePoint(code) : full;
    }
    return NAMED_HTML_ENTITIES[lower] ?? full;
  });

const parseTagAttributes = (tag: string): Record<string, string> => {
  const attrs: Record<string, string> = {};
  const attrRegex = /([a-zA-Z_:][-a-zA-Z0-9_:.]*)\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s"'>]+))/g;
  let match: RegExpExecArray | null;
  while ((match = attrRegex.exec(tag)) !== null) {
    const key = match[1].toLowerCase();
    const rawValue = match[2] ?? match[3] ?? match[4] ?? "";
    attrs[key] = decodeHtmlEntities(rawValue);
  }
  return attrs;
};

export const extractHtmlHeadMetadata = (
  html: string,
  fallbackHostname: string
): { title: string; siteName?: string; authorName?: string; excerpt?: string } => {
  const headEndIndex = html.search(/<\/head>/i);
  const snippet = headEndIndex >= 0 ? html.slice(0, headEndIndex + 7) : html.slice(0, 65_536);

  const metaValues = new Map<string, string>();
  const metaRegex = /<meta\b(?:[^>"']|"[^"]*"|'[^']*')*>/gi;
  let match: RegExpExecArray | null;
  while ((match = metaRegex.exec(snippet)) !== null) {
    const attrs = parseTagAttributes(match[0]);
    const key = (attrs.property || attrs.name || "").trim().toLowerCase();
    const content = attrs.content?.trim();
    if (key && content && !metaValues.has(key)) {
      metaValues.set(key, content);
    }
  }

  let htmlTitle: string | undefined;
  const titleMatch = /<title\b[^>]*>([\s\S]*?)<\/title>/i.exec(snippet);
  if (titleMatch?.[1]) {
    htmlTitle = decodeHtmlEntities(titleMatch[1]);
  }

  const title =
    sanitizePlainText(metaValues.get("og:title"), 160) ??
    sanitizePlainText(metaValues.get("twitter:title"), 160) ??
    sanitizePlainText(htmlTitle, 160) ??
    fallbackHostname;

  const siteName =
    sanitizePlainText(metaValues.get("og:site_name"), 80) ??
    fallbackHostname;

  const authorName =
    sanitizePlainText(metaValues.get("author"), 80) ??
    sanitizePlainText(metaValues.get("article:author"), 80) ??
    sanitizePlainText(metaValues.get("twitter:creator"), 80);

  const excerpt =
    sanitizePlainText(metaValues.get("og:description"), 280) ??
    sanitizePlainText(metaValues.get("description"), 280) ??
    sanitizePlainText(metaValues.get("twitter:description"), 280);

  return {
    title,
    siteName,
    authorName: authorName?.startsWith("http") ? undefined : authorName,
    excerpt
  };
};

interface ResolvedTarget {
  parsed: URL;
  hostname: string;
  addresses: DnsResolvedAddress[];
}

export const resolveSafeTarget = async (
  rawUrl: string,
  dnsLookup: DnsLookupFn
): Promise<{ normalized: ReturnType<typeof normalizeExternalSourceUrl>; resolved: ResolvedTarget }> => {
  const normalized = normalizeExternalSourceUrl(rawUrl);
  const parsed = new URL(normalized.url);

  const rawAddresses = await dnsLookup(parsed.hostname);
  if (!rawAddresses.length) {
    throw new Error("DNS_RESOLUTION_EMPTY");
  }

  for (const candidate of rawAddresses) {
    if (isBlockedIpAddress(candidate.address)) {
      throw new SourceUrlValidationError("URL resolves to a blocked or private network address.", "BLOCKED_URL");
    }
  }

  return {
    normalized,
    resolved: {
      parsed,
      hostname: normalized.hostname,
      addresses: rawAddresses
    }
  };
};

interface CachedEntry {
  value: UrlMetadataPreviewResult;
  expiresAt: number;
}

export const createUrlPreviewService = (deps: UrlPreviewServiceDeps = {}) => {
  const dnsLookup = deps.dnsLookup ?? defaultDnsLookup;
  const timeoutMs = deps.timeoutMs ?? DEFAULT_TIMEOUT_MS;
  const maxRedirects = deps.maxRedirects ?? DEFAULT_MAX_REDIRECTS;
  const maxBytes = deps.maxBytes ?? DEFAULT_MAX_BYTES;
  const maxConcurrency = deps.maxConcurrency ?? DEFAULT_MAX_CONCURRENCY;
  const cacheTtlMs = deps.cacheTtlMs ?? DEFAULT_CACHE_TTL_MS;
  const maxCacheEntries = deps.maxCacheEntries ?? DEFAULT_MAX_CACHE_ENTRIES;

  const cache = new Map<string, CachedEntry>();
  let activeRequests = 0;

  const readCache = (key: string): UrlMetadataPreviewResult | null => {
    const entry = cache.get(key);
    if (!entry) return null;
    if (entry.expiresAt <= Date.now()) {
      cache.delete(key);
      return null;
    }
    // Refresh LRU order
    cache.delete(key);
    cache.set(key, entry);
    return entry.value;
  };

  const writeCache = (key: string, value: UrlMetadataPreviewResult) => {
    if (cache.size >= maxCacheEntries) {
      const oldestKey = cache.keys().next().value;
      if (oldestKey) cache.delete(oldestKey);
    }
    cache.set(key, { value, expiresAt: Date.now() + cacheTtlMs });
  };

  const requestOnce = (
    target: ResolvedTarget,
    remainingMs: number
  ): Promise<{ statusCode: number; headers: IncomingMessage["headers"]; body: string }> =>
    new Promise((resolve, reject) => {
      const primaryAddress = target.addresses[0]!;
      let settled = false;
      const done = (err: unknown, result?: { statusCode: number; headers: IncomingMessage["headers"]; body: string }) => {
        if (settled) return;
        settled = true;
        clearTimeout(timer);
        if (err) reject(err);
        else resolve(result!);
      };

      const req = https.request(
        {
          protocol: "https:",
          hostname: target.parsed.hostname,
          port: 443,
          path: `${target.parsed.pathname}${target.parsed.search}`,
          method: "GET",
          servername: target.parsed.hostname,
          headers: {
            "User-Agent": "UpwriteLinkPreview/1.0 (+https://upwrite.app)",
            Accept: "text/html,application/xhtml+xml;q=0.9,*/*;q=0.5",
            "Accept-Language": "en-US,en;q=0.9"
          },
          // Pin the exact validated IP(s) returned by dnsLookup to prevent DNS rebinding TOCTOU.
          lookup: (_hostname, options, callback) => {
            if (typeof options === "function") {
              (options as (err: null, address: string, family: number) => void)(
                null,
                primaryAddress.address,
                primaryAddress.family
              );
              return;
            }
            if (options && typeof options === "object" && "all" in options && options.all) {
              (callback as (err: null, addresses: DnsResolvedAddress[]) => void)(null, target.addresses);
              return;
            }
            callback(null, primaryAddress.address, primaryAddress.family);
          }
        },
        (res) => {
          const statusCode = res.statusCode ?? 0;
          if (statusCode >= 300 && statusCode < 400) {
            res.resume();
            done(null, { statusCode, headers: res.headers, body: "" });
            return;
          }

          const contentType = String(res.headers["content-type"] ?? "").toLowerCase();
          if (statusCode < 200 || statusCode >= 300 || (contentType && !contentType.includes("text/html") && !contentType.includes("application/xhtml+xml"))) {
            res.resume();
            done(null, { statusCode, headers: res.headers, body: "" });
            return;
          }

          const chunks: Buffer[] = [];
          let totalBytes = 0;

          res.on("data", (chunk: Buffer) => {
            if (settled) return;
            const remaining = maxBytes - totalBytes;
            if (remaining <= 0) {
              req.destroy();
              done(null, {
                statusCode,
                headers: res.headers,
                body: Buffer.concat(chunks).toString("utf8")
              });
              return;
            }

            const slice = chunk.length > remaining ? chunk.subarray(0, remaining) : chunk;
            chunks.push(slice);
            totalBytes += slice.length;

            const current = Buffer.concat(chunks).toString("utf8");
            if (current.includes("</head>") || current.includes("</HEAD>")) {
              req.destroy();
              done(null, { statusCode, headers: res.headers, body: current });
            } else if (totalBytes >= maxBytes) {
              req.destroy();
              done(null, { statusCode, headers: res.headers, body: current });
            }
          });

          res.on("end", () => {
            done(null, {
              statusCode,
              headers: res.headers,
              body: Buffer.concat(chunks).toString("utf8")
            });
          });

          res.on("error", (err) => {
            if (chunks.length) {
              done(null, {
                statusCode,
                headers: res.headers,
                body: Buffer.concat(chunks).toString("utf8")
              });
            } else {
              done(err);
            }
          });
        }
      );

      const timer = setTimeout(() => {
        req.destroy(new Error("PREVIEW_TIMEOUT"));
        done(new Error("PREVIEW_TIMEOUT"));
      }, Math.max(100, remainingMs));

      req.on("error", (err) => done(err));
      req.end();
    });

  const unavailableResult = (
    normalized: ReturnType<typeof normalizeExternalSourceUrl>
  ): UrlMetadataPreviewResult => ({
    status: "unavailable",
    url: normalized.url,
    dedupeKey: normalized.dedupeKey,
    hostname: normalized.hostname,
    title: normalized.hostname,
    siteName: normalized.hostname,
    message: "Preview unavailable. Your source is attached."
  });

  const fetchPreview = async (rawUrl: string): Promise<UrlMetadataPreviewResult> => {
    // 1. Validate & normalize input synchronously first (throws SourceUrlValidationError for blocked/invalid URLs).
    const initialNormalized = normalizeExternalSourceUrl(rawUrl);

    if (!initialNormalized.hasSensitiveQuery) {
      const cached = readCache(initialNormalized.dedupeKey);
      if (cached) {
        return {
          ...cached,
          url: initialNormalized.url
        };
      }
    }

    if (activeRequests >= maxConcurrency) {
      return unavailableResult(initialNormalized);
    }

    activeRequests += 1;
    const deadline = Date.now() + timeoutMs;

    try {
      let currentUrl = initialNormalized.url;
      let latestResolved: ResolvedTarget | null = null;

      for (let hop = 0; hop <= maxRedirects; hop += 1) {
        let target: Awaited<ReturnType<typeof resolveSafeTarget>>;
        try {
          target = await resolveSafeTarget(currentUrl, dnsLookup);
        } catch (error) {
          if (error instanceof SourceUrlValidationError) {
            throw error;
          }
          // DNS failure (NXDOMAIN / temporary failure): safe fallback without revealing internal info
          return unavailableResult(initialNormalized);
        }

        latestResolved = target.resolved;
        const remainingMs = deadline - Date.now();
        if (remainingMs <= 0) {
          return unavailableResult(initialNormalized);
        }

        const executeRequest = deps.requestImpl ?? requestOnce;
        const response = await executeRequest(latestResolved, remainingMs);

        if (response.statusCode >= 300 && response.statusCode < 400) {
          const location = response.headers.location;
          if (!location || hop === maxRedirects) {
            return unavailableResult(initialNormalized);
          }

          let nextUrl: string;
          try {
            nextUrl = new URL(Array.isArray(location) ? location[0] : location, currentUrl).toString();
          } catch {
            throw new SourceUrlValidationError("Redirect target is invalid.", "BLOCKED_URL");
          }

          // Re-validate redirect target syntax/IP rules immediately before next hop.
          normalizeExternalSourceUrl(nextUrl);
          currentUrl = nextUrl;
          continue;
        }

        if (response.statusCode < 200 || response.statusCode >= 300 || !response.body) {
          return unavailableResult(initialNormalized);
        }

        const extracted = extractHtmlHeadMetadata(response.body, initialNormalized.hostname);
        const result: UrlMetadataPreviewResult = {
          status: "ready",
          url: initialNormalized.url,
          dedupeKey: initialNormalized.dedupeKey,
          hostname: initialNormalized.hostname,
          title: extracted.title || initialNormalized.hostname,
          siteName: extracted.siteName,
          authorName: extracted.authorName,
          excerpt: extracted.excerpt
        };

        if (!initialNormalized.hasSensitiveQuery) {
          writeCache(initialNormalized.dedupeKey, result);
        }

        return result;
      }

      return unavailableResult(initialNormalized);
    } catch (error) {
      if (error instanceof SourceUrlValidationError) {
        throw error;
      }
      return unavailableResult(initialNormalized);
    } finally {
      activeRequests = Math.max(0, activeRequests - 1);
    }
  };

  return {
    fetchPreview,
    getCacheSizeForTest: () => cache.size
  };
};

export const urlPreviewService = createUrlPreviewService();
