import { createContext, useContext, useEffect, useLayoutEffect, useRef, useState, type ReactNode } from "react";
import { MotionConfig, motion } from "framer-motion";
import { useLocation, useNavigationType } from "react-router-dom";
import { resetDockScroll } from "./scrollAwareDock";
import {
  MOTION_DURATION,
  MOTION_EASE,
  scrollElementIntoViewWithMotionPreference,
  useReducedMotionPreference
} from "./system";
import {
  attachReturnViewTransitionTargets,
  beginArticlePopViewTransition,
  classifyNavigation,
  consumePendingCloseRestore,
  getActiveScrollPosition,
  getPrimaryScrollContainer,
  getRememberedScrollEntry,
  isArticleDetailPath,
  notifyRouteDomCommitted,
  rememberScrollPosition,
  restoreOriginatingArticleFocus,
  setActiveScrollPosition,
  triggerReturningArticleSettle,
  type NavigationClassification
} from "./articleTransition";

const RouteNavContext = createContext<{
  routeKey: string;
  shouldAnimate: boolean;
  direction: 1 | -1 | 0;
}>({
  routeKey: "/",
  shouldAnimate: false,
  direction: 0
});

export const MotionProvider = ({ children }: { children: ReactNode }) => {
  const reducedMotion = useReducedMotionPreference();

  useLayoutEffect(() => {
    if (typeof document === "undefined") return;
    document.documentElement.dataset.motion = reducedMotion ? "reduced" : "full";
  }, [reducedMotion]);

  return (
    <MotionConfig
      reducedMotion={reducedMotion ? "always" : "never"}
      transition={{ duration: MOTION_DURATION.reveal, ease: MOTION_EASE }}
    >
      {children}
    </MotionConfig>
  );
};

const normalizePathnameKey = (pathname: string): string => {
  if (pathname === "/today") return "/";
  if (pathname === "/saved") return "/library";
  if (pathname === "/review") return "/learn";
  return pathname;
};

const SIDEBAR_ROUTE_ORDER: Record<string, number> = {
  "/": 0,
  "/read": 1,
  "/search": 1,
  "/library": 2,
  "/synthesis": 3,
  "/learn": 4,
  "/studio": 5,
  "/settings/profile": 6,
  "/settings": 6
};

const getRouteDirection = (prevPathname: string | null, nextPathname: string): 1 | -1 | 0 => {
  if (!prevPathname) return 0;
  const prevKey = normalizePathnameKey(prevPathname);
  const nextKey = normalizePathnameKey(nextPathname);
  const prevIdx =
    SIDEBAR_ROUTE_ORDER[prevKey] ??
    Object.entries(SIDEBAR_ROUTE_ORDER).find(([prefix]) => prefix !== "/" && prevKey.startsWith(prefix))?.[1];
  const nextIdx =
    SIDEBAR_ROUTE_ORDER[nextKey] ??
    Object.entries(SIDEBAR_ROUTE_ORDER).find(([prefix]) => prefix !== "/" && nextKey.startsWith(prefix))?.[1];
  if (typeof prevIdx !== "number" || typeof nextIdx !== "number" || prevIdx === nextIdx) {
    return 0;
  }
  return nextIdx > prevIdx ? 1 : -1;
};

/**
 * Single route-motion and scroll/history coordinator for `AppLayout`.
 * - Keeps `AppSidebar`, `TopBar`, and `MobileNav` stationary.
 * - Never remounts or replays page entrance when only search params or hash change.
 * - Coordinates smooth directional transitions across sidebar destinations.
 * - Coordinates scroll restoration & shared-element return on article close / Browser Back (`POP`).
 * - Clears inline `transform` after entrance completes so `sticky` and `fixed`
 *   descendants behave cleanly.
 */
export const RouteMotionBoundary = ({
  children,
  className
}: {
  children: ReactNode;
  className?: string;
}) => {
  const location = useLocation();
  const navigationType = useNavigationType();
  const currentPathnameRef = useRef(location.pathname);
  currentPathnameRef.current = location.pathname;
  const containerRef = useRef<HTMLDivElement | null>(null);

  // This app owns route scroll restoration. Letting the browser also restore a
  // popped history entry can move the feed after the View Transition snapshot.
  useLayoutEffect(() => {
    const previous = window.history.scrollRestoration;
    window.history.scrollRestoration = "manual";
    return () => {
      window.history.scrollRestoration = previous;
    };
  }, []);

  const prevLocationRef = useRef<{
    key: string;
    pathname: string;
    search: string;
    hash: string;
  } | null>(null);

  const lastProcessedSignatureRef = useRef<{
    signature: string;
    classification: NavigationClassification;
    wasArticleRoute: boolean;
    direction: 1 | -1 | 0;
  } | null>(null);

  const [navState, setNavState] = useState<{
    routeKey: string;
    classification: NavigationClassification;
    direction: 1 | -1 | 0;
  }>(() => ({
    routeKey: normalizePathnameKey(location.pathname),
    classification: "initial",
    direction: 0
  }));

  // Catch browser/keyboard Back before React Router handles POP, so the old
  // reader surface is still available for the View Transition snapshot.
  useEffect(() => {
    const onPopState = () => {
      if (
        isArticleDetailPath(currentPathnameRef.current) &&
        !isArticleDetailPath(window.location.pathname)
      ) {
        beginArticlePopViewTransition(currentPathnameRef.current.split("/").filter(Boolean)[2]);
      }
    };
    window.addEventListener("popstate", onPopState, true);
    return () => window.removeEventListener("popstate", onPopState, true);
  }, []);

  // Coalesce scroll writes from either window or active primary scroll container.
  useEffect(() => {
    let frameId = 0;
    const onScroll = (event: Event) => {
      const target = event.target;
      const primary = getPrimaryScrollContainer();
      if (
        target instanceof HTMLElement &&
        target !== document.documentElement &&
        target !== document.body &&
        target !== primary
      ) {
        return;
      }
      if (frameId) return;
      frameId = window.requestAnimationFrame(() => {
        frameId = 0;
        rememberScrollPosition({
          locationKey: location.key,
          pathname: location.pathname,
          search: location.search,
          scrollY: getActiveScrollPosition()
        });
      });
    };

    window.addEventListener("scroll", onScroll, { passive: true });
    document.addEventListener("scroll", onScroll, { passive: true, capture: true });
    return () => {
      window.removeEventListener("scroll", onScroll);
      document.removeEventListener("scroll", onScroll, { capture: true });
      if (frameId) window.cancelAnimationFrame(frameId);
    };
  }, [location.key, location.pathname, location.search]);

  useLayoutEffect(() => {
    const currentSignature = `${location.key}|${location.pathname}|${location.search}|${location.hash}|${navigationType}`;
    let classification: NavigationClassification;
    let wasArticleRoute: boolean;
    let direction: 1 | -1 | 0;

    if (lastProcessedSignatureRef.current?.signature === currentSignature) {
      classification = lastProcessedSignatureRef.current.classification;
      wasArticleRoute = lastProcessedSignatureRef.current.wasArticleRoute;
      direction = lastProcessedSignatureRef.current.direction;
    } else {
      const prev = prevLocationRef.current;
      classification = classifyNavigation({
        prevPathname: prev?.pathname ?? null,
        prevSearch: prev?.search ?? null,
        prevHash: prev?.hash ?? null,
        nextPathname: location.pathname,
        nextSearch: location.search,
        nextHash: location.hash,
        navigationType,
        locationState: location.state
      });
      wasArticleRoute = prev ? isArticleDetailPath(prev.pathname) : false;
      direction = getRouteDirection(prev?.pathname ?? null, location.pathname);
      lastProcessedSignatureRef.current = {
        signature: currentSignature,
        classification,
        wasArticleRoute,
        direction
      };
      prevLocationRef.current = {
        key: location.key,
        pathname: location.pathname,
        search: location.search,
        hash: location.hash
      };
    }

    const normalizedKey = normalizePathnameKey(location.pathname);

    setNavState((current) => {
      if (classification === "same-page-param" || classification === "hash-change") {
        return { routeKey: current.routeKey, classification, direction: 0 };
      }
      return { routeKey: normalizedKey, classification, direction };
    });

    resetDockScroll();

    const pendingClose = consumePendingCloseRestore();

    if (location.hash) {
      const targetId = decodeURIComponent(location.hash.slice(1));
      const scrollToHash = () => {
        const element = document.getElementById(targetId);
        if (element) {
          scrollElementIntoViewWithMotionPreference(element, {
            block: "start",
            forceInstant: classification !== "hash-change"
          });
          return true;
        }
        return false;
      };
      notifyRouteDomCommitted();
      if (!scrollToHash()) {
        const timer = window.setTimeout(scrollToHash, 60);
        return () => window.clearTimeout(timer);
      }
      return;
    }

    if (pendingClose || classification === "pop") {
      const entry = getRememberedScrollEntry(location.key, location.pathname, location.search);
      const targetY = pendingClose?.originScrollY ?? entry?.scrollY ?? 0;

      setActiveScrollPosition(targetY, "instant");

      if (pendingClose?.useSharedElements) {
        attachReturnViewTransitionTargets({
          instanceId: pendingClose.instanceId,
          slug: pendingClose.slug
        });
      } else if (wasArticleRoute && !pendingClose) {
        attachReturnViewTransitionTargets({
          instanceId: entry?.lastInstanceId,
          slug: entry?.lastSlug
        });
      }
      if (wasArticleRoute && entry && !pendingClose?.useSharedElements) {
        triggerReturningArticleSettle({
          instanceId: entry.lastInstanceId,
          slug: entry.lastSlug
        });
      }

      notifyRouteDomCommitted();

      let retryTimer = 0;
      const timer = window.setTimeout(() => {
        window.requestAnimationFrame(() => {
          if (wasArticleRoute) {
            const restored = restoreOriginatingArticleFocus(entry);
            if (!restored) {
              retryTimer = window.setTimeout(() => {
                restoreOriginatingArticleFocus(entry);
              }, 90);
            }
          }
        });
      }, 32);

      return () => {
        window.clearTimeout(timer);
        if (retryTimer) window.clearTimeout(retryTimer);
      };
    }

    if (classification === "new-page" || classification === "article-open") {
      setActiveScrollPosition(0, "instant");
    }

    notifyRouteDomCommitted();
  }, [location.hash, location.key, location.pathname, location.search, location.state, navigationType]);

  const isArticleRoute = isArticleDetailPath(location.pathname);
  const shouldAnimateRoute = !isArticleRoute && navState.classification === "new-page";

  return (
    <RouteNavContext.Provider
      value={{
        routeKey: navState.routeKey,
        shouldAnimate: shouldAnimateRoute,
        direction: navState.direction
      }}
    >
      <div ref={containerRef} className={className}>
        {children}
      </div>
    </RouteNavContext.Provider>
  );
};

/**
 * Keyed page-content wrapper rendered inside `AppLayout`, below persistent chrome.
 * Uses a non-blocking directional fade/glide entrance so routes mount immediately
 * without deadlocking Suspense or leaving empty views, and clears inline transform
 * on completion so `position: sticky` descendants behave cleanly.
 */
export const RoutePageTransition = ({
  children,
  className
}: {
  children: ReactNode;
  className?: string;
}) => {
  const { routeKey, shouldAnimate, direction } = useContext(RouteNavContext);
  const reducedMotion = useReducedMotionPreference();
  const ref = useRef<HTMLDivElement | null>(null);

  const offset = reducedMotion ? 0 : direction === 0 ? 8 : direction * 10;

  return (
    <motion.div
      ref={ref}
      key={routeKey}
      className={className}
      initial={shouldAnimate ? { opacity: 0, y: offset } : false}
      animate={{
        opacity: 1,
        y: 0,
        transition: reducedMotion
          ? { duration: MOTION_DURATION.reducedFade }
          : { duration: 0.24, ease: MOTION_EASE }
      }}
      onAnimationComplete={() => {
        if (ref.current) ref.current.style.transform = "none";
      }}
    >
      {children}
    </motion.div>
  );
};
