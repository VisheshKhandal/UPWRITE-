import { useId, useRef, useState, type KeyboardEvent, type MouseEvent, type PointerEvent } from "react";
import { useLocation, useNavigate } from "react-router-dom";
import {
  getActiveScrollPosition,
  isModifiedNavigationEvent,
  recordArticleActivation,
  runArticleOpenViewTransition,
  supportsViewTransitions,
  type ArticleNavigationMode
} from "./articleTransition";
import { getEffectiveReducedMotion } from "./system";

type UseArticleLinkOptions = {
  slug: string;
  articleId?: string;
  to?: string;
  mode?: ArticleNavigationMode;
  instanceId?: string;
  state?: Record<string, unknown>;
  onIntent?: () => void;
  onBeforeNavigate?: () => void;
};

export const useArticleLinkActivation = ({
  slug,
  articleId,
  to,
  mode = "open",
  instanceId: customInstanceId,
  state,
  onIntent,
  onBeforeNavigate
}: UseArticleLinkOptions) => {
  const reactId = useId();
  const instanceId = customInstanceId ?? `article-${mode}:${slug}:${reactId.replace(/:/g, "")}`;
  const location = useLocation();
  const navigate = useNavigate();
  const [isActivating, setIsActivating] = useState(false);
  const thumbRef = useRef<HTMLElement | null>(null);
  const titleRef = useRef<HTMLElement | null>(null);
  const targetHref = to ?? `/articles/${slug}`;

  const clearActivating = () => {
    setIsActivating(false);
  };

  const handlePointerDown = (event: PointerEvent<HTMLElement>) => {
    if (event.button !== 0) return;
    setIsActivating(true);
    onIntent?.();
  };

  const handleKeyDown = (event: KeyboardEvent<HTMLElement>) => {
    if (event.key === "Enter") {
      setIsActivating(true);
      onIntent?.();
    }
  };

  const handleClick = (event: MouseEvent<HTMLAnchorElement>) => {
    if (isModifiedNavigationEvent(event)) {
      setIsActivating(false);
      return;
    }

    onIntent?.();
    onBeforeNavigate?.();

    const sourceKey = `${location.pathname}${location.search}`;
    const willUseViewTransition =
      mode === "open" &&
      supportsViewTransitions() &&
      !getEffectiveReducedMotion() &&
      Boolean(titleRef.current || thumbRef.current);

    recordArticleActivation({
      articleId,
      slug,
      instanceId,
      mode,
      hasThumbnail: Boolean(thumbRef.current),
      hasTitle: Boolean(titleRef.current),
      usingViewTransition: willUseViewTransition,
      thumbnailElement: thumbRef.current,
      titleElement: titleRef.current,
      locationKey: location.key,
      sourcePath: sourceKey,
      sourceScrollY: getActiveScrollPosition()
    });

    if (willUseViewTransition) {
      event.preventDefault();
      setIsActivating(true);
      void runArticleOpenViewTransition(
        () => {
          navigate(targetHref, {
            state: { ...(state ?? {}), usingViewTransition: true }
          });
        },
        {
          enabled: true,
          preloadRoute: () => import("../pages/articles/ArticleDetailPage"),
          onFinish: () => setIsActivating(false)
        }
      );
    }
  };

  return {
    instanceId,
    isActivating,
    thumbRef,
    titleRef,
    targetHref,
    clearActivating,
    handlePointerDown,
    handleKeyDown,
    handleClick,
    linkAttributes: {
      "data-article-instance": instanceId,
      "data-activating": isActivating ? "true" : undefined
    }
  };
};
