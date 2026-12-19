import { createRequire } from "node:module";
import test from "node:test";
import assert from "node:assert/strict";

const require = createRequire(import.meta.url);

const {
  isBlockedHostname,
  isBlockedIpAddress,
  matchUpwriteArticleUrl,
  normalizeExternalSourceUrl,
  sanitizePlainText,
  SourceUrlValidationError
} = require("../src/utils/sourceUrl.ts");

const {
  createUrlPreviewService,
  decodeHtmlEntities,
  extractHtmlHeadMetadata
} = require("../src/services/urlPreview.service.ts");

const {
  createPostSchema,
  previewSourceSchema,
  resolveArticleSourceSchema
} = require("../src/validations/post.validation.ts");

const {
  POST_BODY_MAX_LENGTH,
  POST_MAX_SOURCES,
  POST_TITLE_MAX_LENGTH,
  PostSourceKind
} = require("../src/models/Post.ts");

const {
  enrichPostsWithSources,
  resolvePublicUpwriteArticle,
  validateAndPreparePostSources
} = require("../src/services/postSources.service.ts");

const { ArticleModel } = require("../src/models/Article.ts");
const { UserModel } = require("../src/models/User.ts");

test("normalizeExternalSourceUrl adds https scheme, strips tracking params, and builds canonical dedupeKey", () => {
  const first = normalizeExternalSourceUrl("react.dev/learn/?utm_source=x&fbclid=y&b=2&a=1#section");
  const second = normalizeExternalSourceUrl("https://REACT.DEV/learn?a=1&b=2&si=abc");

  assert.equal(first.url, "https://react.dev/learn/?b=2&a=1#section");
  assert.equal(first.hostname, "react.dev");
  assert.equal(first.dedupeKey, "https://react.dev/learn?a=1&b=2");
  assert.equal(first.dedupeKey, second.dedupeKey);
  assert.equal(first.hasSensitiveQuery, false);
});

test("normalizeExternalSourceUrl flags sensitive query parameters cleanly", () => {
  const withToken = normalizeExternalSourceUrl("https://docs.example.com/share?token=supersecretvalue&view=1");
  assert.equal(withToken.hasSensitiveQuery, true);
});

test("SSRF checks block localhost, private/reserved IPv4, link-local metadata, credentials, non-https, and nonstandard ports", () => {
  const blockedUrls = [
    "http://react.dev/learn",
    "javascript:alert(1)",
    "file:///etc/passwd",
    "https://user:pass@react.dev/learn",
    "https://react.dev:8443/learn",
    "https://localhost/admin",
    "https://localhost.localdomain/test",
    "https://service.internal/health",
    "https://printer.local/status",
    "https://intranet/docs",
    "https://metadata.google.internal/computeMetadata/v1/",
    "https://127.0.0.1/secret",
    "https://10.0.0.5/internal",
    "https://172.16.10.2/metrics",
    "https://192.168.1.1/router",
    "https://169.254.169.254/latest/meta-data/",
    "https://100.64.0.1/cgnat",
    "https://0.0.0.0/",
    "https://[::1]/",
    "https://[fc00::1]/",
    "https://[fd12:3456::1]/",
    "https://[fe80::1]/",
    "https://[::ffff:127.0.0.1]/",
    "https://[::ffff:169.254.169.254]/"
  ];

  for (const url of blockedUrls) {
    assert.throws(
      () => normalizeExternalSourceUrl(url),
      (err) => err instanceof SourceUrlValidationError,
      `Expected URL to be blocked: ${url}`
    );
  }

  assert.equal(isBlockedIpAddress("93.184.216.34"), false);
  assert.equal(isBlockedIpAddress("2606:2800:220:1:248:1893:25c8:1946"), false);
  assert.equal(isBlockedIpAddress("64:ff9b::10.0.0.1"), true);
  assert.equal(isBlockedHostname("redis"), true);
  assert.equal(isBlockedHostname("developer.mozilla.org"), false);
});

test("matchUpwriteArticleUrl resolves only configured Upwrite origin article URLs", () => {
  const allowed = ["https://upwrite.app", "http://localhost:5173"];

  const matched = matchUpwriteArticleUrl("https://upwrite.app/articles/Ada/Deep-Work/?utm_source=copy", allowed);
  assert.deepEqual(matched, { username: "ada", slug: "deep-work" });

  const localMatched = matchUpwriteArticleUrl("http://localhost:5173/articles/ada/deep-work", allowed);
  assert.deepEqual(localMatched, { username: "ada", slug: "deep-work" });

  const externalSamePath = matchUpwriteArticleUrl("https://evil.example.com/articles/ada/deep-work", allowed);
  assert.equal(externalSamePath, null);
});

test("HTML metadata extraction decodes entities, strips tags safely, and falls back gracefully", () => {
  assert.equal(decodeHtmlEntities("Hooks &amp; Effects &lt;v19&gt; &#x2014; Guide"), "Hooks & Effects <v19> \u2014 Guide");
  assert.equal(sanitizePlainText("<script>alert(1)</script> Hello   <b>World</b>", 50), "alert(1) Hello World");

  const meta = extractHtmlHeadMetadata(
    `<!doctype html><html><head>
      <meta property="og:title" content="Thinking in &quot;React&quot; <img src=x onerror=alert(1)>">
      <meta property="og:site_name" content="React Docs">
      <meta name="author" content="Dan Abramov">
      <meta property="og:description" content="Learn component composition cleanly.">
      <title>Ignored fallback</title>
    </head><body></body></html>`,
    "react.dev"
  );

  assert.equal(meta.title, 'Thinking in "React"');
  assert.equal(meta.siteName, "React Docs");
  assert.equal(meta.authorName, "Dan Abramov");
  assert.equal(meta.excerpt, "Learn component composition cleanly.");

  const fallbackMeta = extractHtmlHeadMetadata("<html><body>Plain page without head tags</body></html>", "example.org");
  assert.equal(fallbackMeta.title, "example.org");
  assert.equal(fallbackMeta.siteName, "example.org");
});

test("urlPreviewService pins DNS IP, blocks DNS rebinding & private redirects, handles failures gracefully, and skips cache for sensitive URLs", async () => {
  let calls = 0;
  const service = createUrlPreviewService({
    dnsLookup: async (host) => {
      if (host === "rebind.example.com") return [{ address: "127.0.0.1", family: 4 }];
      if (host === "redirect-internal.example.com") return [{ address: "93.184.216.34", family: 4 }];
      if (host === "private-target.example.com") return [{ address: "10.0.0.4", family: 4 }];
      return [{ address: "93.184.216.34", family: 4 }];
    },
    requestImpl: async (target) => {
      calls += 1;
      assert.equal(target.addresses[0]?.address, "93.184.216.34");
      if (target.parsed.hostname === "redirect-internal.example.com") {
        return {
          statusCode: 302,
          headers: { location: "https://private-target.example.com/secret" },
          body: ""
        };
      }
      if (target.parsed.hostname === "blocked-by-site.example.com") {
        return { statusCode: 403, headers: {}, body: "Forbidden" };
      }
      if (target.parsed.hostname === "timeout.example.com") {
        throw new Error("REQUEST_TIMEOUT");
      }
      return {
        statusCode: 200,
        headers: { "content-type": "text/html; charset=utf-8" },
        body: "<html><head><title>Public Reference</title></head></html>"
      };
    }
  });

  // 1. DNS returning loopback blocked before requestImpl
  const callsBeforeRebind = calls;
  await assert.rejects(
    () => service.fetchPreview("https://rebind.example.com/article"),
    (err) => err instanceof SourceUrlValidationError && err.code === "BLOCKED_URL"
  );
  assert.equal(calls, callsBeforeRebind);

  // 2. Redirect into internal DNS IP blocked on hop
  await assert.rejects(
    () => service.fetchPreview("https://redirect-internal.example.com/start"),
    (err) => err instanceof SourceUrlValidationError && err.code === "BLOCKED_URL"
  );

  // 3. HTTP 403 returns non-fatal unavailable status
  const forbiddenPreview = await service.fetchPreview("https://blocked-by-site.example.com/paywall");
  assert.equal(forbiddenPreview.status, "unavailable");
  assert.equal(forbiddenPreview.title, "blocked-by-site.example.com");
  assert.equal(forbiddenPreview.message, "Preview unavailable. Your source is attached.");

  // 4. Network timeout returns non-fatal unavailable status
  const timedOutPreview = await service.fetchPreview("https://timeout.example.com/slow");
  assert.equal(timedOutPreview.status, "unavailable");
  assert.equal(timedOutPreview.message, "Preview unavailable. Your source is attached.");

  // 5. Public URL caches cleanly, whereas tokenized URL bypasses cache
  const callsBeforeCacheTest = calls;
  const okFirst = await service.fetchPreview("https://docs.example.com/guide?utm_source=newsletter");
  const okSecond = await service.fetchPreview("https://docs.example.com/guide");
  assert.equal(okFirst.status, "ready");
  assert.equal(okFirst.title, "Public Reference");
  assert.equal(okSecond.title, "Public Reference");
  assert.equal(calls - callsBeforeCacheTest, 1);

  const callsBeforeSensitive = calls;
  await service.fetchPreview("https://docs.example.com/private-doc?token=my_secret_token_123");
  await service.fetchPreview("https://docs.example.com/private-doc?token=my_secret_token_123");
  assert.equal(calls - callsBeforeSensitive, 2);
});

test("post.validation enforces aligned length limits and max 5 sources contract", () => {
  assert.equal(POST_TITLE_MAX_LENGTH, 120);
  assert.equal(POST_BODY_MAX_LENGTH, 5000);
  assert.equal(POST_MAX_SOURCES, 5);

  const validLargeBody = createPostSchema.safeParse({
    body: {
      title: "Aligned learning log",
      body: "x".repeat(4800),
      type: "learning",
      sources: [
        { kind: PostSourceKind.UPWRITE_ARTICLE, articleId: "0123456789abcdef01234567" },
        { kind: PostSourceKind.EXTERNAL_LINK, url: "https://react.dev/learn", title: "React Docs" }
      ]
    }
  });
  assert.equal(validLargeBody.success, true);

  const tooManySources = createPostSchema.safeParse({
    body: {
      title: "Too many sources",
      body: "Valid body",
      sources: Array.from({ length: 6 }, (_, i) => ({
        kind: PostSourceKind.EXTERNAL_LINK,
        url: `https://example.com/${i}`
      }))
    }
  });
  assert.equal(tooManySources.success, false);

  const tooLongBody = createPostSchema.safeParse({
    body: {
      title: "Too long",
      body: "x".repeat(5001)
    }
  });
  assert.equal(tooLongBody.success, false);

  const forgedInternalArticle = createPostSchema.safeParse({
    body: {
      body: "Valid body",
      sources: [{ kind: PostSourceKind.UPWRITE_ARTICLE, articleId: "not-an-object-id" }]
    }
  });
  assert.equal(forgedInternalArticle.success, false);

  assert.equal(previewSourceSchema.safeParse({ body: { url: "https://react.dev" } }).success, true);
  assert.equal(resolveArticleSourceSchema.safeParse({ query: {} }).success, false);
});

test("validateAndPreparePostSources & enrichPostsWithSources enforce published-only visibility, batch lookup, and backward compatibility", async () => {
  const originalCountDocuments = ArticleModel.countDocuments;
  const originalArticleFind = ArticleModel.find;
  const originalArticleFindOne = ArticleModel.findOne;
  const originalUserFindOne = UserModel.findOne;

  const publishedId = "aaaaaaaaaaaaaaaaaaaaaaaa";
  const privateOrDeletedId = "bbbbbbbbbbbbbbbbbbbbbbbb";

  try {
    // 1. Validate rejects duplicate external or duplicate internal sources
    ArticleModel.countDocuments = async () => 1;
    await assert.rejects(
      () =>
        validateAndPreparePostSources([
          { kind: PostSourceKind.EXTERNAL_LINK, url: "https://react.dev/learn/?utm_source=1" },
          { kind: PostSourceKind.EXTERNAL_LINK, url: "https://react.dev/learn" }
        ]),
      /Duplicate external source URL/i
    );

    // 2. Reject unpublished article on creation
    ArticleModel.countDocuments = async () => 0;
    await assert.rejects(
      () => validateAndPreparePostSources([{ kind: PostSourceKind.UPWRITE_ARTICLE, articleId: privateOrDeletedId }]),
      /unavailable or unpublished/i
    );

    // 3. Successful validation strips/sanitizes fields and drops any spoofed internal title
    ArticleModel.countDocuments = async () => 1;
    const prepared = await validateAndPreparePostSources([
      { kind: PostSourceKind.UPWRITE_ARTICLE, articleId: publishedId },
      { kind: PostSourceKind.EXTERNAL_LINK, url: "developer.mozilla.org/en-US/docs?fbclid=z", title: "<b>MDN</b>" }
    ]);
    assert.equal(prepared?.length, 2);
    assert.equal(prepared?.[0].kind, PostSourceKind.UPWRITE_ARTICLE);
    assert.equal(prepared?.[0].title, undefined);
    assert.equal(prepared?.[1].url, "https://developer.mozilla.org/en-US/docs");
    assert.equal(prepared?.[1].title, "MDN");

    // 4. Batch enrichment: 1 query for multiple posts, hides deleted/unpublished title/author, preserves posts without sources
    let findCalls = 0;
    ArticleModel.find = (filter) => {
      findCalls += 1;
      const baseFilter = filter.$and?.[0] ?? filter;
      assert.equal(baseFilter.status, "published");
      assert.deepEqual(baseFilter.deletedAt, { $exists: false });
      assert.ok(Array.isArray(filter.$and) && filter.$and.length === 2);
      return {
        select: () => ({
          populate: () => ({
            lean: async () => [
              {
                _id: publishedId,
                title: "Verified Public Article",
                slug: "verified-public-article",
                readingTimeMinutes: 6,
                author: { _id: "cccccccccccccccccccccccc", name: "Ada", username: "ada" }
              }
            ]
          })
        })
      };
    };

    const enriched = await enrichPostsWithSources([
      { _id: "p1", body: "Old post without sources" },
      {
        _id: "p2",
        body: "Post with live article",
        sources: [{ sourceId: "s1", kind: PostSourceKind.UPWRITE_ARTICLE, article: publishedId }]
      },
      {
        _id: "p3",
        body: "Post with removed article",
        sources: [
          { sourceId: "s2", kind: PostSourceKind.UPWRITE_ARTICLE, article: privateOrDeletedId },
          {
            sourceId: "s3",
            kind: PostSourceKind.EXTERNAL_LINK,
            url: "https://react.dev",
            hostname: "react.dev",
            title: "React"
          }
        ]
      }
    ]);

    assert.equal(findCalls, 1);
    assert.equal(enriched[0].sources, undefined);
    assert.equal(enriched[1].sources?.[0].kind, PostSourceKind.UPWRITE_ARTICLE);
    assert.equal(enriched[1].sources?.[0].available, true);
    assert.equal(enriched[1].sources?.[0].title, "Verified Public Article");

    assert.equal(enriched[2].sources?.[0].available, false);
    assert.equal("title" in (enriched[2].sources?.[0] ?? {}), false);
    assert.equal("author" in (enriched[2].sources?.[0] ?? {}), false);
    assert.equal(enriched[2].sources?.[1].kind, PostSourceKind.EXTERNAL_LINK);
    assert.equal(enriched[2].sources?.[1].hostname, "react.dev");

    // 5. resolvePublicUpwriteArticle rejects arbitrary external URLs
    UserModel.findOne = () => ({ select: () => ({ lean: async () => null }) });
    ArticleModel.findOne = () => ({ select: () => ({ populate: () => ({ lean: async () => null }) }) });
    const rejectedExternal = await resolvePublicUpwriteArticle({ url: "https://notupwrite.com/articles/ada/test" });
    assert.equal(rejectedExternal, null);
  } finally {
    ArticleModel.countDocuments = originalCountDocuments;
    ArticleModel.find = originalArticleFind;
    ArticleModel.findOne = originalArticleFindOne;
    UserModel.findOne = originalUserFindOne;
  }
});
