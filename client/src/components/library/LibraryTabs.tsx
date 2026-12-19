import { motion } from "framer-motion";
import { useRef, type KeyboardEvent } from "react";
import { MOTION_SPRING, useReducedMotionPreference } from "../../motion/system";
import { cn } from "../../utils/cn";

export const libraryTabs = ["All", "Articles", "Highlights", "Notes", "Flashcards", "Collections"] as const;

export function LibraryTabs({
  active,
  onChange,
  counts
}: {
  active: string;
  onChange: (tab: string) => void;
  counts?: Partial<Record<(typeof libraryTabs)[number], number>>;
}) {
  const reducedMotion = useReducedMotionPreference();
  const buttonRefs = useRef<Array<HTMLButtonElement | null>>([]);

  const handleKeyDown = (event: KeyboardEvent<HTMLDivElement>) => {
    const currentIndex = libraryTabs.findIndex((tab) => tab === active);
    if (event.key === "ArrowRight") {
      event.preventDefault();
      const nextIndex = (currentIndex + 1) % libraryTabs.length;
      const nextTab = libraryTabs[nextIndex];
      if (nextTab) {
        onChange(nextTab);
        buttonRefs.current[nextIndex]?.focus();
      }
    } else if (event.key === "ArrowLeft") {
      event.preventDefault();
      const prevIndex = (currentIndex - 1 + libraryTabs.length) % libraryTabs.length;
      const prevTab = libraryTabs[prevIndex];
      if (prevTab) {
        onChange(prevTab);
        buttonRefs.current[prevIndex]?.focus();
      }
    }
  };

  return (
    <div
      role="tablist"
      aria-label="Library sections"
      onKeyDown={handleKeyDown}
      className="grid grid-cols-3 gap-1 sm:flex sm:flex-wrap sm:items-center sm:gap-1.5"
    >
      {libraryTabs.map((tab, index) => {
        const isActive = active === tab;
        const count = counts?.[tab];
        return (
          <button
            key={tab}
            ref={(node) => {
              buttonRefs.current[index] = node;
            }}
            type="button"
            role="tab"
            aria-selected={isActive}
            onClick={() => onChange(tab)}
            className={cn(
              "relative isolate inline-flex h-9 items-center justify-center gap-1.5 whitespace-nowrap rounded-lg px-2.5 text-xs font-medium transition-colors duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--focus-ring)] sm:justify-start sm:px-3 sm:text-[13px]",
              isActive
                ? "text-content-primary"
                : "text-content-muted hover:bg-[color-mix(in_srgb,var(--bg-surface-subtle)_65%,transparent)] hover:text-content-primary"
            )}
          >
            {isActive ? (
              <motion.span
                layoutId={reducedMotion ? undefined : "library-section-tab-bg"}
                transition={reducedMotion ? { duration: 0 } : MOTION_SPRING.indicator}
                className="pointer-events-none absolute inset-0 rounded-lg border border-accent/25 bg-accent-subtle/60"
                aria-hidden="true"
              />
            ) : null}
            {isActive ? (
              <motion.span
                layoutId={reducedMotion ? undefined : "library-section-tab-underline"}
                transition={reducedMotion ? { duration: 0 } : MOTION_SPRING.indicator}
                className="pointer-events-none absolute inset-x-2.5 bottom-0 h-0.5 rounded-full bg-accent"
                aria-hidden="true"
              />
            ) : null}
            <span className="relative z-10">{tab}</span>
            {typeof count === "number" ? (
              <span
                className={cn(
                  "relative z-10 rounded-full px-1.5 py-0.5 text-[10px] font-semibold leading-none tabular-nums transition-colors duration-150",
                  isActive
                    ? "bg-accent/18 text-content-accent"
                    : "bg-[color-mix(in_srgb,var(--bg-surface-subtle)_80%,transparent)] text-content-muted"
                )}
              >
                {count}
              </span>
            ) : null}
          </button>
        );
      })}
    </div>
  );
}
