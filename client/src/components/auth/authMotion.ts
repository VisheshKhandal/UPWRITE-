import type { Transition, Variants } from "framer-motion";
import { MOTION_DURATION, MOTION_EASE, MOTION_EXIT_EASE } from "../../motion/system";

export const AUTH_SPRING = {
  digit: { type: "spring" as const, stiffness: 520, damping: 30, mass: 0.65 },
  focusRing: { type: "spring" as const, stiffness: 460, damping: 34, mass: 0.7 },
  successCircle: { type: "spring" as const, stiffness: 320, damping: 24, mass: 0.8 },
  layout: { type: "spring" as const, stiffness: 380, damping: 34, mass: 0.85 }
} as const;

export const AUTH_TRANSITION = {
  step: (reducedMotion: boolean): Transition =>
    reducedMotion
      ? { duration: MOTION_DURATION.reducedFade, ease: "linear" }
      : { duration: 0.34, ease: MOTION_EASE.out },
  stepExit: (reducedMotion: boolean): Transition =>
    reducedMotion
      ? { duration: MOTION_DURATION.reducedFade, ease: "linear" }
      : { duration: 0.2, ease: MOTION_EXIT_EASE },
  staggerDelay: 0.04
} as const;

export const createAuthStepVariants = (reducedMotion: boolean): Variants => ({
  initial: (direction: number = 1) =>
    reducedMotion
      ? { opacity: 0 }
      : { opacity: 0, x: direction >= 0 ? 14 : -14 },
  animate: {
    opacity: 1,
    x: 0,
    transition: AUTH_TRANSITION.step(reducedMotion)
  },
  exit: (direction: number = 1) =>
    reducedMotion
      ? { opacity: 0, transition: AUTH_TRANSITION.stepExit(reducedMotion) }
      : { opacity: 0, x: direction >= 0 ? -12 : 12, transition: AUTH_TRANSITION.stepExit(reducedMotion) }
});

export const createAuthEntranceContainer = (reducedMotion: boolean): Variants => ({
  hidden: { opacity: 0 },
  visible: {
    opacity: 1,
    transition: reducedMotion
      ? { duration: MOTION_DURATION.reducedFade }
      : { staggerChildren: 0.03, delayChildren: 0.02 }
  }
});

export const createAuthEntranceItem = (reducedMotion: boolean): Variants => ({
  hidden: reducedMotion ? { opacity: 0 } : { opacity: 0, y: 6 },
  visible: {
    opacity: 1,
    y: 0,
    transition: reducedMotion
      ? { duration: MOTION_DURATION.reducedFade }
      : { duration: 0.24, ease: MOTION_EASE.out }
  }
});
