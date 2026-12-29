const escapeHtml = (value = "") =>
  String(value)
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#39;");

const CANONICAL_ORIGIN = "https://upwrite.dev";

const getFrontendOrigin = (req) => {
  const proto = String(req.headers["x-forwarded-proto"] || "https").split(",")[0].trim();
  const host = String(req.headers["x-forwarded-host"] || req.headers.host || "").split(",")[0].trim();
  return host ? `${proto}://${host}` : CANONICAL_ORIGIN;
};

const getBackendEndpoints = () => {
  const raw = (process.env.BACKEND_API_URL || process.env.VITE_API_URL || "").trim().replace(/\/+$/, "");
  if (!raw || !/^https?:\/\//i.test(raw)) return null;
  const apiBase = raw.endsWith("/api/v1") ? raw : `${raw}/api/v1`;
  const backendOrigin = apiBase.replace(/\/api\/v1$/, "");
  return { apiBase, backendOrigin };
};

const optimizeCoverUrl = (url) => {
  try {
    const parsed = new URL(url);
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
    // Keep original URL.
  }
  return { url, type: url.endsWith(".jpg") || url.endsWith(".jpeg") ? "image/jpeg" : "image/png" };
};

const renderFallbackHtml = ({ title, description, image, imageType = "image/png", url, canonicalUrl = url, type = "website" }) => `<!doctype html>
<html lang="en">
  <head>
    <meta charset="UTF-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1.0" />
    <title>${escapeHtml(title)}</title>
    <meta name="description" content="${escapeHtml(description)}" />
    <meta property="og:site_name" content="Upwrite" />
    <meta property="og:type" content="${escapeHtml(type)}" />
    <meta property="og:title" content="${escapeHtml(title)}" />
    <meta property="og:description" content="${escapeHtml(description)}" />
    <meta property="og:url" content="${escapeHtml(url)}" />
    <meta property="og:image" content="${escapeHtml(image)}" />
    <meta property="og:image:secure_url" content="${escapeHtml(image)}" />
    <meta property="og:image:type" content="${escapeHtml(imageType)}" />
    <meta property="og:image:width" content="1200" />
    <meta property="og:image:height" content="630" />
    <meta name="twitter:card" content="summary_large_image" />
    <meta name="twitter:title" content="${escapeHtml(title)}" />
    <meta name="twitter:description" content="${escapeHtml(description)}" />
    <meta name="twitter:image" content="${escapeHtml(image)}" />
    <link rel="canonical" href="${escapeHtml(canonicalUrl)}" />
  </head>
  <body>
    <main>
      <h1>${escapeHtml(title)}</h1>
      <p>${escapeHtml(description)}</p>
      <p><a href="${escapeHtml(url)}">Open on Upwrite</a></p>
    </main>
  </body>
</html>`;

export default async function handler(req, res) {
  const frontendOrigin = getFrontendOrigin(req);
  const type = String(req.query?.type || "article");
  const username = String(req.query?.username || "").trim();
  const slug = String(req.query?.slug || "").trim();

  const pagePath =
    type === "profile" && username
      ? `/profile/${encodeURIComponent(username)}`
      : username && slug
        ? `/articles/${encodeURIComponent(username)}/${encodeURIComponent(slug)}`
        : "";
  const pageUrl = pagePath ? `${frontendOrigin}${pagePath}` : frontendOrigin;
  const canonicalUrl = pagePath ? `${CANONICAL_ORIGIN}${pagePath}` : `${CANONICAL_ORIGIN}/`;

  const defaultImage = `${frontendOrigin}/upwrite-og.png`;
  const endpoints = getBackendEndpoints();

  res.setHeader("Content-Type", "text/html; charset=utf-8");
  res.setHeader("Cache-Control", "public, s-maxage=300, stale-while-revalidate=3600");

  if (endpoints && username) {
    try {
      const shareHtmlUrl =
        type === "profile"
          ? `${endpoints.backendOrigin}/profile/${encodeURIComponent(username)}?clientOrigin=${encodeURIComponent(frontendOrigin)}`
          : `${endpoints.backendOrigin}/articles/${encodeURIComponent(username)}/${encodeURIComponent(slug)}?clientOrigin=${encodeURIComponent(frontendOrigin)}`;

      const htmlResp = await fetch(shareHtmlUrl, {
        headers: { accept: "text/html" },
        signal: AbortSignal.timeout(4500)
      });

      if (htmlResp.ok) {
        const html = await htmlResp.text();
        if (html.includes('property="og:title"')) {
          return res.status(200).send(html);
        }
      }
    } catch {
      // Fall through to JSON API fallback.
    }

    if (type === "article" && slug) {
      try {
        const apiResp = await fetch(
          `${endpoints.apiBase}/articles/${encodeURIComponent(username)}/${encodeURIComponent(slug)}`,
          { signal: AbortSignal.timeout(4500) }
        );
        if (apiResp.ok) {
          const payload = await apiResp.json();
          const article = payload?.data;
          if (article?.title) {
            const authorName = article.author?.name || article.author?.username || username;
            const readingTime = `${article.readingTimeMinutes || 1} min read`;
            const description = [article.excerpt?.trim(), `By ${authorName}`, readingTime]
              .filter(Boolean)
              .join(" · ")
              .slice(0, 220);
            const cover = article.coverImage?.url || article.coverImage?.secureUrl;
            const ogImg = cover
              ? optimizeCoverUrl(cover)
              : {
                  url: `${endpoints.backendOrigin}/share/articles/${encodeURIComponent(username)}/${encodeURIComponent(slug)}/og.png`,
                  type: "image/png"
                };

            return res.status(200).send(
              renderFallbackHtml({
                title: article.title,
                description,
                image: ogImg.url,
                imageType: ogImg.type,
                url: pageUrl,
                canonicalUrl,
                type: "article"
              })
            );
          }
        }
      } catch {
        // Fall through to static brand OG fallback.
      }
    }
  }

  return res.status(200).send(
    renderFallbackHtml({
      title: "Upwrite",
      description: "Upwrite is a calm, premium knowledge-sharing platform for learners, builders, writers, and creators.",
      image: defaultImage,
      url: pageUrl,
      canonicalUrl,
      type: "website"
    })
  );
}
