import type { FocusEventHandler, ReactNode, RefObject } from "react";
import { cn } from "../../utils/cn";
import type { ArticleLoadingPhase } from "./articleLoadingState";
import { SlowArticleLoadingCard } from "./SlowArticleLoadingCard";

interface ArticleLoadingViewProps {
  phase: Exclude<ArticleLoadingPhase, "ready" | "error">;
  groundedTopics: string[];
  renderSkeleton: () => ReactNode;
  cardRef?: RefObject<HTMLDivElement | null>;
  onCardFocusCapture?: FocusEventHandler<HTMLDivElement>;
  onCardBlurCapture?: FocusEventHandler<HTMLDivElement>;
  reservedMinHeightClass?: string;
  className?: string;
}

export const ArticleLoadingView = ({
  phase,
  groundedTopics,
  renderSkeleton,
  cardRef,
  onCardFocusCapture,
  onCardBlurCapture,
  reservedMinHeightClass = "min-h-[26rem]",
  className
}: ArticleLoadingViewProps) => {
  return (
    <div
      aria-busy="true"
      className={cn(reservedMinHeightClass, "min-w-0", className)}
    >
      {phase === "short-loading" ? (
        <>
          <span className="sr-only" role="status" aria-live="polite">
            Loading articles
          </span>
          {renderSkeleton()}
        </>
      ) : null}

      {phase === "slow-loading" || phase === "extended-loading" ? (
        <div className="pt-2">
          <SlowArticleLoadingCard
            phase={phase}
            groundedTopics={groundedTopics}
            cardRef={cardRef}
            onFocusCapture={onCardFocusCapture}
            onBlurCapture={onCardBlurCapture}
          />
        </div>
      ) : null}
    </div>
  );
};
