export type ArticleNavigationMode = "open" | "continue";

export type NavigationClassification =
  | "initial"
  | "same-page-param"
  | "hash-change"
  | "article-open"
  | "continue-reading"
  | "pop"
  | "new-page";

export interface PendingArticleNavigation {
  instanceId: string;
  articleId?: string;
  slug: string;
  username?: string;
  mode: ArticleNavigationMode;
  hasThumbnail?: boolean;
  hasTitle?: boolean;
  usingViewTransition?: boolean;
  activatedAt: number;
  originPath: string;
  originScrollY: number;
}

export interface ArticleReturnContext {
  instanceId: string;
  articleId?: string;
  slug: string;
  username?: string;
  mode: ArticleNavigationMode;
  originPath: string;
  originScrollY: number;
  lastArticleHref?: string;
  updatedAt: number;
}

export interface ScrollEntry {
  scrollY: number;
  pathname: string;
  search: string;
  lastInstanceId?: string;
  lastArticleHref?: string;
  lastSlug?: string;
  updatedAt: number;
}

export interface PendingCloseRestore {
  instanceId?: string;
  slug?: string;
  originPath: string;
  originScrollY: number;
  useSharedElements: boolean;
}

const ARTICLE_TRANSITION_TTL_MS = 4000;
const MAX_SCROLL_ENTRIES = 60;
const RETURN_STORAGE_KEY = "upwrite.vt.return";
export const ARTICLE_RETURN_SETTLE_EVENT = "upwrite:article-return-settle";

let pendingArticleNav: PendingArticleNavigation | null = null;
let lastReturnContext: ArticleReturnContext | null = null;
let routeCommitResolver: (() => void) | null = null;
let routeCommitTimer = 0;
let routeDomCommitVersion = 0;
let pendingCloseRestore: PendingCloseRestore | null = null;
let activeReturnedHighlight: {
  instanceId?: string;
  slug?: string;
  expiresAt: number;
} | null = null;

const scrollByHistoryKey = new Map<string, ScrollEntry>();
const scrollByLocationPath = new Map<string, ScrollEntry>();

export function isModifiedNavigationEvent(event: {
  button?: number;
  metaKey?: boolean;
  ctrlKey?: boolean;
  shiftKey?: boolean;
  altKey?: boolean;
  defaultPrevented?: boolean;
}): boolean {
  return Boolean(
    event.defaultPrevented ||
      (typeof event.button === "number" && event.button !== 0) ||
      event.metaKey ||
      event.ctrlKey ||
      event.shiftKey ||
      event.altKey
  );
}

export function waitForRouteDomCommit(timeoutMs = 220): Promise<void> {
  return waitForRouteDomCommitAfter(routeDomCommitVersion, timeoutMs);
}

export function getRouteDomCommitVersion(): number {
  return routeDomCommitVersion;
}

export function waitForRouteDomCommitAfter(version: number, timeoutMs = 220): Promise<void> {
  if (typeof window === "undefined") return Promise.resolve();
  if (routeDomCommitVersion > version) return Promise.resolve();
  if (routeCommitResolver) {
    routeCommitResolver();
    routeCommitResolver = null;
  }
  if (routeCommitTimer) {
    window.clearTimeout(routeCommitTimer);
    routeCommitTimer = 0;
  }
  return new Promise<void>((resolve) => {
    let settled = false;
    const finish = () => {
      if (settled) return;
      settled = true;
      if (routeCommitTimer) {
        window.clearTimeout(routeCommitTimer);
        routeCommitTimer = 0;
      }
      routeCommitResolver = null;
      resolve();
    };
    routeCommitResolver = finish;
    routeCommitTimer = window.setTimeout(finish, timeoutMs);
  });
}

export function notifyRouteDomCommitted(): void {
  routeDomCommitVersion += 1;
  if (routeCommitResolver) {
    const fn = routeCommitResolver;
    routeCommitResolver = null;
    fn();
  }
}

export function setArticleReturnContext(ctx: ArticleReturnContext | null): void {
  lastReturnContext = ctx;
  if (typeof sessionStorage === "undefined") return;
  try {
    if (ctx) {
      sessionStorage.setItem(RETURN_STORAGE_KEY, JSON.stringify(ctx));
    } else {
      sessionStorage.removeItem(RETURN_STORAGE_KEY);
    }
  } catch {
    // Ignore storage restriction
  }
}

export function getArticleReturnContext(slug?: string): ArticleReturnContext | null {
  if (lastReturnContext && (!slug || lastReturnContext.slug === slug)) {
    return lastReturnContext;
  }
  if (typeof sessionStorage === "undefined") return null;
  try {
    const raw = sessionStorage.getItem(RETURN_STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as ArticleReturnContext;
    if (!parsed || (slug && parsed.slug !== slug)) return null;
    lastReturnContext = parsed;
    return parsed;
  } catch {
    return null;
  }
}

export function triggerReturningArticleSettle(input: {
  instanceId?: string;
  slug?: string;
}): void {
  if (!input.instanceId && !input.slug) return;
  activeReturnedHighlight = {
    instanceId: input.instanceId,
    slug: input.slug,
    expiresAt: Date.now() + 1400
  };
  if (typeof window !== "undefined") {
    window.dispatchEvent(
      new CustomEvent(ARTICLE_RETURN_SETTLE_EVENT, { detail: activeReturnedHighlight })
    );
  }
}

export function isArticleReturningHighlightActive(instanceId?: string, slug?: string): boolean {
  if (!activeReturnedHighlight) return false;
  if (Date.now() > activeReturnedHighlight.expiresAt) {
    activeReturnedHighlight = null;
    return false;
  }
  if (instanceId && activeReturnedHighlight.instanceId) {
    return activeReturnedHighlight.instanceId === instanceId;
  }
  if (slug && activeReturnedHighlight.slug) {
    return activeReturnedHighlight.slug === slug;
  }
  return false;
}

export function setPendingCloseRestore(next: PendingCloseRestore | null): void {
  pendingCloseRestore = next;
}

export function consumePendingCloseRestore(): PendingCloseRestore | null {
  const current = pendingCloseRestore;
  pendingCloseRestore = null;
  return current;
}

export function setPendingArticleNavigation(next: PendingArticleNavigation | null): void {
  pendingArticleNav = next;
}

export function peekPendingArticleNavigation(slug?: string): PendingArticleNavigation | null {
  if (!pendingArticleNav) return null;
  if (Date.now() - pendingArticleNav.activatedAt > ARTICLE_TRANSITION_TTL_MS) {
    pendingArticleNav = null;
    return null;
  }
  if (slug && pendingArticleNav.slug !== slug) {
    return null;
  }
  return pendingArticleNav;
}

export function consumePendingArticleNavigation(slug: string): PendingArticleNavigation | null {
  const match = peekPendingArticleNavigation(slug);
  if (match) {
    pendingArticleNav = null;
  }
  return match;
}

export function rememberScrollPosition(input: {
  locationKey: string;
  pathname: string;
  search: string;
  scrollY: number;
  lastInstanceId?: string;
  lastArticleHref?: string;
  lastSlug?: string;
}): void {
  const pathKey = `${input.pathname}${input.search}`;
  const existing = scrollByHistoryKey.get(input.locationKey) ?? scrollByLocationPath.get(pathKey);
  const entry: ScrollEntry = {
    scrollY: input.scrollY,
    pathname: input.pathname,
    search: input.search,
    lastInstanceId: input.lastInstanceId ?? existing?.lastInstanceId,
    lastArticleHref: input.lastArticleHref ?? existing?.lastArticleHref,
    lastSlug: input.lastSlug ?? existing?.lastSlug,
    updatedAt: Date.now()
  };

  scrollByHistoryKey.set(input.locationKey, entry);
  scrollByLocationPath.set(pathKey, entry);

  if (scrollByHistoryKey.size > MAX_SCROLL_ENTRIES) {
    const oldestKey = scrollByHistoryKey.keys().next().value;
    if (oldestKey) scrollByHistoryKey.delete(oldestKey);
  }
  if (scrollByLocationPath.size > MAX_SCROLL_ENTRIES) {
    const oldestPath = scrollByLocationPath.keys().next().value;
    if (oldestPath) scrollByLocationPath.delete(oldestPath);
  }
}

export function getRememberedScrollEntry(
  locationKey: string,
  pathname: string,
  search: string
): ScrollEntry | null {
  return (
    scrollByHistoryKey.get(locationKey) ??
    scrollByLocationPath.get(`${pathname}${search}`) ??
    null
  );
}

export function isArticleDetailPath(pathname: string): boolean {
  return /^\/articles\/[^/]+\/[^/]+\/?$/.test(pathname);
}

export function classifyNavigation(input: {
  prevPathname: string | null;
  prevSearch: string | null;
  prevHash: string | null;
  nextPathname: string;
  nextSearch: string;
  nextHash: string;
  navigationType: "POP" | "PUSH" | "REPLACE";
  locationState?: unknown;
}): NavigationClassification {
  if (input.prevPathname === null) {
    return "initial";
  }

  const normalizeRoute = (p: string) => (p === "/today" ? "/" : p);
  const sameNormalizedPath =
    normalizeRoute(input.prevPathname) === normalizeRoute(input.nextPathname);

  if (sameNormalizedPath) {
    if (input.prevSearch !== input.nextSearch) {
      return "same-page-param";
    }
    if (input.prevHash !== input.nextHash) {
      return "hash-change";
    }
    return "same-page-param";
  }

  if (input.navigationType === "POP") {
    return "pop";
  }

  if (isArticleDetailPath(input.nextPathname)) {
    const slug = input.nextPathname.split("/").filter(Boolean)[2] ?? "";
    const pending = peekPendingArticleNavigation(slug);
    const stateMode = (input.locationState as { articleNavMode?: ArticleNavigationMode } | null)
      ?.articleNavMode;
    const mode = pending?.mode ?? stateMode ?? "open";
    return mode === "continue" ? "continue-reading" : "article-open";
  }

  return "new-page";
}
