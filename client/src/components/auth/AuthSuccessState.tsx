import { useEffect, useRef } from "react";
import { motion } from "framer-motion";
import { MOTION_DURATION, MOTION_EASE, useReducedMotionPreference } from "../../motion/system";
import { AUTH_SPRING } from "./authMotion";

interface AuthSuccessStateProps {
  heading?: string;
  description: string;
  onComplete?: () => void;
  navigateDelayMs?: number;
}

export const AuthSuccessState = ({
  heading = "You're all set.",
  description,
  onComplete,
  navigateDelayMs = 950
}: AuthSuccessStateProps) => {
  const reducedMotion = useReducedMotionPreference();
  const onCompleteRef = useRef(onComplete);
  const firedRef = useRef(false);
  onCompleteRef.current = onComplete;

  useEffect(() => {
    if (!onCompleteRef.current || firedRef.current) return;
    const delay = reducedMotion ? Math.min(240, navigateDelayMs) : navigateDelayMs;
    const timer = window.setTimeout(() => {
      if (firedRef.current) return;
      firedRef.current = true;
      onCompleteRef.current?.();
    }, delay);
    return () => window.clearTimeout(timer);
  }, [navigateDelayMs, reducedMotion]);

  return (
    <div role="status" aria-live="polite" className="py-4 text-center sm:py-6">
      <div className="relative mx-auto flex h-16 w-16 items-center justify-center">
        {!reducedMotion ? (
          <>
            <motion.span
              aria-hidden="true"
              initial={{ scale: 0.8, opacity: 0.45 }}
              animate={{ scale: 1.85, opacity: 0 }}
              transition={{ duration: 0.85, ease: MOTION_EASE.out }}
              className="absolute inset-0 rounded-full border border-emerald-500/45 dark:border-emerald-400/45"
            />
            <motion.span
              aria-hidden="true"
              initial={{ scale: 0.85, opacity: 0.35 }}
              animate={{ scale: 1.5, opacity: 0 }}
              transition={{ duration: 0.7, delay: 0.14, ease: MOTION_EASE.out }}
              className="absolute inset-0 rounded-full bg-emerald-500/15 dark:bg-emerald-400/15"
            />
          </>
        ) : null}

        <motion.div
          initial={reducedMotion ? { opacity: 0 } : { scale: 0.72, opacity: 0 }}
          animate={{ scale: 1, opacity: 1 }}
          transition={
            reducedMotion ? { duration: MOTION_DURATION.reducedFade } : AUTH_SPRING.successCircle
          }
          className="relative flex h-14 w-14 items-center justify-center rounded-full border border-emerald-500/40 bg-emerald-500/15 text-emerald-700 dark:border-emerald-400/40 dark:bg-emerald-400/15 dark:text-emerald-300"
        >
          <svg viewBox="0 0 24 24" className="h-7 w-7" fill="none" aria-hidden="true">
            <motion.path
              d="M5 12.5L9.5 17L19 7.5"
              stroke="currentColor"
              strokeWidth="2.4"
              strokeLinecap="round"
              strokeLinejoin="round"
              initial={reducedMotion ? { pathLength: 1 } : { pathLength: 0 }}
              animate={{ pathLength: 1 }}
              transition={
                reducedMotion
                  ? { duration: 0.08 }
                  : { duration: 0.4, delay: 0.12, ease: MOTION_EASE.out }
              }
            />
          </svg>
        </motion.div>
      </div>

      <motion.h1
        initial={reducedMotion ? { opacity: 0 } : { opacity: 0, y: 8 }}
        animate={{ opacity: 1, y: 0 }}
        transition={
          reducedMotion
            ? { duration: MOTION_DURATION.reducedFade }
            : { duration: 0.28, delay: 0.2, ease: MOTION_EASE.out }
        }
        className="mt-5 text-2xl font-semibold tracking-[-0.02em] text-content-primary"
      >
        {heading}
      </motion.h1>

      <motion.p
        initial={reducedMotion ? { opacity: 0 } : { opacity: 0, y: 6 }}
        animate={{ opacity: 1, y: 0 }}
        transition={
          reducedMotion
            ? { duration: MOTION_DURATION.reducedFade }
            : { duration: 0.28, delay: 0.28, ease: MOTION_EASE.out }
        }
        className="mx-auto mt-2 max-w-xs text-sm leading-6 text-content-secondary"
      >
        {description}
      </motion.p>
    </div>
  );
};
