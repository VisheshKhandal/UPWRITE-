import fs from "node:fs";
import path from "node:path";
import { Resvg } from "@resvg/resvg-js";
import { ArticleModel, ArticleStatus } from "../models/Article";
import { UserModel } from "../models/User";
import { env } from "../config/env";
import { buildVisibilityFilter } from "./contentAccess.service";

const escapeHtml = (value: string) =>
  value
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#39;");

const loadLogoDataUri = (): string | null => {
  const candidates = [
    path.resolve(process.cwd(), "assets/upwrite-logo.png"),
    path.resolve(__dirname, "../../assets/upwrite-logo.png"),
    path.resolve(__dirname, "../../../client/public/UPWRITE logo.png")
  ];

  for (const filePath of candidates) {
    try {
      if (fs.existsSync(filePath)) {
        const buf = fs.readFileSync(filePath);
        return `data:image/png;base64,${buf.toString("base64")}`;
      }
    } catch {
      // Try next candidate path.
    }
  }
  return null;
};

const UPWRITE_LOGO_DATA_URI = loadLogoDataUri();

const trimTrailingSlash = (value: string) => value.replace(/\/+$/, "");

const resolveOrigin = (originOverride?: string) =>
  trimTrailingSlash(originOverride?.trim() || env.CLIENT_URL);

const absoluteUrl = (value?: string, baseOrigin = env.CLIENT_URL) => {
  if (!value) return `${trimTrailingSlash(baseOrigin)}/upwrite-og.png`;
  try {
    return new URL(value, baseOrigin).toString();
  } catch {
    return `${trimTrailingSlash(baseOrigin)}/upwrite-og.png`;
  }
};

const optimizeCoverImageForOg = (rawUrl: string): { url: string; type?: string } => {
  try {
    const parsed = new URL(rawUrl);
    if (
      parsed.hostname.endsWith("res.cloudinary.com") &&
      parsed.pathname.includes("/image/upload/") &&
      !parsed.pathname.includes("/image/upload/f_") &&
      !parsed.pathname.includes("/image/upload/w_")
    ) {
      parsed.pathname = parsed.pathname.replace(
        "/image/upload/",
        "/image/upload/c_fill,w_1200,h_630,q_auto:good,f_jpg/"
      );
      return { url: parsed.toString(), type: "image/jpeg" };
    }
  } catch {
    // Keep original URL when parsing fails.
  }
  return { url: rawUrl };
};

const wrapTextLines = (text: string, maxCharsPerLine: number, maxLines: number): string[] => {
  const words = text.trim().replace(/\s+/g, " ").split(" ").filter(Boolean);
  if (!words.length) return ["Upwrite"];

  const lines: string[] = [];
  let current = "";

  for (const word of words) {
    const candidate = current ? `${current} ${word}` : word;
    if (candidate.length <= maxCharsPerLine) {
      current = candidate;
      continue;
    }

    if (current) {
      lines.push(current);
      if (lines.length === maxLines) {
        const last = lines[maxLines - 1]!;
        lines[maxLines - 1] = last.length > maxCharsPerLine - 1 ? `${last.slice(0, maxCharsPerLine - 1)}…` : `${last}…`;
        return lines;
      }
    }

    if (word.length > maxCharsPerLine) {
      current = `${word.slice(0, maxCharsPerLine - 1)}…`;
    } else {
      current = word;
    }
  }

  if (current && lines.length < maxLines) {
    lines.push(current);
  }
  return lines;
};

export interface ArticleShareMeta {
  title: string;
  articleTitle: string;
  description: string;
  image: string;
  imageType: string;
  imageWidth: number;
  imageHeight: number;
  url: string;
  author: string;
  authorUsername: string;
  readingTime: string;
  tag?: string;
}

export interface ProfileShareMeta {
  title: string;
  name: string;
  username: string;
  description: string;
  image: string;
  url: string;
}

export const sharePreviewService = {
  async article(username: string, slug: string, options?: { clientOrigin?: string; imageBaseOrigin?: string }) {
    const author = await UserModel.findOne({ username })
      .select("_id name username")
      .lean<{ _id: unknown; name?: string; username: string }>();
    if (!author) return null;

    const visibilityFilter = await buildVisibilityFilter();
    const article = await ArticleModel.findOne({
      $and: [
        {
          author: author._id,
          slug,
          status: ArticleStatus.PUBLISHED,
          deletedAt: { $exists: false }
        },
        visibilityFilter
      ]
    })
      .select("title excerpt coverImage readingTimeMinutes tags")
      .lean();

    if (!article) return null;

    const clientOrigin = resolveOrigin(options?.clientOrigin);
    const imageBaseOrigin = resolveOrigin(options?.imageBaseOrigin ?? options?.clientOrigin);

    const articleTitle = article.title;
    const title = `${articleTitle} | Upwrite`;
    const authorName = author.name || author.username;
    const byline = `By ${authorName}`;
    const readingTime = `${article.readingTimeMinutes || 1} min read`;
    const cleanExcerpt = article.excerpt?.trim();
    const description = [cleanExcerpt, byline, readingTime].filter(Boolean).join(" · ").slice(0, 220);
    const url = `${clientOrigin}/articles/${encodeURIComponent(author.username)}/${encodeURIComponent(slug)}`;
    const fallbackPng = `${imageBaseOrigin}/share/articles/${encodeURIComponent(author.username)}/${encodeURIComponent(slug)}/og.png`;

    let image = fallbackPng;
    let imageType = "image/png";
    if (article.coverImage?.url) {
      const resolved = absoluteUrl(article.coverImage.url, clientOrigin);
      const optimized = optimizeCoverImageForOg(resolved);
      image = optimized.url;
      imageType = optimized.type ?? (image.endsWith(".jpg") || image.endsWith(".jpeg") ? "image/jpeg" : "image/png");
    }

    return {
      title,
      articleTitle,
      description,
      image,
      imageType,
      imageWidth: 1200,
      imageHeight: 630,
      url,
      author: authorName,
      authorUsername: author.username,
      readingTime,
      tag: Array.isArray(article.tags) && article.tags[0] ? String(article.tags[0]) : undefined
    } satisfies ArticleShareMeta;
  },

  async profile(username: string, options?: { clientOrigin?: string; imageBaseOrigin?: string }) {
       const user = await UserModel.findOne({ username })
      .select("name username bio avatar privacySettings.profileVisibility")
      .lean<{ name?: string; username: string; bio?: string; avatar?: { url?: string }; privacySettings?: { profileVisibility?: string } }>();
    if (!user || user.privacySettings?.profileVisibility === "private") return null;

    const clientOrigin = resolveOrigin(options?.clientOrigin);
    const imageBaseOrigin = resolveOrigin(options?.imageBaseOrigin ?? options?.clientOrigin);
    const name = user.name || user.username;
    const url = `${clientOrigin}/profile/${encodeURIComponent(user.username)}`;
    const image = user.avatar?.url
      ? optimizeCoverImageForOg(absoluteUrl(user.avatar.url, clientOrigin)).url
      : `${imageBaseOrigin}/share/upwrite-og.png`;

    return {
      title: `${name} (@${user.username}) | Upwrite`,
      name,
      username: user.username,
      description: user.bio?.trim() || `Read articles and learning logs by ${name} on Upwrite.`,
      image,
      url
    } satisfies ProfileShareMeta;
  },

  renderArticleHtml(meta: ArticleShareMeta, options?: { redirect?: boolean }) {
    const title = escapeHtml(meta.title);
    const articleTitle = escapeHtml(meta.articleTitle);
    const description = escapeHtml(meta.description);
    const author = escapeHtml(meta.author);
    const readingTime = escapeHtml(meta.readingTime);
    const url = escapeHtml(meta.url);
    const image = escapeHtml(meta.image);
    const imageType = escapeHtml(meta.imageType);
    const redirectMeta = options?.redirect === false ? "" : `\n    <meta http-equiv="refresh" content="0;url=${url}" />`;

    return `<!doctype html>
<html lang="en">
  <head>
    <meta charset="UTF-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1.0" />
    <title>${title}</title>
    <meta name="description" content="${description}" />
    <meta name="author" content="${author}" />
    <meta property="og:site_name" content="Upwrite" />
    <meta property="og:type" content="article" />
    <meta property="og:title" content="${articleTitle}" />
    <meta property="og:description" content="${description}" />
    <meta property="og:url" content="${url}" />
    <meta property="og:image" content="${image}" />
    <meta property="og:image:secure_url" content="${image}" />
    <meta property="og:image:type" content="${imageType}" />
    <meta property="og:image:width" content="${meta.imageWidth}" />
    <meta property="og:image:height" content="${meta.imageHeight}" />
    <meta property="og:image:alt" content="${articleTitle} — Upwrite" />
    <meta property="article:author" content="${author}" />
    <meta name="twitter:card" content="summary_large_image" />
    <meta name="twitter:title" content="${articleTitle}" />
    <meta name="twitter:description" content="${description}" />
    <meta name="twitter:image" content="${image}" />
    <meta name="upwrite:reading_time" content="${readingTime}" />
    <link rel="canonical" href="${url}" />${redirectMeta}
  </head>
  <body>
    <main>
      <h1>${articleTitle}</h1>
      <p>${description}</p>
      <p><a href="${url}">Read on Upwrite</a></p>
    </main>
  </body>
</html>`;
  },

  renderProfileHtml(meta: ProfileShareMeta, options?: { redirect?: boolean }) {
    const title = escapeHtml(meta.title);
    const name = escapeHtml(meta.name);
    const description = escapeHtml(meta.description);
    const url = escapeHtml(meta.url);
    const image = escapeHtml(meta.image);
    const redirectMeta = options?.redirect === false ? "" : `\n    <meta http-equiv="refresh" content="0;url=${url}" />`;

    return `<!doctype html>
<html lang="en">
  <head>
    <meta charset="UTF-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1.0" />
    <title>${title}</title>
    <meta name="description" content="${description}" />
    <meta property="og:site_name" content="Upwrite" />
    <meta property="og:type" content="profile" />
    <meta property="og:title" content="${title}" />
    <meta property="og:description" content="${description}" />
    <meta property="og:url" content="${url}" />
    <meta property="og:image" content="${image}" />
    <meta property="og:image:alt" content="${name} on Upwrite" />
    <meta name="twitter:card" content="summary_large_image" />
    <meta name="twitter:title" content="${title}" />
    <meta name="twitter:description" content="${description}" />
    <meta name="twitter:image" content="${image}" />
    <link rel="canonical" href="${url}" />${redirectMeta}
  </head>
  <body>
    <main>
      <h1>${name}</h1>
      <p>${description}</p>
      <p><a href="${url}">View on Upwrite</a></p>
    </main>
  </body>
</html>`;
  },

  renderCardSvg(params: { title: string; subtitle: string; author?: string; readingTime?: string; tag?: string }) {
    const titleLines = wrapTextLines(params.title, 30, 3);
    const fontFamily = "Inter, Segoe UI, Noto Sans, Liberation Sans, DejaVu Sans, Arial, sans-serif";
    const startY = titleLines.length === 1 ? 305 : titleLines.length === 2 ? 275 : 245;
    const lineHeight = 68;

    const titleTspans = titleLines
      .map(
        (line, index) =>
          `<tspan x="88" y="${startY + index * lineHeight}">${escapeHtml(line)}</tspan>`
      )
      .join("");

    const logoBlock = UPWRITE_LOGO_DATA_URI
      ? `<rect x="88" y="72" width="68" height="68" rx="16" fill="#161b26" stroke="#2c3649" stroke-width="1.5"/>
         <image href="${UPWRITE_LOGO_DATA_URI}" x="96" y="80" width="52" height="52" preserveAspectRatio="xMidYMid meet"/>`
      : `<rect x="88" y="72" width="68" height="68" rx="16" fill="#10b981"/>
         <text x="122" y="118" text-anchor="middle" font-family="${fontFamily}" font-size="36" font-weight="800" fill="#07120e">U</text>`;

    const tagChip = params.tag
      ? `<rect x="920" y="84" width="192" height="42" rx="21" fill="#132b24" stroke="#1f6f58" stroke-width="1.5"/>
         <text x="1016" y="111" text-anchor="middle" font-family="${fontFamily}" font-size="20" font-weight="600" fill="#6ee7b7">${escapeHtml(params.tag.slice(0, 16))}</text>`
      : "";

    const footerMeta = [params.author ? `By ${params.author}` : null, params.readingTime || null]
      .filter(Boolean)
      .join("  ·  ");

    return `<svg xmlns="http://www.w3.org/2000/svg" width="1200" height="630" viewBox="0 0 1200 630">
  <defs>
    <linearGradient id="bg" x1="0" y1="0" x2="1" y2="1">
      <stop offset="0%" stop-color="#0b0f17"/>
      <stop offset="60%" stop-color="#0f1520"/>
      <stop offset="100%" stop-color="#0d1e1a"/>
    </linearGradient>
    <radialGradient id="glow" cx="85%" cy="15%" r="55%">
      <stop offset="0%" stop-color="#10b981" stop-opacity="0.22"/>
      <stop offset="100%" stop-color="#10b981" stop-opacity="0"/>
    </radialGradient>
  </defs>
  <rect width="1200" height="630" fill="url(#bg)"/>
  <rect width="1200" height="630" fill="url(#glow)"/>
  <rect x="44" y="40" width="1112" height="550" rx="28" fill="#111622" fill-opacity="0.86" stroke="#232c3d" stroke-width="2"/>
  ${logoBlock}
  <text x="176" y="103" font-family="${fontFamily}" font-size="30" font-weight="750" fill="#f8fafc">Upwrite</text>
  <text x="176" y="133" font-family="${fontFamily}" font-size="18" font-weight="500" fill="#94a3b8">${escapeHtml(params.subtitle)}</text>
  ${tagChip}
  <text font-family="${fontFamily}" font-size="54" font-weight="750" fill="#f8fafc" letter-spacing="-0.8">
    ${titleTspans}
  </text>
  <line x1="88" y1="482" x2="1112" y2="482" stroke="#232c3d" stroke-width="1.5"/>
  <text x="88" y="534" font-family="${fontFamily}" font-size="25" font-weight="600" fill="#cbd5e1">${escapeHtml(footerMeta || "Read, write, and build your learning library")}</text>
  <text x="1112" y="534" text-anchor="end" font-family="${fontFamily}" font-size="22" font-weight="600" fill="#34d399">upwrite</text>
</svg>`;
  },

  renderFallbackImage(meta: ArticleShareMeta) {
    return this.renderCardSvg({
      title: meta.articleTitle,
      subtitle: "Read, write, and build your learning library",
      author: meta.author,
      readingTime: meta.readingTime,
      tag: meta.tag
    });
  },

  renderCardPng(params: { title: string; subtitle: string; author?: string; readingTime?: string; tag?: string }): Buffer {
    const svg = this.renderCardSvg(params);
    const resvg = new Resvg(svg, {
      fitTo: { mode: "width", value: 1200 },
      font: {
        loadSystemFonts: true
      }
    });
    return Buffer.from(resvg.render().asPng());
  },

  renderArticlePng(meta: ArticleShareMeta): Buffer {
    return this.renderCardPng({
      title: meta.articleTitle,
      subtitle: "Read, write, and build your learning library",
      author: meta.author,
      readingTime: meta.readingTime,
      tag: meta.tag
    });
  },

  renderBrandPng(): Buffer {
    return this.renderCardPng({
      title: "Read, write, and build your learning library.",
      subtitle: "Calm knowledge-sharing platform",
      author: "Upwrite",
      readingTime: "Articles · Notes · Flashcards"
    });
  }
};
