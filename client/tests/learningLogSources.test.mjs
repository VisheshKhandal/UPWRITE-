import test from "node:test";
import assert from "node:assert/strict";

import {
  classifySourceInput,
  ClientSourceUrlError,
  extractSinglePastedUrl,
  isSafeExternalHref,
  matchUpwriteArticleUrl,
  normalizeExternalUrlInput
} from "../src/utils/sourceUrl.ts";

import {
  clearLearningLogDraft,
  clearRecoverablePreviousDraft,
  consumeGuestDraftTransferForUser,
  findDuplicateSource,
  getLearningLogDraftScope,
  isLearningLogDraftNonEmpty,
  loadLearningLogDraft,
  loadRecoverablePreviousDraft,
  markGuestDraftTransferForAuth,
  saveLearningLogDraft,
  saveRecoverablePreviousDraft
} from "../src/utils/learningLogDraft.ts";

function createMemoryStorage() {
  const map = new Map();
  return {
    getItem(key) {
      return map.has(key) ? map.get(key) : null;
    },
    setItem(key, value) {
      map.set(key, String(value));
    },
    removeItem(key) {
      map.delete(key);
    },
    keys() {
      return [...map.keys()];
    }
  };
}

test("classifySourceInput distinguishes configured Upwrite articles from arbitrary websites", () => {
  const allowed = ["https://upwrite.example.com", "http://localhost:5173"];

  const internal = classifySourceInput("https://upwrite.example.com/articles/Alice/Deep-Systems?utm_source=share", allowed);
  assert.equal(internal.kind, "upwrite_article_url");
  assert.equal(internal.username, "alice");
  assert.equal(internal.slug, "deep-systems");

  const relativeInternal = matchUpwriteArticleUrl("/articles/alice/deep-systems", allowed);
  assert.equal(relativeInternal?.kind, "upwrite_article_url");

  const externalSamePath = classifySourceInput("https://medium.com/articles/alice/deep-systems?utm_medium=web", allowed);
  assert.equal(externalSamePath.kind, "external_link");
  assert.equal(externalSamePath.hostname, "medium.com");
  assert.equal(externalSamePath.url, "https://medium.com/articles/alice/deep-systems");
});

test("normalizeExternalUrlInput adds https scheme, deduplicates tracking params, and rejects unsafe targets", () => {
  const a = normalizeExternalUrlInput("developer.mozilla.org/en-US/docs/Web/?utm_source=x&lang=en");
  const b = normalizeExternalUrlInput("https://developer.mozilla.org/en-US/docs/Web?lang=en&fbclid=123");
  assert.equal(a.url, "https://developer.mozilla.org/en-US/docs/Web/?lang=en");
  assert.equal(a.dedupeKey, b.dedupeKey);

  assert.throws(() => normalizeExternalUrlInput("http://example.com"), ClientSourceUrlError);
  assert.throws(() => normalizeExternalUrlInput("https://localhost:3000/secret"), ClientSourceUrlError);
  assert.throws(() => normalizeExternalUrlInput("https://169.254.169.254/latest"), ClientSourceUrlError);
  assert.throws(() => normalizeExternalUrlInput("https://[::1]/"), ClientSourceUrlError);
  assert.throws(() => normalizeExternalUrlInput("https://user:pass@example.com"), ClientSourceUrlError);

  assert.equal(isSafeExternalHref("https://react.dev/learn"), true);
  assert.equal(isSafeExternalHref("javascript:alert(1)"), false);
  assert.equal(isSafeExternalHref("http://react.dev"), false);
});

test("extractSinglePastedUrl detects single pasted links without matching prose", () => {
  const allowed = ["https://upwrite.app"];
  assert.equal(extractSinglePastedUrl("Check out https://react.dev for more", allowed), null);
  assert.equal(extractSinglePastedUrl("hello world", allowed), null);

  const ext = extractSinglePastedUrl("  https://react.dev/reference/react/useEffect?utm_source=copy  ", allowed);
  assert.equal(ext?.kind, "external_link");
  assert.equal(ext?.hostname, "react.dev");

  const upw = extractSinglePastedUrl("https://upwrite.app/articles/bob/state-machines", allowed);
  assert.equal(upw?.kind, "upwrite_article_url");
});

test("learningLogDraft storage isolates accounts, persists sources-only drafts, preserves recoverable backup, and transfers guest draft on login", () => {
  const local = createMemoryStorage();
  const session = createMemoryStorage();

  const guestScope = getLearningLogDraftScope(undefined);
  const userAScope = getLearningLogDraftScope("userA");
  const userBScope = getLearningLogDraftScope("userB");

  // 1. Sources-only draft is considered non-empty and persists across reloads
  const sourcesOnlyDraft = {
    title: "",
    body: "",
    type: "learning",
    tags: "",
    sources: [
      {
        sourceId: "src_1",
        kind: "upwrite_article",
        articleId: "art_123",
        title: "First article",
        resolutionStatus: "ready"
      }
    ]
  };
  assert.equal(isLearningLogDraftNonEmpty(sourcesOnlyDraft), true);
  saveLearningLogDraft(guestScope, sourcesOnlyDraft, local);
  const loadedGuest = loadLearningLogDraft(guestScope, local);
  assert.equal(loadedGuest.sources.length, 1);
  assert.equal(loadedGuest.sources[0].articleId, "art_123");

  // 2. Account B does NOT see Account A or guest drafts
  saveLearningLogDraft(
    userAScope,
    {
      title: "User A private draft",
      body: "Keep isolated",
      type: "insight",
      tags: "notes",
      sources: []
    },
    local
  );
  assert.equal(loadLearningLogDraft(userBScope, local).title, "");
  assert.equal(loadLearningLogDraft(userAScope, local).title, "User A private draft");

  // 3. Explicit guest->auth handoff moves guest draft into signed-in account and preserves existing account draft as recoverable backup
  const fullGuestDraft = {
    title: "Guest discovery",
    body: "Learned something great before logging in",
    type: "learning",
    tags: "react",
    sources: [
      ...sourcesOnlyDraft.sources,
      {
        sourceId: "src_2",
        kind: "external_link",
        url: "https://react.dev/learn",
        dedupeKey: "https://react.dev/learn",
        hostname: "react.dev",
        title: "react.dev",
        previewStatus: "loading"
      }
    ]
  };
  markGuestDraftTransferForAuth(fullGuestDraft, session);
  const transferred = consumeGuestDraftTransferForUser("userA", { local, session });
  assert.equal(transferred?.title, "Guest discovery");
  assert.equal(transferred?.sources.length, 2);
  // Pending external URL is preserved cleanly as unavailable fallback rather than dropped
  assert.equal(transferred?.sources[1].url, "https://react.dev/learn");

  // Guest draft was cleared after transfer, and Account A's prior draft was preserved recoverably
  assert.equal(isLearningLogDraftNonEmpty(loadLearningLogDraft(guestScope, local)), false);
  const backup = loadRecoverablePreviousDraft(userAScope, local);
  assert.equal(backup?.title, "User A private draft");

  // Consuming a second time returns null (idempotent)
  assert.equal(consumeGuestDraftTransferForUser("userA", { local, session }), null);

  clearRecoverablePreviousDraft(userAScope, local);
  clearLearningLogDraft(userAScope, local);
  assert.equal(loadRecoverablePreviousDraft(userAScope, local), null);
});

test("findDuplicateSource detects both duplicate internal articles and canonical external URLs", () => {
  const sources = [
    {
      sourceId: "s1",
      kind: "upwrite_article",
      articleId: "art_1",
      resolutionStatus: "ready"
    },
    {
      sourceId: "s2",
      kind: "external_link",
      url: "https://react.dev/learn?a=1",
      dedupeKey: "https://react.dev/learn?a=1",
      hostname: "react.dev",
      title: "Learn React",
      previewStatus: "ready"
    }
  ];

  assert.equal(findDuplicateSource(sources, { kind: "upwrite_article", articleId: "art_1" })?.sourceId, "s1");
  assert.equal(findDuplicateSource(sources, { kind: "upwrite_article", articleId: "art_2" }), undefined);
  assert.equal(
    findDuplicateSource(sources, { kind: "external_link", dedupeKey: "https://react.dev/learn?a=1" })?.sourceId,
    "s2"
  );

  // Confirm saveRecoverablePreviousDraft ignores empty drafts
  const local = createMemoryStorage();
  saveRecoverablePreviousDraft("guest", { title: "", body: "", type: "learning", tags: "", sources: [] }, local);
  assert.equal(loadRecoverablePreviousDraft("guest", local), null);
});
