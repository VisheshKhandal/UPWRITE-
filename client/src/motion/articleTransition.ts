import { getEffectiveReducedMotion } from "./system";
import {
  ARTICLE_RETURN_SETTLE_EVENT,
  classifyNavigation,
  consumePendingArticleNavigation,
  consumePendingCloseRestore,
  getArticleReturnContext,
  getRememberedScrollEntry,
  getRouteDomCommitVersion,
  isArticleDetailPath,
  isArticleReturningHighlightActive,
  isModifiedNavigationEvent,
  notifyRouteDomCommitted,
  peekPendingArticleNavigation,
  rememberScrollPosition as rememberScrollPositionState,
  setArticleReturnContext,
  setPendingArticleNavigation,
  setPendingCloseRestore,
  triggerReturningArticleSettle,
  waitForRouteDomCommit,
  waitForRouteDomCommitAfter,
  type ArticleNavigationMode,
  type ArticleReturnContext,
  type NavigationClassification,
  type PendingArticleNavigation,
  type PendingCloseRestore,
  type ScrollEntry
} from "./articleTransitionState";

export {
  ARTICLE_RETURN_SETTLE_EVENT,
  classifyNavigation,
  consumePendingArticleNavigation,
  consumePendingCloseRestore,
  getArticleReturnContext,
  getRememberedScrollEntry,
  getRouteDomCommitVersion,
  isArticleDetailPath,
  isArticleReturningHighlightActive,
  isModifiedNavigationEvent,
  notifyRouteDomCommitted,
  peekPendingArticleNavigation,
  setArticleReturnContext,
  triggerReturningArticleSettle,
  waitForRouteDomCommit,
  waitForRouteDomCommitAfter,
  type ArticleNavigationMode,
  type ArticleReturnContext,
  type NavigationClassification,
  type PendingArticleNavigation,
  type PendingCloseRestore,
  type ScrollEntry
};

interface ViewTransitionLike {
  finished: Promise<void>;
  ready: Promise<void>;
  updateCallbackDone: Promise<void>;
  skipTransition: () => void;
}

type DocumentWithVT = Document & {
  startViewTransition?: (callback: () => void | Promise<void>) => ViewTransitionLike;
};

let activeTransitionCleanupTimer = 0;

export function getPrimaryScrollContainer(): HTMLElement | null {
  if (typeof document === "undefined" || typeof window === "undefined") return null;
  const container = document.querySelector<HTMLElement>('[data-primary-scroll-container="true"]');
  if (!container) return null;
  const style = window.getComputedStyle(container);
  if (style.overflowY === "auto" || style.overflowY === "scroll") {
    return container;
  }
  return null;
}

export function getActiveScrollPosition(): number {
  if (typeof window === "undefined") return 0;
  const container = getPrimaryScrollContainer();
  if (container) return container.scrollTop;
  return window.scrollY;
}

export function setActiveScrollPosition(
  y: number,
  behavior: ScrollBehavior = "auto"
): void {
  if (typeof window === "undefined") return;
  const targetY = Math.max(0, y);
  const container = getPrimaryScrollContainer();
  if (container) {
    container.scrollTo({ top: targetY, left: 0, behavior });
    return;
  }
  window.scrollTo({ top: targetY, left: 0, behavior });
}

export function isElementVisibleInViewport(
  element: HTMLElement | null | undefined,
  container?: HTMLElement | null
): boolean {
  if (!element || typeof window === "undefined") return false;
  const rect = element.getBoundingClientRect();
  if (rect.width <= 0 || rect.height <= 0) return false;
  if (container) {
    const cRect = container.getBoundingClientRect();
    return rect.bottom > cRect.top + 8 && rect.top < cRect.bottom - 8;
  }
  return rect.bottom > 56 && rect.top < window.innerHeight - 16;
}

export function clearActiveViewTransitionNames(): void {
  if (activeTransitionCleanupTimer && typeof window !== "undefined") {
    window.clearTimeout(activeTransitionCleanupTimer);
    activeTransitionCleanupTimer = 0;
  }
  if (typeof document !== "undefined") {
    delete document.documentElement.dataset.vtDirection;
    document.querySelectorAll<HTMLElement>("[data-vt-thumb]").forEach((node) => {
      delete node.dataset.vtThumb;
    });
    document.querySelectorAll<HTMLElement>("[data-vt-title]").forEach((node) => {
      delete node.dataset.vtTitle;
    });
    document.querySelectorAll<HTMLElement>("[data-vt-card]").forEach((node) => {
      delete node.dataset.vtCard;
    });
  }
}

export function applyViewTransitionPair(options: {
  titleElement?: HTMLElement | null;
  thumbnailElement?: HTMLElement | null;
  cardElement?: HTMLElement | null;
  direction?: "article-open" | "article-close";
}): boolean {
  clearActiveViewTransitionNames();
  if (typeof document === "undefined" || getEffectiveReducedMotion()) {
    return false;
  }
  let applied = false;
  if (options.titleElement) {
    options.titleElement.dataset.vtTitle = "active";
    applied = true;
  }
  if (options.thumbnailElement) {
    options.thumbnailElement.dataset.vtThumb = "active";
    applied = true;
  }
  if (options.cardElement) {
    options.cardElement.dataset.vtCard = "active";
    applied = true;
  }
  if (options.direction) {
    document.documentElement.dataset.vtDirection = options.direction;
  }
  if (typeof window !== "undefined" && (applied || options.direction)) {
    activeTransitionCleanupTimer = window.setTimeout(clearActiveViewTransitionNames, 1200);
  }
  return applied;
}

export function rememberScrollPosition(input: {
  locationKey: string;
  pathname: string;
  search: string;
  scrollY?: number;
  lastInstanceId?: string;
  lastArticleHref?: string;
  lastSlug?: string;
}): void {
  if (typeof window === "undefined" && typeof input.scrollY !== "number") return;
  rememberScrollPositionState({
    ...input,
    scrollY: typeof input.scrollY === "number" ? input.scrollY : getActiveScrollPosition()
  });
}

/**
 * Records user activation of an article link immediately before navigation.
 * Tracks the exact clicked instanceId so duplicate occurrences of the same
 * article on the page (e.g., Today feed + Continue reading rail) never collide.
 */
export function recordArticleActivation(input: {
  instanceId?: string;
  articleId?: string;
  slug: string;
  username?: string;
  mode?: ArticleNavigationMode;
  hasThumbnail?: boolean;
  hasTitle?: boolean;
  usingViewTransition?: boolean;
  thumbnailElement?: HTMLElement | null;
  titleElement?: HTMLElement | null;
  locationKey?: string;
  sourcePath?: string;
  sourceScrollY?: number;
}): PendingArticleNavigation {
  clearActiveViewTransitionNames();

  const resolvedInstanceId = input.instanceId ?? `article:${input.slug}`;
  const originPath =
    input.sourcePath ??
    (typeof window !== "undefined" ? `${window.location.pathname}${window.location.search}` : "/");
  const originScrollY =
    typeof input.sourceScrollY === "number" ? input.sourceScrollY : getActiveScrollPosition();

  const cleanUsername = input.username?.replace(/^@/, "");
  const href =
    cleanUsername && input.slug ? `/articles/${cleanUsername}/${input.slug}` : undefined;

  if (typeof window !== "undefined") {
    rememberScrollPosition({
      locationKey: input.locationKey ?? "default",
      pathname: window.location.pathname,
      search: window.location.search,
      scrollY: originScrollY,
      lastInstanceId: resolvedInstanceId,
      lastArticleHref: href,
      lastSlug: input.slug
    });
  }

  const mode = input.mode ?? "open";
  const canAnimateShared = mode === "open" && !getEffectiveReducedMotion();
  if (canAnimateShared && (input.titleElement || input.thumbnailElement)) {
    const cardElement =
      input.titleElement?.closest<HTMLElement>("[data-article-card-instance]") ??
      input.thumbnailElement?.closest<HTMLElement>("[data-article-card-instance]");
    applyViewTransitionPair({
      titleElement: input.titleElement,
      thumbnailElement: input.hasThumbnail ? input.thumbnailElement : null,
      cardElement,
      direction: "article-open"
    });
  }

  setArticleReturnContext({
    instanceId: resolvedInstanceId,
    articleId: input.articleId,
    slug: input.slug,
    username: cleanUsername,
    mode,
    originPath,
    originScrollY,
    lastArticleHref: href,
    updatedAt: Date.now()
  });

  const next: PendingArticleNavigation = {
    instanceId: resolvedInstanceId,
    articleId: input.articleId,
    slug: input.slug,
    username: cleanUsername,
    mode,
    hasThumbnail: Boolean(input.hasThumbnail),
    hasTitle: Boolean(input.hasTitle || input.titleElement),
    usingViewTransition: Boolean(input.usingViewTransition),
    activatedAt: Date.now(),
    originPath,
    originScrollY
  };
  setPendingArticleNavigation(next);
  return next;
}

export function clearPendingArticleNavigation(): void {
  setPendingArticleNavigation(null);
  clearActiveViewTransitionNames();
}

export function supportsViewTransitions(): boolean {
  if (typeof document === "undefined") return false;
  const doc = document as DocumentWithVT;
  return typeof doc.startViewTransition === "function";
}

let articleViewTransitionRunning = false;

/** Starts the reverse shared transition for browser/keyboard history navigation. */
export function beginArticlePopViewTransition(slug?: string): boolean {
  const doc = typeof document !== "undefined" ? (document as DocumentWithVT) : null;
  if (!doc || !doc.startViewTransition || getEffectiveReducedMotion() || articleViewTransitionRunning) {
    return false;
  }
  const reader = document.querySelector<HTMLElement>(".reader-route");
  if (!reader) return false;
  const titleElement = reader.querySelector<HTMLElement>("[data-vt-target='title']");
  const thumbnailElement = reader.querySelector<HTMLElement>("[data-vt-target='thumb']");
  applyViewTransitionPair({
    cardElement: reader,
    titleElement,
    thumbnailElement,
    direction: "article-close"
  });
  const routeVersion = getRouteDomCommitVersion();
  articleViewTransitionRunning = true;
  try {
    const transition = doc.startViewTransition(async () => {
      await waitForRouteDomCommitAfter(routeVersion, 180);
    });
    transition.finished.catch(() => undefined).finally(() => {
      articleViewTransitionRunning = false;
      clearActiveViewTransitionNames();
    });
    return true;
  } catch {
    articleViewTransitionRunning = false;
    clearActiveViewTransitionNames();
    return false;
  }
}

/**
 * Orchestrates smooth View Transition when opening an article from a feed/rail item.
 */
export async function runArticleOpenViewTransition(
  performNavigation: () => void,
  options?: {
    enabled?: boolean;
    preloadRoute?: () => Promise<unknown>;
    onFinish?: () => void;
  }
): Promise<void> {
  const doc = typeof document !== "undefined" ? (document as DocumentWithVT) : null;

  if (
    options?.enabled === false ||
    !doc ||
    typeof doc.startViewTransition !== "function" ||
    getEffectiveReducedMotion()
  ) {
    clearActiveViewTransitionNames();
    performNavigation();
    options?.onFinish?.();
    return;
  }

  if (options?.preloadRoute) {
    // Keep the source card mounted until the destination route module is ready.
    // Racing this against a short timer lets first-visit navigation capture the
    // Suspense fallback instead of the reader, which breaks the shared element.
    await options.preloadRoute().catch(() => undefined);
  }

  let didNavigate = false;
  const routeVersion = getRouteDomCommitVersion();
  const safeNavigate = () => {
    if (didNavigate) return;
    didNavigate = true;
    performNavigation();
  };

  try {
    articleViewTransitionRunning = true;
    const active = peekPendingArticleNavigation();
    if (active) {
      active.usingViewTransition = true;
    }
    const transition = doc.startViewTransition(async () => {
      safeNavigate();
      await waitForRouteDomCommitAfter(routeVersion, 180);
    });
    transition.finished
      .catch(() => undefined)
      .finally(() => {
        articleViewTransitionRunning = false;
        clearActiveViewTransitionNames();
        options?.onFinish?.();
      });
  } catch {
    articleViewTransitionRunning = false;
    clearActiveViewTransitionNames();
    safeNavigate();
    options?.onFinish?.();
  }
}

/**
 * Orchestrates smooth View Transition when closing an article back to its originating list.
 * Restores the exact scroll position synchronously inside the transition update so the
 * returning article glides right back into its original slot.
 */
export async function runArticleCloseViewTransition(
  performNavigation: () => void,
  options: {
    originPath: string;
    originScrollY: number;
    instanceId?: string;
    slug?: string;
    titleElement?: HTMLElement | null;
    thumbnailElement?: HTMLElement | null;
    onFinish?: () => void;
  }
): Promise<void> {
  const doc = typeof document !== "undefined" ? (document as DocumentWithVT) : null;

  if (
    !doc ||
    typeof doc.startViewTransition !== "function" ||
    getEffectiveReducedMotion()
  ) {
    clearActiveViewTransitionNames();
    setPendingCloseRestore({
      instanceId: options.instanceId,
      slug: options.slug,
      originPath: options.originPath,
      originScrollY: options.originScrollY,
      useSharedElements: false
    });
    performNavigation();
    triggerReturningArticleSettle({
      instanceId: options.instanceId,
      slug: options.slug
    });
    options.onFinish?.();
    return;
  }

  const titleVisible = isElementVisibleInViewport(options.titleElement);
  const thumbVisible = isElementVisibleInViewport(options.thumbnailElement);
  const useSharedElements = true;

  applyViewTransitionPair({
    titleElement: titleVisible ? options.titleElement : null,
    thumbnailElement: thumbVisible ? options.thumbnailElement : null,
    cardElement: document.querySelector<HTMLElement>(".reader-route"),
    direction: "article-close"
  });

  setPendingCloseRestore({
    instanceId: options.instanceId,
    slug: options.slug,
    originPath: options.originPath,
    originScrollY: options.originScrollY,
    useSharedElements
  });

  let didNavigate = false;
  const routeVersion = getRouteDomCommitVersion();
  const safeNavigate = () => {
    if (didNavigate) return;
    didNavigate = true;
    performNavigation();
  };

  try {
    articleViewTransitionRunning = true;
    const transition = doc.startViewTransition(async () => {
      safeNavigate();
      await waitForRouteDomCommitAfter(routeVersion, 180);
    });
    transition.finished
      .catch(() => undefined)
      .finally(() => {
        articleViewTransitionRunning = false;
        clearActiveViewTransitionNames();
        triggerReturningArticleSettle({
          instanceId: options.instanceId,
          slug: options.slug
        });
        options.onFinish?.();
      });
  } catch {
    articleViewTransitionRunning = false;
    clearActiveViewTransitionNames();
    setPendingCloseRestore(null);
    safeNavigate();
    options.onFinish?.();
  }
}

export function attachReturnViewTransitionTargets(input: {
  instanceId?: string;
  slug?: string;
}): void {
  if (typeof document === "undefined" || getEffectiveReducedMotion()) return;
  const container = getPrimaryScrollContainer();
  let card: HTMLElement | null = null;
  if (input.instanceId) {
    const escaped =
      typeof CSS !== "undefined" && CSS.escape ? CSS.escape(input.instanceId) : input.instanceId;
    card = document.querySelector<HTMLElement>(`[data-article-card-instance="${escaped}"]`);
  }
  if (!card && !input.instanceId && input.slug) {
    const escapedSlug =
      typeof CSS !== "undefined" && CSS.escape ? CSS.escape(input.slug) : input.slug;
    card = document.querySelector<HTMLElement>(`[data-vt-article-slug="${escapedSlug}"]`);
  }
  if (!card) return;

  const titleEl = card.querySelector<HTMLElement>('[data-vt-target="title"]');
  const thumbEl = card.querySelector<HTMLElement>('[data-vt-target="thumb"]');
  const titleVisible = isElementVisibleInViewport(titleEl, container);
  const thumbVisible = isElementVisibleInViewport(thumbEl, container);

  applyViewTransitionPair({
    titleElement: titleVisible ? titleEl : null,
    thumbnailElement: thumbVisible ? thumbEl : null,
    cardElement: card,
    direction: "article-close"
  });
}

/**
 * Legacy helper alias retained for compatibility.
 */
export function runOptionalThumbnailViewTransition(
  performNavigation: () => void,
  options?: { enabled?: boolean }
): void {
  void runArticleOpenViewTransition(performNavigation, options);
}

/**
 * Restores focus to the originating article link after Browser Back when
 * available, without scrolling the page or stealing focus if the user has
 * already moved focus to an interactive control.
 */
export function restoreOriginatingArticleFocus(entry: ScrollEntry | null): boolean {
  if (typeof document === "undefined" || !entry) return false;
  const active = document.activeElement;
  if (
    active &&
    active !== document.body &&
    active !== document.documentElement &&
    (active.tagName === "INPUT" || active.tagName === "TEXTAREA" || active.tagName === "SELECT")
  ) {
    return false;
  }

  let target: HTMLElement | null = null;
  if (entry.lastInstanceId) {
    const escaped =
      typeof CSS !== "undefined" && CSS.escape ? CSS.escape(entry.lastInstanceId) : entry.lastInstanceId;
    target = document.querySelector<HTMLElement>(`[data-article-instance="${escaped}"]`);
  }
  if (!target && entry.lastArticleHref) {
    const escapedHref =
      typeof CSS !== "undefined" && CSS.escape ? CSS.escape(entry.lastArticleHref) : entry.lastArticleHref;
    target = document.querySelector<HTMLElement>(`a[href="${escapedHref}"]`);
  }

  if (target && typeof target.focus === "function") {
    try {
      target.focus({ preventScroll: true });
      return true;
    } catch {
      return false;
    }
  }
  return false;
}
