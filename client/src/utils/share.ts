export interface ShareTarget {
  kind: "article" | "post" | "profile" | "page";
  id?: string;
  title: string;
  subtitle?: string;
  authorName?: string;
  readingTimeMinutes?: number;
  imageUrl?: string;
  url: string;
}

const trimTrailingSlash = (value: string) => value.replace(/\/+$/, "");

export const getPublicOrigin = (): string => {
  const env = (import.meta as { env?: Record<string, string | undefined> }).env;
  const configured = env?.VITE_PUBLIC_APP_URL?.trim();
  if (configured) return trimTrailingSlash(configured);
  if (typeof window !== "undefined") return trimTrailingSlash(window.location.origin);
  return "";
};

export const buildArticleShareUrl = (username?: string, slug?: string): string => {
  const origin = getPublicOrigin();
  if (username?.trim() && slug?.trim()) {
    return `${origin}/articles/${encodeURIComponent(username.trim())}/${encodeURIComponent(slug.trim())}`;
  }
  if (typeof window !== "undefined") {
    return window.location.href;
  }
  return origin || "/";
};

export const buildProfileShareUrl = (username?: string): string => {
  const origin = getPublicOrigin();
  if (username?.trim()) {
    return `${origin}/profile/${encodeURIComponent(username.trim())}`;
  }
  if (typeof window !== "undefined") {
    return window.location.href;
  }
  return origin || "/";
};

export const isLocalhostUrl = (url: string): boolean => {
  try {
    const parsed = new URL(url);
    return parsed.hostname === "localhost" || parsed.hostname === "127.0.0.1" || parsed.hostname === "[::1]";
  } catch {
    return /^https?:\/\/(localhost|127\.0\.0\.1|\[::1\])/i.test(url);
  }
};

export const displayShareUrl = (url: string): string => {
  try {
    const parsed = new URL(url);
    const path = parsed.pathname === "/" ? "" : parsed.pathname;
    const shortened = path.length > 36 ? `${path.slice(0, 33)}…` : path;
    return `${parsed.host}${shortened}`;
  } catch {
    return url;
  }
};

export const buildWhatsAppShareText = (target: ShareTarget): string => {
  const cleanTitle = target.title.trim() || "Upwrite";
  const byline = target.authorName?.trim()
    ? `By ${target.authorName.trim()} on Upwrite`
    : "Upwrite";
  // Keep URL on its own clean line so WhatsApp parses it as a clickable link + fetches OG preview.
  return `*${cleanTitle}*\n${byline}\n\n${target.url}`;
};

export const buildWhatsAppShareUrl = (target: ShareTarget): string =>
  `https://wa.me/?text=${encodeURIComponent(buildWhatsAppShareText(target))}`;

export const buildXShareUrl = (target: ShareTarget): string => {
  const summary = target.authorName?.trim()
    ? `${target.title.trim()} by ${target.authorName.trim()} on Upwrite`
    : `${target.title.trim()} on Upwrite`;
  return `https://twitter.com/intent/tweet?text=${encodeURIComponent(summary)}&url=${encodeURIComponent(target.url)}`;
};

export const buildLinkedInShareUrl = (target: ShareTarget): string =>
  `https://www.linkedin.com/sharing/share-offsite/?url=${encodeURIComponent(target.url)}`;

export const canUseNativeShare = (): boolean =>
  typeof navigator !== "undefined" && typeof navigator.share === "function";

export const copyTextToClipboard = async (text: string): Promise<boolean> => {
  if (typeof navigator !== "undefined" && navigator.clipboard?.writeText) {
    try {
      await navigator.clipboard.writeText(text);
      return true;
    } catch {
      // Fallback below for non-secure or restricted clipboard contexts.
    }
  }
  if (typeof document === "undefined") return false;
  try {
    const textarea = document.createElement("textarea");
    textarea.value = text;
    textarea.setAttribute("readonly", "");
    textarea.style.position = "fixed";
    textarea.style.opacity = "0";
    textarea.style.pointerEvents = "none";
    document.body.appendChild(textarea);
    textarea.select();
    const ok = document.execCommand("copy");
    textarea.remove();
    return ok;
  } catch {
    return false;
  }
};
