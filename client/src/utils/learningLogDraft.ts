import type { ContentVisibility, ImageAsset, PostType } from "../types/models";

const MAX_SOURCES_LIMIT = 5;

export type LearningLogDraftScope = "guest" | `user:${string}`;

export interface LearningLogDraftUpwriteSource {
  sourceId: string;
  kind: "upwrite_article";
  articleId: string;
  title?: string;
  slug?: string;
  readingTimeMinutes?: number;
  author?: {
    _id: string;
    name: string;
    username: string;
    avatar?: ImageAsset;
  };
  resolutionStatus: "loading" | "ready" | "unavailable";
}

export interface LearningLogDraftExternalSource {
  sourceId: string;
  kind: "external_link";
  url: string;
  dedupeKey: string;
  hostname: string;
  title: string;
  customTitle?: boolean;
  siteName?: string;
  authorName?: string;
  excerpt?: string;
  previewStatus: "loading" | "ready" | "unavailable";
  previewMessage?: string;
}

export type LearningLogDraftSource =
  | LearningLogDraftUpwriteSource
  | LearningLogDraftExternalSource;

export interface LearningLogDraft {
  title: string;
  body: string;
  type: PostType;
  visibility: ContentVisibility;
  tags: string;
  sources: LearningLogDraftSource[];
  updatedAt?: string;
}

const DRAFT_PREFIX = "upwrite.learningLog.draft.v2:";
const PREVIOUS_DRAFT_PREFIX = "upwrite.learningLog.previousDraft.v2:";
const LEGACY_DRAFT_KEY = "upwrite-learning-log-draft-v1";
const GUEST_TRANSFER_SESSION_KEY = "upwrite.learningLog.guestTransfer.v1";

export const createEmptyLearningLogDraft = (): LearningLogDraft => ({
  title: "",
  body: "",
  type: "learning",
  visibility: "public",
  tags: "",
  sources: []
});

export const getLearningLogDraftScope = (userId?: string | null): LearningLogDraftScope =>
  userId ? `user:${String(userId)}` : "guest";

export const isLearningLogDraftNonEmpty = (
  draft: Partial<LearningLogDraft> | null | undefined,
  hasCover = false
): boolean => {
  if (!draft) return hasCover;
  return Boolean(
    draft.title?.trim() ||
      draft.body?.trim() ||
      draft.tags?.trim() ||
      (draft.sources && draft.sources.length > 0) ||
      hasCover
  );
};

export const createDraftSourceId = (): string => {
  if (typeof crypto !== "undefined" && typeof crypto.randomUUID === "function") {
    return `src_${crypto.randomUUID().replace(/-/g, "").slice(0, 16)}`;
  }
  return `src_${Math.random().toString(36).slice(2, 12)}${Date.now().toString(36)}`;
};

const sanitizeLoadedSources = (raw: unknown): LearningLogDraftSource[] => {
  if (!Array.isArray(raw)) return [];
  const valid: LearningLogDraftSource[] = [];
  for (const item of raw.slice(0, MAX_SOURCES_LIMIT)) {
    if (!item || typeof item !== "object") continue;
    const candidate = item as Record<string, unknown>;
    const sourceId = typeof candidate.sourceId === "string" && candidate.sourceId.trim()
      ? candidate.sourceId.trim()
      : createDraftSourceId();
    if (candidate.kind === "upwrite_article" && typeof candidate.articleId === "string" && candidate.articleId.trim()) {
      valid.push({
        sourceId,
        kind: "upwrite_article",
        articleId: candidate.articleId.trim(),
        title: typeof candidate.title === "string" ? candidate.title : undefined,
        slug: typeof candidate.slug === "string" ? candidate.slug : undefined,
        readingTimeMinutes: typeof candidate.readingTimeMinutes === "number" ? candidate.readingTimeMinutes : undefined,
        author:
          candidate.author && typeof candidate.author === "object"
            ? (candidate.author as LearningLogDraftUpwriteSource["author"])
            : undefined,
        resolutionStatus:
          candidate.resolutionStatus === "ready" || candidate.resolutionStatus === "unavailable"
            ? candidate.resolutionStatus
            : "loading"
      });
    } else if (
      candidate.kind === "external_link" &&
      typeof candidate.url === "string" &&
      candidate.url.startsWith("https://")
    ) {
      const hostname =
        typeof candidate.hostname === "string" && candidate.hostname.trim()
          ? candidate.hostname.trim()
          : (() => {
              try {
                return new URL(candidate.url).hostname;
              } catch {
                return "link";
              }
            })();
      valid.push({
        sourceId,
        kind: "external_link",
        url: candidate.url,
        dedupeKey: typeof candidate.dedupeKey === "string" && candidate.dedupeKey ? candidate.dedupeKey : candidate.url,
        hostname,
        title: typeof candidate.title === "string" && candidate.title.trim() ? candidate.title : hostname,
        customTitle: Boolean(candidate.customTitle),
        siteName: typeof candidate.siteName === "string" ? candidate.siteName : undefined,
        authorName: typeof candidate.authorName === "string" ? candidate.authorName : undefined,
        excerpt: typeof candidate.excerpt === "string" ? candidate.excerpt : undefined,
        previewStatus:
          candidate.previewStatus === "ready" || candidate.previewStatus === "unavailable"
            ? candidate.previewStatus
            : "unavailable",
        previewMessage: typeof candidate.previewMessage === "string" ? candidate.previewMessage : undefined
      });
    }
  }
  return valid;
};

const parseDraftJson = (raw: string | null): LearningLogDraft | null => {
  if (!raw) return null;
  try {
    const parsed = JSON.parse(raw) as Record<string, unknown>;
    if (!parsed || typeof parsed !== "object") return null;
    const rawType = parsed.type;
    const type: PostType =
      rawType === "achievement" || rawType === "insight" || rawType === "update" || rawType === "learning"
        ? rawType
        : "learning";
    const visibility: ContentVisibility = parsed.visibility === "followers" ? "followers" : "public";
    return {
      title: typeof parsed.title === "string" ? parsed.title : "",
      body: typeof parsed.body === "string" ? parsed.body : "",
      type,
      visibility,
      tags: typeof parsed.tags === "string" ? parsed.tags : "",
      sources: sanitizeLoadedSources(parsed.sources),
      updatedAt: typeof parsed.updatedAt === "string" ? parsed.updatedAt : undefined
    };
  } catch {
    return null;
  }
};

export const loadLearningLogDraft = (
  scope: LearningLogDraftScope,
  storage: Pick<Storage, "getItem" | "removeItem"> = localStorage
): LearningLogDraft => {
  try {
    const scoped = parseDraftJson(storage.getItem(`${DRAFT_PREFIX}${scope}`));
    if (scoped) return scoped;
    if (scope === "guest") {
      const legacy = parseDraftJson(storage.getItem(LEGACY_DRAFT_KEY));
      if (legacy) return legacy;
    }
  } catch {
    // Ignore storage read errors
  }
  return createEmptyLearningLogDraft();
};

export const saveLearningLogDraft = (
  scope: LearningLogDraftScope,
  draft: LearningLogDraft,
  storage: Pick<Storage, "setItem" | "removeItem"> = localStorage
): void => {
  try {
    if (!isLearningLogDraftNonEmpty(draft)) {
      storage.removeItem(`${DRAFT_PREFIX}${scope}`);
      if (scope === "guest") storage.removeItem(LEGACY_DRAFT_KEY);
      return;
    }
    storage.setItem(
      `${DRAFT_PREFIX}${scope}`,
      JSON.stringify({
        ...draft,
        updatedAt: new Date().toISOString()
      })
    );
    if (scope === "guest") {
      storage.removeItem(LEGACY_DRAFT_KEY);
    }
  } catch {
    // Ignore storage quota errors
  }
};

export const clearLearningLogDraft = (
  scope: LearningLogDraftScope,
  storage: Pick<Storage, "removeItem"> = localStorage
): void => {
  try {
    storage.removeItem(`${DRAFT_PREFIX}${scope}`);
    if (scope === "guest") {
      storage.removeItem(LEGACY_DRAFT_KEY);
    }
  } catch {
    // Ignore storage errors
  }
};

export const saveRecoverablePreviousDraft = (
  scope: LearningLogDraftScope,
  draft: LearningLogDraft,
  storage: Pick<Storage, "setItem"> = localStorage
): void => {
  if (!isLearningLogDraftNonEmpty(draft)) return;
  try {
    storage.setItem(
      `${PREVIOUS_DRAFT_PREFIX}${scope}`,
      JSON.stringify({ ...draft, updatedAt: new Date().toISOString() })
    );
  } catch {
    // Ignore storage errors
  }
};

export const loadRecoverablePreviousDraft = (
  scope: LearningLogDraftScope,
  storage: Pick<Storage, "getItem"> = localStorage
): LearningLogDraft | null => {
  try {
    const parsed = parseDraftJson(storage.getItem(`${PREVIOUS_DRAFT_PREFIX}${scope}`));
    return parsed && isLearningLogDraftNonEmpty(parsed) ? parsed : null;
  } catch {
    return null;
  }
};

export const clearRecoverablePreviousDraft = (
  scope: LearningLogDraftScope,
  storage: Pick<Storage, "removeItem"> = localStorage
): void => {
  try {
    storage.removeItem(`${PREVIOUS_DRAFT_PREFIX}${scope}`);
  } catch {
    // Ignore storage errors
  }
};

export const markGuestDraftTransferForAuth = (
  draft: LearningLogDraft,
  session: Pick<Storage, "setItem" | "removeItem"> = sessionStorage
): void => {
  try {
    if (!isLearningLogDraftNonEmpty(draft)) {
      session.removeItem(GUEST_TRANSFER_SESSION_KEY);
      return;
    }
    session.setItem(
      GUEST_TRANSFER_SESSION_KEY,
      JSON.stringify({
        draft,
        createdAt: Date.now()
      })
    );
  } catch {
    // Ignore storage failures
  }
};

export const consumeGuestDraftTransferForUser = (
  userId: string,
  options?: {
    local?: Pick<Storage, "getItem" | "setItem" | "removeItem">;
    session?: Pick<Storage, "getItem" | "removeItem">;
  }
): LearningLogDraft | null => {
  const local = options?.local ?? localStorage;
  const session = options?.session ?? sessionStorage;
  try {
    const raw = session.getItem(GUEST_TRANSFER_SESSION_KEY);
    if (!raw) return null;
    session.removeItem(GUEST_TRANSFER_SESSION_KEY);
    const parsed = JSON.parse(raw) as { draft?: unknown };
    const guestDraft = parsed?.draft ? parseDraftJson(JSON.stringify(parsed.draft)) : null;
    if (!guestDraft || !isLearningLogDraftNonEmpty(guestDraft)) {
      return null;
    }

    const userScope = getLearningLogDraftScope(userId);
    const existingAccountDraft = loadLearningLogDraft(userScope, local);
    if (isLearningLogDraftNonEmpty(existingAccountDraft)) {
      saveRecoverablePreviousDraft(userScope, existingAccountDraft, local);
    }

    saveLearningLogDraft(userScope, guestDraft, local);
    clearLearningLogDraft("guest", local);
    return guestDraft;
  } catch {
    return null;
  }
};

export const findDuplicateSource = (
  sources: ReadonlyArray<LearningLogDraftSource>,
  candidate:
    | { kind: "upwrite_article"; articleId: string }
    | { kind: "external_link"; dedupeKey: string }
): LearningLogDraftSource | undefined => {
  if (candidate.kind === "upwrite_article") {
    return sources.find(
      (item) => item.kind === "upwrite_article" && item.articleId === candidate.articleId
    );
  }
  return sources.find(
    (item) => item.kind === "external_link" && item.dedupeKey === candidate.dedupeKey
  );
};
