import { motion } from "framer-motion";
import { ChevronDown, Tag } from "lucide-react";
import { useId, useState, type FocusEventHandler, type RefObject } from "react";
import { Link } from "react-router-dom";
import { MOTION_DURATION, MOTION_EASE, useReducedMotionPreference } from "../../motion/system";
import { cn } from "../../utils/cn";
import { Button } from "../ui/Button";
import type { ArticleLoadingPhase } from "./articleLoadingState";

interface SlowArticleLoadingCardProps {
  phase: Extract<ArticleLoadingPhase, "slow-loading" | "extended-loading">;
  groundedTopics: string[];
  cardRef?: RefObject<HTMLDivElement | null>;
  onFocusCapture?: FocusEventHandler<HTMLDivElement>;
  onBlurCapture?: FocusEventHandler<HTMLDivElement>;
  className?: string;
}

const NotebookVisual = ({ reducedMotion }: { reducedMotion: boolean }) => (
  <div
    aria-hidden="true"
    className="flex h-12 w-12 shrink-0 items-center justify-center rounded-lg border border-accent/40 bg-accent-subtle text-content-accent"
  >
    <svg
      viewBox="0 0 40 40"
      className="h-7 w-7"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
    >
      {/* Left page */}
      <path
        d="M6.5 9.5C6.5 8.39543 7.39543 7.5 8.5 7.5H18.5C19.3284 7.5 20 8.17157 20 9V31C20 30.1716 19.3284 29.5 18.5 29.5H8.5C7.39543 29.5 6.5 28.6046 6.5 27.5V9.5Z"
        fill="var(--bg-surface)"
        stroke="currentColor"
        strokeWidth="1.6"
        strokeLinejoin="round"
      />
      {/* Right page */}
      <path
        d="M33.5 9.5C33.5 8.39543 32.6046 7.5 31.5 7.5H21.5C20.6716 7.5 20 8.17157 20 9V31C20 30.1716 20.6716 29.5 21.5 29.5H31.5C32.6046 29.5 33.5 28.6046 33.5 27.5V9.5Z"
        fill="var(--bg-surface)"
        stroke="currentColor"
        strokeWidth="1.6"
        strokeLinejoin="round"
      />
      {/* Calm static lines on left page */}
      <line x1="10" y1="13" x2="16.5" y2="13" stroke="currentColor" strokeOpacity="0.45" strokeWidth="1.5" strokeLinecap="round" />
      <line x1="10" y1="17.5" x2="16.5" y2="17.5" stroke="currentColor" strokeOpacity="0.45" strokeWidth="1.5" strokeLinecap="round" />
      <line x1="10" y1="22" x2="14.5" y2="22" stroke="currentColor" strokeOpacity="0.45" strokeWidth="1.5" strokeLinecap="round" />

      {/* Right page lines with restrained highlight sweep */}
      <line x1="23.5" y1="13" x2="30" y2="13" stroke="currentColor" strokeOpacity="0.35" strokeWidth="1.5" strokeLinecap="round" />
      <line x1="23.5" y1="17.5" x2="30" y2="17.5" stroke="currentColor" strokeOpacity="0.35" strokeWidth="1.5" strokeLinecap="round" />
      <line x1="23.5" y1="22" x2="28" y2="22" stroke="currentColor" strokeOpacity="0.35" strokeWidth="1.5" strokeLinecap="round" />

      {reducedMotion ? (
        <rect
          x="23"
          y="16.2"
          width="7.5"
          height="2.6"
          rx="1.3"
          fill="var(--accent-primary)"
          fillOpacity="0.4"
        />
      ) : (
        <motion.g
          initial={{ y: 0, opacity: 0.28 }}
          animate={{
            y: [0, 4.5, 9, 0],
            opacity: [0.28, 0.55, 0.36, 0.28]
          }}
          transition={{
            duration: 3.2,
            ease: "easeInOut",
            repeat: Infinity
          }}
        >
          <rect
            x="23"
            y="11.7"
            width="7.5"
            height="2.6"
            rx="1.3"
            fill="var(--accent-primary)"
          />
        </motion.g>
      )}
    </svg>
  </div>
);

export const SlowArticleLoadingCard = ({
  phase,
  groundedTopics,
  cardRef,
  onFocusCapture,
  onBlurCapture,
  className
}: SlowArticleLoadingCardProps) => {
  const reducedMotion = useReducedMotionPreference();
  const [topicsExpanded, setTopicsExpanded] = useState(false);
  const titleId = useId();
  const topicsPanelId = useId();

  const isExtended = phase === "extended-loading";
  const statusMessage = isExtended
    ? "Articles are taking longer than usual. You can keep exploring."
    : "Loading articles…";

  const hasGroundedTopics = groundedTopics.length > 0;

  return (
    <motion.div
      ref={cardRef}
      role="region"
      aria-labelledby={titleId}
      onFocusCapture={onFocusCapture}
      onBlurCapture={onBlurCapture}
      initial={reducedMotion ? { opacity: 0 } : { opacity: 0, y: 6 }}
      animate={{ opacity: 1, y: 0 }}
      transition={
        reducedMotion
          ? { duration: MOTION_DURATION.reducedFade }
          : { duration: MOTION_DURATION.normal, ease: MOTION_EASE }
      }
      className={cn(
        "surface min-w-0 rounded-lg p-5 sm:p-6",
        className
      )}
    >
      <div className="flex flex-col gap-4 sm:flex-row sm:items-start">
        <NotebookVisual reducedMotion={reducedMotion} />

        <div className="min-w-0 flex-1">
          <h3
            id={titleId}
            className="text-base font-semibold tracking-tight text-content-primary"
          >
            Finding your next read
          </h3>

          <p
            role="status"
            aria-live="polite"
            aria-atomic="true"
            className="mt-1 min-h-[2.5rem] text-sm leading-5 text-content-secondary"
          >
            {statusMessage}
          </p>

          {hasGroundedTopics ? (
            <div className="mt-3">
              <Button
                type="button"
                variant="secondary"
                size="sm"
                aria-expanded={topicsExpanded}
                aria-controls={topicsPanelId}
                onClick={() => setTopicsExpanded((open) => !open)}
              >
                <Tag className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Browse by topic</span>
                <ChevronDown
                  className={cn(
                    "h-3.5 w-3.5 text-content-muted transition-transform duration-150",
                    topicsExpanded && "rotate-180"
                  )}
                  aria-hidden="true"
                />
              </Button>

              {topicsExpanded ? (
                <div
                  id={topicsPanelId}
                  className="mt-3 flex flex-wrap gap-2"
                  aria-label="Available topics on Read"
                >
                  {groundedTopics.map((topic) => (
                    <Link
                      key={topic}
                      to={`/read?tag=${encodeURIComponent(topic)}`}
                      className="inline-flex h-8 items-center rounded-full border border-subtle bg-surface-subtle px-3 text-xs font-medium text-content-secondary transition-colors duration-150 hover:border-accent hover:bg-accent-subtle hover:text-content-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--focus-ring)]"
                    >
                      {topic}
                    </Link>
                  ))}
                </div>
              ) : null}
            </div>
          ) : null}
        </div>
      </div>
    </motion.div>
  );
};
