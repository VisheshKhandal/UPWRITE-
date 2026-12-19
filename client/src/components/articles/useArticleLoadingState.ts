import {
  useCallback,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  type FocusEvent,
  type RefObject
} from "react";
import { articlesApi } from "../../features/articles/articlesApi";
import { exploreApi } from "../../features/explore/exploreApi";
import { knowledgeAreasApi } from "../../features/knowledgeAreas/knowledgeAreasApi";
import type { Article } from "../../types/models";
import {
  createArticleLoadingController,
  deriveImmediateArticleLoadingSnapshot,
  isPendingPhase,
  isSlowCardPhase,
  selectGroundedTopics,
  type ArticleLoadingPhase,
  type ArticleLoadingSnapshot
} from "./articleLoadingState";

export interface UseArticleLoadingStateOptions {
  queryKey: string;
  isFetching: boolean;
  hasUsableData: boolean;
  hasError: boolean;
  enableSlowCard?: boolean;
  extraTopicArticles?: ReadonlyArray<Article> | null;
  resultsContainerRef?: RefObject<HTMLElement | null>;
  fallbackFocusRef?: RefObject<HTMLElement | null>;
}

const FOCUSABLE_SELECTOR =
  'a[href], button:not([disabled]), input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])';

function findFirstFocusable(container: HTMLElement | null): HTMLElement | null {
  if (!container) return null;
  const primary = container.querySelector<HTMLElement>('[data-article-primary-link="true"]');
  if (primary && !primary.hasAttribute("disabled") && primary.getAttribute("aria-hidden") !== "true") {
    return primary;
  }
  const candidates = Array.from(container.querySelectorAll<HTMLElement>(FOCUSABLE_SELECTOR));
  return (
    candidates.find((element) => {
      if (element.hasAttribute("disabled") || element.getAttribute("aria-hidden") === "true") {
        return false;
      }
      return element.tabIndex >= 0;
    }) ?? null
  );
}

export function useArticleLoadingState({
  queryKey,
  isFetching,
  hasUsableData,
  hasError,
  enableSlowCard = true,
  extraTopicArticles,
  resultsContainerRef,
  fallbackFocusRef
}: UseArticleLoadingStateOptions) {
  const [snapshot, setSnapshot] = useState<ArticleLoadingSnapshot>(() => ({
    phase: hasUsableData ? "ready" : hasError && !isFetching ? "error" : "initial-pending",
    queryKey,
    isBackgroundRefreshing: Boolean(hasUsableData && isFetching)
  }));

  const controllerRef = useRef<ReturnType<typeof createArticleLoadingController> | null>(null);
  if (!controllerRef.current) {
    controllerRef.current = createArticleLoadingController((next) => {
      setSnapshot(next);
    });
  }

  // Passively read already-cached public topics/articles without issuing a new request.
  const cachedArticlesState = articlesApi.endpoints.articles.useQueryState({ limit: 48 });
  const cachedTrendingTagsState = exploreApi.endpoints.trendingTags.useQueryState();
  const cachedTopArticlesState = exploreApi.endpoints.topArticles.useQueryState();
  const cachedKnowledgeAreasState = knowledgeAreasApi.endpoints.knowledgeAreas.useQueryState();

  const groundedTopics = useMemo(
    () =>
      selectGroundedTopics({
        articles: [
          ...(extraTopicArticles ?? []),
          ...(cachedArticlesState.data ?? []),
          ...(cachedTopArticlesState.data ?? [])
        ],
        trendingTags: cachedTrendingTagsState.data,
        knowledgeAreas: cachedKnowledgeAreasState.data
      }),
    [
      cachedArticlesState.data,
      cachedKnowledgeAreasState.data,
      cachedTopArticlesState.data,
      cachedTrendingTagsState.data,
      extraTopicArticles
    ]
  );

  useEffect(() => {
    const controller = controllerRef.current;
    if (!controller) return;
    controller.sync({
      queryKey,
      isFetching,
      hasUsableData,
      hasError,
      enableSlowCard
    });
  }, [enableSlowCard, hasError, hasUsableData, isFetching, queryKey]);

  // Dispose active timers on unmount (including React Strict Mode double-invoke cleanup).
  useEffect(() => {
    const controller = controllerRef.current;
    return () => {
      controller?.dispose();
    };
  }, []);

  const effective = deriveImmediateArticleLoadingSnapshot(
    {
      queryKey,
      isFetching,
      hasUsableData,
      hasError,
      enableSlowCard
    },
    snapshot
  );

  // Track whether keyboard focus was inside the slow-loading card so removing it
  // preserves focus on a meaningful nearby control without stealing focus otherwise.
  const cardRef = useRef<HTMLDivElement | null>(null);
  const focusInsideCardRef = useRef(false);
  const previousPhaseRef = useRef<ArticleLoadingPhase>(effective.phase);

  const cardActive = isSlowCardPhase(effective.phase);

  useEffect(() => {
    if (!cardActive) {
      return;
    }

    const handleFocusIn = (event: globalThis.FocusEvent) => {
      const card = cardRef.current;
      if (!card) return;
      if (!card.contains(event.target as Node | null)) {
        focusInsideCardRef.current = false;
      }
    };

    const handlePointerDown = (event: PointerEvent) => {
      const card = cardRef.current;
      if (!card) return;
      if (!card.contains(event.target as Node | null)) {
        focusInsideCardRef.current = false;
      }
    };

    document.addEventListener("focusin", handleFocusIn);
    document.addEventListener("pointerdown", handlePointerDown);
    return () => {
      document.removeEventListener("focusin", handleFocusIn);
      document.removeEventListener("pointerdown", handlePointerDown);
    };
  }, [cardActive]);

  const onCardFocusCapture = useCallback(() => {
    focusInsideCardRef.current = true;
  }, []);

  const onCardBlurCapture = useCallback((event: FocusEvent<HTMLDivElement>) => {
    const related = event.relatedTarget as Node | null;
    if (related && !event.currentTarget.contains(related)) {
      focusInsideCardRef.current = false;
    }
  }, []);

  useLayoutEffect(() => {
    const previousPhase = previousPhaseRef.current;
    previousPhaseRef.current = effective.phase;

    if (!isSlowCardPhase(previousPhase) || isSlowCardPhase(effective.phase)) {
      return;
    }

    if (!focusInsideCardRef.current) {
      return;
    }
    focusInsideCardRef.current = false;

    const active = document.activeElement;
    const focusDroppedToDocument =
      !active || active === document.body || active === document.documentElement;
    if (!focusDroppedToDocument) {
      return;
    }

    const target =
      findFirstFocusable(resultsContainerRef?.current ?? null) ??
      fallbackFocusRef?.current ??
      null;

    if (target && typeof target.focus === "function") {
      target.focus({ preventScroll: true });
    }
  }, [effective.phase, fallbackFocusRef, resultsContainerRef]);

  return {
    phase: effective.phase,
    queryKey: effective.queryKey,
    isPending: isPendingPhase(effective.phase),
    isSlowCard: isSlowCardPhase(effective.phase),
    isBackgroundRefreshing: effective.isBackgroundRefreshing,
    groundedTopics,
    cardRef,
    cardFocusProps: {
      onFocusCapture: onCardFocusCapture,
      onBlurCapture: onCardBlurCapture
    }
  };
}
