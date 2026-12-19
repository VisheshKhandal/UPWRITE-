import { motion } from "framer-motion";
import { MOTION_DURATION, MOTION_SPRING, useReducedMotionPreference } from "../../motion/system";
import { cn } from "../../utils/cn";
import { Button } from "../ui/Button";
import { buildPaginationRange } from "./todayUtils";

interface FeedPaginationProps {
  page: number;
  totalPages: number;
  disabled?: boolean;
  onPageChange: (page: number) => void;
}

export const FeedPagination = ({
  page,
  totalPages,
  disabled = false,
  onPageChange
}: FeedPaginationProps) => {
  const reducedMotion = useReducedMotionPreference();

  if (totalPages <= 1) return null;

  const tokens = buildPaginationRange(page, totalPages);

  return (
    <nav
      className="flex flex-wrap items-center justify-center gap-1.5 pt-6 pb-2"
      aria-label="Feed pagination"
    >
      <Button
        variant="secondary"
        size="sm"
        disabled={page <= 1 || disabled}
        onClick={() => onPageChange(Math.max(1, page - 1))}
      >
        Previous
      </Button>

      {tokens.map((token) =>
        typeof token === "number" ? (
          <motion.button
            key={token}
            type="button"
            disabled={disabled}
            whileTap={reducedMotion ? undefined : { scale: 0.94 }}
            transition={{ duration: MOTION_DURATION.press }}
            onClick={() => onPageChange(token)}
            aria-current={token === page ? "page" : undefined}
            aria-label={`Page ${token}`}
            className={cn(
              "relative isolate inline-flex h-8 min-w-9 items-center justify-center rounded-md border px-2.5 text-xs font-semibold tabular-nums transition-colors duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--focus-ring)] disabled:pointer-events-none disabled:opacity-50",
              token === page
                ? "border-transparent text-on-accent"
                : "border-subtle bg-surface text-content-secondary hover:bg-surface-hover hover:text-content-primary"
            )}
          >
            {token === page ? (
              <motion.span
                layoutId={reducedMotion ? undefined : "today-pagination-active-pill"}
                transition={reducedMotion ? { duration: 0 } : MOTION_SPRING.indicator}
                aria-hidden="true"
                className="pointer-events-none absolute inset-0 rounded-md bg-accent shadow-xs"
              />
            ) : null}
            <span className="relative z-10">{token}</span>
          </motion.button>
        ) : (
          <span
            key={token}
            aria-hidden="true"
            className="inline-flex h-8 min-w-7 items-center justify-center px-1 text-xs font-medium text-content-muted select-none"
          >
            …
          </span>
        )
      )}

      <Button
        variant="secondary"
        size="sm"
        disabled={page >= totalPages || disabled}
        onClick={() => onPageChange(Math.min(totalPages, page + 1))}
      >
        Next
      </Button>
    </nav>
  );
};
