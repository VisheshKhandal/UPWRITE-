import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode, type TouchEvent } from "react";
import { createPortal } from "react-dom";
import { useNavigate } from "react-router-dom";
import { AnimatePresence, motion, useIsPresent } from "framer-motion";
import { ArrowRight, ChevronLeft, Sparkles, X } from "lucide-react";
import { useAppDispatch, useAppSelector } from "../../app/hooks";
import { setPreviewAppearance, type PreviewAppearancePatch } from "../../features/ui/uiSlice";
import {
  RELEASE_UPDATE_CARDS,
  WHATS_NEW_TIMING
} from "../../features/whatsNew/releaseUpdates";
import { useBodyScrollLock, useModalFocusTrap } from "../../motion/overlays";
import {
  MOTION_EASE,
  useReducedMotionPreference
} from "../../motion/system";
import type { AccentColor, SurfacePalette } from "../../types/models";
import { cn } from "../../utils/cn";
import { Button } from "../ui/Button";
import { WhatsNewMotionStage } from "./WhatsNewMotionStage";

interface WhatsNewSpotlightProps {
  open: boolean;
  onClose: () => void;
  recordingMode?: boolean;
  onRecordingComplete?: () => void;
}

type ExitStep = "none" | "exploring-card" | "exploring-backdrop" | "instant";

function WordMaskHeadline({
  text,
  animateWords
}: {
  text: string;
  animateWords: boolean;
}) {
  const words = useMemo(() => text.split(" "), [text]);

  if (!animateWords) {
    return (
      <h2 className="font-editorial text-[21px] font-semibold leading-[1.2] tracking-tight text-[var(--text-primary)] sm:text-[24px]">
        {text}
      </h2>
    );
  }

  return (
    <h2
      aria-label={text}
      className="font-editorial text-[21px] font-semibold leading-[1.2] tracking-tight text-[var(--text-primary)] sm:text-[24px]"
    >
      {words.map((word, idx) => (
        <span key={`${word}-${idx}`} className="inline-block overflow-hidden align-bottom">
          <motion.span
            initial={{ y: "105%", opacity: 0.2 }}
            animate={{ y: "0%", opacity: 1 }}
            transition={{
              duration: WHATS_NEW_TIMING.mediumSec,
              delay: idx * WHATS_NEW_TIMING.staggerSec,
              ease: MOTION_EASE.out
            }}
            className="inline-block"
          >
            {word}
            {idx < words.length - 1 ? "\u00A0" : ""}
          </motion.span>
        </span>
      ))}
    </h2>
  );
}

function AnimatedTextLayer({
  direction,
  reducedMotion,
  children
}: {
  direction: 1 | -1;
  reducedMotion: boolean;
  children: ReactNode;
}) {
  const isPresent = useIsPresent();

  return (
    <motion.div
      custom={direction}
      variants={{
        enter: (dir: 1 | -1) =>
          reducedMotion
            ? { opacity: 0 }
            : { opacity: 0, x: dir * 24 },
        center: { opacity: 1, x: 0 },
        exit: (dir: 1 | -1) =>
          reducedMotion
            ? { opacity: 0 }
            : { opacity: 0, x: dir * -24 }
      }}
      initial="enter"
      animate="center"
      exit="exit"
      transition={{
        duration: reducedMotion
          ? WHATS_NEW_TIMING.fastSec
          : WHATS_NEW_TIMING.mediumSec,
        ease: MOTION_EASE.out
      }}
      aria-hidden={!isPresent}
      inert={!isPresent}
      className={cn(
        "col-start-1 row-start-1 flex flex-col justify-between",
        !isPresent && "pointer-events-none"
      )}
    >
      {children}
    </motion.div>
  );
}

export function WhatsNewSpotlight({
  open,
  onClose,
  recordingMode = false,
  onRecordingComplete
}: WhatsNewSpotlightProps) {
  const navigate = useNavigate();
  const dispatch = useAppDispatch();
  const reducedMotion = useReducedMotionPreference();

  const userAppearance = useAppSelector((state) => state.auth.user?.appearanceSettings);
  const previewAppearance = useAppSelector((state) => state.ui.previewAppearance);

  const [index, setIndex] = useState(0);
  const [direction, setDirection] = useState<1 | -1>(1);
  const [beatProgress, setBeatProgress] = useState(0);
  const [entranceSettled, setEntranceSettled] = useState(false);
  const [isHoverPaused, setIsHoverPaused] = useState(false);
  const [isTouchPaused, setIsTouchPaused] = useState(false);
  const [interactionPausedUntil, setInteractionPausedUntil] = useState(0);
  const [hasUserInteractedBeat4, setHasUserInteractedBeat4] = useState(false);
  const [exitStep, setExitStep] = useState<ExitStep>("none");
  const [shrinkTargetOffset, setShrinkTargetOffset] = useState<{ x: number; y: number }>({
    x: 0,
    y: -14
  });

  const touchStartX = useRef<number | null>(null);
  const cardElementRef = useRef<HTMLDivElement | null>(null);
  const exitTimersRef = useRef<number[]>([]);
  const progressRafRef = useRef<number | null>(null);
  const lastTickRef = useRef<number>(0);
  const elapsedRef = useRef<number>(0);
  const beatCompletedRef = useRef<boolean>(false);
  const previewAppearanceRef = useRef(previewAppearance);
  previewAppearanceRef.current = previewAppearance;

  const total = RELEASE_UPDATE_CARDS.length;
  const activeCard = RELEASE_UPDATE_CARDS[index] ?? RELEASE_UPDATE_CARDS[0]!;
  const isFirst = index === 0;
  const isLast = index === total - 1;
  const isExiting = exitStep !== "none";

  const beatDurationMs = recordingMode
    ? WHATS_NEW_TIMING.recordingBeatMs
    : WHATS_NEW_TIMING.interactiveBeatMs;

  const activePalette: SurfacePalette =
    previewAppearance?.surfacePalette ?? userAppearance?.surfacePalette ?? "charcoal";
  const activeAccent: AccentColor =
    previewAppearance?.accentColor ?? userAppearance?.accentColor ?? "mint";

  const clearExitTimers = useCallback(() => {
    exitTimersRef.current.forEach((id) => window.clearTimeout(id));
    exitTimersRef.current = [];
  }, []);

  const restoreTheme = useCallback(() => {
    dispatch(setPreviewAppearance(null));
  }, [dispatch]);

  const computeShrinkTarget = useCallback(() => {
    if (recordingMode || reducedMotion || typeof document === "undefined") {
      setShrinkTargetOffset({ x: 0, y: -12 });
      return;
    }
    const trigger = document.querySelector<HTMLElement>("[data-whats-new-trigger]");
    const card = cardElementRef.current;
    if (!trigger || !card) {
      setShrinkTargetOffset({ x: 0, y: -14 });
      return;
    }
    const tRect = trigger.getBoundingClientRect();
    const cRect = card.getBoundingClientRect();
    if (tRect.width === 0 || cRect.width === 0) {
      setShrinkTargetOffset({ x: 0, y: -14 });
      return;
    }
    const dx = tRect.left + tRect.width / 2 - (cRect.left + cRect.width / 2);
    const dy = tRect.top + tRect.height / 2 - (cRect.top + cRect.height / 2);
    // Gentle directional nudge toward the TopBar trigger without distorting screen framing
    setShrinkTargetOffset({
      x: Math.max(-180, Math.min(180, dx * 0.22)),
      y: Math.max(-140, Math.min(140, dy * 0.22))
    });
  }, [recordingMode, reducedMotion]);

  const handleInstantDismiss = useCallback(() => {
    if (isExiting) return;
    clearExitTimers();
    if (reducedMotion) {
      restoreTheme();
      onClose();
      return;
    }
    setExitStep("instant");
    exitTimersRef.current.push(
      window.setTimeout(() => {
        restoreTheme();
        setExitStep("none");
        onClose();
      }, WHATS_NEW_TIMING.quickDismissMs)
    );
  }, [clearExitTimers, isExiting, onClose, reducedMotion, restoreTheme]);

  const handleExploringExit = useCallback(() => {
    if (isExiting) return;
    clearExitTimers();
    if (reducedMotion) {
      restoreTheme();
      if (recordingMode) {
        onRecordingComplete?.();
      } else {
        onClose();
      }
      return;
    }

    computeShrinkTarget();
    setExitStep("exploring-card");

    exitTimersRef.current.push(
      window.setTimeout(() => {
        setExitStep("exploring-backdrop");
      }, WHATS_NEW_TIMING.recordingCardExitMs)
    );

    exitTimersRef.current.push(
      window.setTimeout(() => {
        restoreTheme();
        setExitStep("none");
        if (recordingMode) {
          onRecordingComplete?.();
        } else {
          onClose();
        }
      }, WHATS_NEW_TIMING.recordingExitMs)
    );
  }, [
    clearExitTimers,
    computeShrinkTarget,
    isExiting,
    onClose,
    onRecordingComplete,
    recordingMode,
    reducedMotion,
    restoreTheme
  ]);

  const panelRef = useModalFocusTrap<HTMLDivElement>(
    open && !isExiting,
    recordingMode ? () => undefined : handleInstantDismiss
  );
  useBodyScrollLock(open);

  const assignCardRefs = useCallback(
    (node: HTMLDivElement | null) => {
      cardElementRef.current = node;
      (panelRef as { current: HTMLDivElement | null }).current = node;
    },
    [panelRef]
  );

  // Reset modal session cleanly every time it opens
  useEffect(() => {
    if (!open) {
      clearExitTimers();
      setExitStep("none");
      restoreTheme();
      return;
    }

    setIndex(0);
    setDirection(1);
    setBeatProgress(0);
    elapsedRef.current = 0;
    lastTickRef.current = 0;
    beatCompletedRef.current = false;
    setIsHoverPaused(false);
    setIsTouchPaused(false);
    setInteractionPausedUntil(0);
    setHasUserInteractedBeat4(false);
    setExitStep("none");

    if (recordingMode) {
      setEntranceSettled(false);
      // Deterministic clean initial state for recording
      dispatch(
        setPreviewAppearance({
          theme: "dark",
          surfacePalette: "charcoal",
          accentColor: "mint"
        })
      );
      const entranceTimer = window.setTimeout(() => {
        setEntranceSettled(true);
      }, WHATS_NEW_TIMING.recordingEntranceMs);
      return () => window.clearTimeout(entranceTimer);
    }

    setEntranceSettled(true);
    return undefined;
  }, [clearExitTimers, dispatch, open, recordingMode, restoreTheme]);

  // Restore original theme when leaving modal on unmount
  useEffect(() => {
    return () => {
      clearExitTimers();
      restoreTheme();
    };
  }, [clearExitTimers, restoreTheme]);

  const pauseForManualInteraction = useCallback(() => {
    if (recordingMode) return;
    setInteractionPausedUntil(Date.now() + WHATS_NEW_TIMING.resumeAfterInteractionMs);
  }, [recordingMode]);

  const goTo = useCallback(
    (nextIndex: number, isManual = true) => {
      if (isExiting) return;
      const clamped = Math.max(0, Math.min(total - 1, nextIndex));
      if (clamped === index) return;
      setDirection(clamped > index ? 1 : -1);
      setIndex(clamped);
      elapsedRef.current = 0;
      lastTickRef.current = 0;
      beatCompletedRef.current = false;
      setBeatProgress(0);

      // Keep Beats 2 and 3 in crisp signature palette unless user is customizing Beat 4
      if (clamped === 1 || clamped === 2) {
        if (recordingMode) {
          dispatch(
            setPreviewAppearance({
              theme: "dark",
              surfacePalette: "charcoal",
              accentColor: "mint"
            })
          );
        } else {
          dispatch(setPreviewAppearance(null));
        }
      }

      if (isManual) {
        pauseForManualInteraction();
      }
    },
    [dispatch, index, isExiting, pauseForManualInteraction, recordingMode, total]
  );

  const goNext = useCallback(
    (isManual = true) => {
      if (isExiting) return;
      if (isLast) {
        handleExploringExit();
        return;
      }
      goTo(index + 1, isManual);
    },
    [goTo, handleExploringExit, index, isLast, isExiting]
  );

  const goPrev = useCallback(
    (isManual = true) => {
      if (isFirst || isExiting) return;
      goTo(index - 1, isManual);
    },
    [goTo, index, isFirst, isExiting]
  );

  // Smooth rAF progress synchronization (interactive: 4.5s + pauses; recording: exact 4.0s)
  useEffect(() => {
    if (!open || !entranceSettled || isExiting) {
      if (progressRafRef.current !== null) {
        window.cancelAnimationFrame(progressRafRef.current);
        progressRafRef.current = null;
      }
      return;
    }

    // In interactive mode, hold steady once Beat 4 completes so user can freely explore themes
    if (!recordingMode && isLast && beatCompletedRef.current) {
      return;
    }

    lastTickRef.current = performance.now();

    const stepFrame = (now: number) => {
      const dt = Math.max(0, now - lastTickRef.current);
      lastTickRef.current = now;

      const isPaused =
        !recordingMode &&
        (isHoverPaused ||
          isTouchPaused ||
          Date.now() < interactionPausedUntil ||
          (isLast && hasUserInteractedBeat4));

      if (!isPaused) {
        elapsedRef.current += dt;
        const ratio = Math.min(1, elapsedRef.current / beatDurationMs);
        setBeatProgress(ratio);

        if (ratio >= 1) {
          beatCompletedRef.current = true;
          if (isLast) {
            if (recordingMode) {
              handleExploringExit();
            }
            return;
          }
          goTo(index + 1, false);
          return;
        }
      }

      progressRafRef.current = window.requestAnimationFrame(stepFrame);
    };

    progressRafRef.current = window.requestAnimationFrame(stepFrame);
    return () => {
      if (progressRafRef.current !== null) {
        window.cancelAnimationFrame(progressRafRef.current);
        progressRafRef.current = null;
      }
    };
  }, [
    beatDurationMs,
    entranceSettled,
    goTo,
    handleExploringExit,
    hasUserInteractedBeat4,
    index,
    interactionPausedUntil,
    isExiting,
    isHoverPaused,
    isLast,
    isTouchPaused,
    open,
    recordingMode
  ]);

  // Keyboard navigation
  useEffect(() => {
    if (!open || isExiting || recordingMode) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "ArrowRight") {
        event.preventDefault();
        goNext(true);
      } else if (event.key === "ArrowLeft") {
        event.preventDefault();
        goPrev(true);
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [goNext, goPrev, isExiting, open, recordingMode]);

  const handleTouchStart = (event: TouchEvent<HTMLDivElement>) => {
    if (!recordingMode) setIsTouchPaused(true);
    touchStartX.current = event.changedTouches[0]?.clientX ?? null;
  };

  const handleTouchEnd = (event: TouchEvent<HTMLDivElement>) => {
    if (!recordingMode) setIsTouchPaused(false);
    if (touchStartX.current === null || recordingMode) return;
    const endX = event.changedTouches[0]?.clientX ?? touchStartX.current;
    const delta = endX - touchStartX.current;
    touchStartX.current = null;
    if (Math.abs(delta) < 48) return;
    if (delta < 0) goNext(true);
    else goPrev(true);
  };

  const handleAutoPreviewAppearance = useCallback(
    (patch: PreviewAppearancePatch) => {
      dispatch(
        setPreviewAppearance({
          ...(recordingMode ? { theme: "dark" } : {}),
          ...(previewAppearanceRef.current ?? {}),
          ...patch
        })
      );
    },
    [dispatch, recordingMode]
  );

  const handleInteractivePreviewAppearance = useCallback(
    (patch: PreviewAppearancePatch) => {
      setHasUserInteractedBeat4(true);
      pauseForManualInteraction();
      dispatch(
        setPreviewAppearance({
          ...(recordingMode ? { theme: "dark" } : {}),
          ...(previewAppearanceRef.current ?? {}),
          ...patch
        })
      );
    },
    [dispatch, pauseForManualInteraction, recordingMode]
  );

  const handleOpenFeature = () => {
    if (recordingMode || isExiting) return;
    const target = activeCard.ctaTo;
    restoreTheme();
    onClose();
    navigate(target);
  };

  if (typeof document === "undefined") return null;

  const isCardExiting =
    exitStep === "exploring-card" ||
    exitStep === "exploring-backdrop" ||
    exitStep === "instant";
  const isBackdropExiting =
    exitStep === "exploring-backdrop" || exitStep === "instant";

  return createPortal(
    <AnimatePresence>
      {open ? (
        <motion.div
          key="whats-new-spotlight-root"
          data-recording-mode={recordingMode ? "true" : undefined}
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: reducedMotion ? 0.08 : 0.16 }}
          className="fixed inset-0 z-[85] flex items-center justify-center overflow-hidden p-3 sm:p-6"
          role="dialog"
          aria-modal="true"
          aria-label="What's new in Upwrite"
        >
          {/* Softly blurred app backdrop — real Upwrite stays recognizable behind it */}
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: isBackdropExiting ? 0 : 1 }}
            transition={{
              duration:
                exitStep === "instant"
                  ? WHATS_NEW_TIMING.quickDismissMs / 1000
                  : exitStep === "exploring-backdrop"
                    ? WHATS_NEW_TIMING.recordingBackdropExitMs / 1000
                    : recordingMode
                      ? WHATS_NEW_TIMING.recordingEntranceMs / 1000
                      : WHATS_NEW_TIMING.mediumSec,
              ease: MOTION_EASE.out
            }}
            onClick={recordingMode ? undefined : handleInstantDismiss}
            aria-hidden="true"
            className={cn(
              "absolute inset-0 bg-black/28 backdrop-blur-[10px] dark:bg-black/38",
              isBackdropExiting && "pointer-events-none"
            )}
          />

          {/* Fixed-geometry responsive scaling wrapper */}
          <motion.div
            ref={assignCardRefs}
            tabIndex={-1}
            initial={
              reducedMotion
                ? { opacity: 0 }
                : { opacity: 0, scale: 0.96, y: 12 }
            }
            animate={
              isCardExiting
                ? exitStep === "instant"
                  ? { opacity: 0, scale: reducedMotion ? 1 : 0.985 }
                  : {
                      opacity: 0,
                      scale: reducedMotion ? 1 : 0.96,
                      x: shrinkTargetOffset.x,
                      y: shrinkTargetOffset.y
                    }
                : { opacity: 1, scale: 1, x: 0, y: 0 }
            }
            transition={{
              duration:
                exitStep === "instant"
                  ? WHATS_NEW_TIMING.quickDismissMs / 1000
                  : exitStep === "exploring-card" || exitStep === "exploring-backdrop"
                    ? WHATS_NEW_TIMING.recordingCardExitMs / 1000
                    : recordingMode
                      ? WHATS_NEW_TIMING.recordingEntranceMs / 1000
                      : WHATS_NEW_TIMING.mediumSec,
              ease: MOTION_EASE.out
            }}
            onMouseEnter={() => {
              if (!recordingMode) setIsHoverPaused(true);
            }}
            onMouseLeave={() => {
              if (!recordingMode) setIsHoverPaused(false);
            }}
            onTouchStart={handleTouchStart}
            onTouchEnd={handleTouchEnd}
            className={cn(
              "relative z-10 w-full max-w-[548px] outline-none"
            )}
          >
            {/* Outer Fixed-Height Card Shell */}
            <div
              className="whats-new-shell glass-dialog-surface relative flex h-[min(680px,calc(100dvh-24px))] max-h-[calc(100dvh-24px)] w-full flex-col overflow-hidden rounded-[22px] border border-[var(--border-subtle)] bg-[var(--bg-surface-elevated)] text-[var(--text-primary)] shadow-elevated"
              style={{
                minHeight: "min(500px, calc(100dvh - 24px))",
                boxShadow:
                  "inset 0 1px 0 color-mix(in srgb, var(--text-primary) 12%, transparent), 0 22px 58px -24px rgba(0, 0, 0, 0.58), 0 0 32px -18px color-mix(in srgb, var(--accent-primary) 20%, transparent)"
              }}
            >
              {/* Upper Stage: Fixed Height Across All 4 Beats */}
              <div className="relative h-1/2 min-h-0 w-full shrink-0 border-b border-[var(--border-subtle)]">
                {/* Top Segmented Progress Bars & Chrome */}
                <div className="pointer-events-none absolute inset-x-0 top-0 z-20 flex flex-col gap-2.5 bg-gradient-to-b from-black/35 via-black/10 to-transparent px-4 pt-3.5 pb-5 sm:px-5">
                  <div
                    className="pointer-events-auto grid grid-cols-4 gap-1.5"
                    role="tablist"
                    aria-label="Release highlights"
                  >
                    {RELEASE_UPDATE_CARDS.map((card, cardIdx) => {
                      const active = cardIdx === index;
                      const completed = cardIdx < index;
                      const fillRatio = completed ? 1 : active ? beatProgress : 0;
                      return (
                        <button
                          key={card.id}
                          type="button"
                          role="tab"
                          aria-selected={active}
                          aria-label={`Highlight ${cardIdx + 1}: ${card.title}`}
                          disabled={recordingMode}
                          onClick={() => goTo(cardIdx, true)}
                          className="relative h-1.5 overflow-hidden rounded-full bg-white/20 transition-colors hover:bg-white/30 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--focus-ring)] disabled:pointer-events-none"
                        >
                          <span
                            className="block h-full w-full origin-left rounded-full"
                            style={{
                              transform: `scaleX(${fillRatio})`,
                              backgroundColor: active
                                ? "var(--accent-primary)"
                                : "rgba(255, 255, 255, 0.78)"
                            }}
                          />
                        </button>
                      );
                    })}
                  </div>

                  <div className="flex items-center justify-between">
                    <span className="whats-new-surface pointer-events-auto inline-flex items-center gap-1.5 rounded-full border border-[var(--border-accent)] bg-[var(--accent-subtle)] px-2.5 py-1 text-[10px] font-semibold uppercase tracking-[0.14em] text-[var(--accent-text)] backdrop-blur-sm">
                      <Sparkles className="h-3 w-3" aria-hidden="true" />
                      What&apos;s New
                    </span>

                    {!recordingMode ? (
                      <button
                        type="button"
                        onClick={handleInstantDismiss}
                        aria-label="Close release highlights"
                        className="pointer-events-auto grid h-7 w-7 place-items-center rounded-full border border-[var(--border-subtle)] bg-[var(--bg-surface)]/80 text-[var(--text-secondary)] backdrop-blur-sm transition-colors duration-150 hover:bg-[var(--bg-interactive-hover)] hover:text-[var(--text-primary)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--focus-ring)]"
                      >
                        <X className="h-3.5 w-3.5" aria-hidden="true" />
                      </button>
                    ) : null}
                  </div>
                </div>

                <WhatsNewMotionStage
                  cardId={activeCard.id}
                  direction={direction}
                  reducedMotion={reducedMotion}
                  recordingMode={recordingMode}
                  activePalette={activePalette}
                  activeAccent={activeAccent}
                  hasUserInteractedBeat4={hasUserInteractedBeat4}
                  onAutoPreviewAppearance={handleAutoPreviewAppearance}
                  onInteractivePreviewAppearance={handleInteractivePreviewAppearance}
                />
              </div>

              {/* Lower Editorial Body: Fixed Height Overlapping Grid Layers (Zero Layout Jump) */}
              <div className="flex h-1/2 min-h-0 flex-col justify-between overflow-hidden p-3 sm:p-4">
                <div className="grid min-h-0 flex-1 overflow-hidden">
                  <AnimatePresence mode="sync" initial={false} custom={direction}>
                    <AnimatedTextLayer
                      key={activeCard.id}
                      direction={direction}
                      reducedMotion={reducedMotion}
                    >
                      <div className="space-y-1.5">
                        <p className="text-[11px] font-semibold uppercase tracking-[0.15em] text-[var(--accent-text)] transition-colors duration-300">
                          {activeCard.eyebrow}
                        </p>

                        <WordMaskHeadline
                          text={activeCard.title}
                          animateWords={activeCard.id === "reading-pulse" && !reducedMotion}
                        />

                        <p className="text-sm leading-relaxed text-[var(--text-secondary)]">
                          {activeCard.description}
                        </p>

                        {activeCard.founderNote ? (
                          <p className="text-[11px] italic text-[var(--text-muted)]">
                            — {activeCard.founderNote}
                          </p>
                        ) : null}
                      </div>

                      <div>
                        <button
                          type="button"
                          onClick={handleOpenFeature}
                          disabled={recordingMode}
                          className="inline-flex items-center gap-1 text-xs font-semibold text-[var(--accent-text)] transition-opacity duration-150 hover:opacity-80 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--focus-ring)] disabled:pointer-events-none"
                        >
                          {activeCard.ctaLabel}
                          <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
                        </button>
                      </div>
                    </AnimatedTextLayer>
                  </AnimatePresence>
                </div>

                {/* Footer Navigation */}
                <div className="mt-2 flex shrink-0 items-center justify-between gap-2 border-t border-[var(--border-subtle)] pt-2">
                  <div className="flex items-center gap-2">
                    {!isFirst ? (
                      <Button
                        type="button"
                        variant="ghost"
                        size="sm"
                        disabled={recordingMode}
                        onClick={() => goPrev(true)}
                        aria-label="Previous highlight"
                        className="h-9 px-2.5 text-[var(--text-secondary)]"
                      >
                        <ChevronLeft className="h-4 w-4" aria-hidden="true" />
                        Back
                      </Button>
                    ) : (
                      <Button
                        type="button"
                        variant="ghost"
                        size="sm"
                        disabled={recordingMode}
                        onClick={handleInstantDismiss}
                        className="h-9 px-2.5 text-[var(--text-muted)] hover:text-[var(--text-primary)]"
                      >
                        Skip
                      </Button>
                    )}
                  </div>

                  <div className="flex items-center gap-3">
                    <span className="text-[11px] font-medium tabular-nums text-[var(--text-muted)]">
                      {index + 1} / {total}
                    </span>

                    <Button
                      type="button"
                      variant="primary"
                      size="sm"
                      disabled={recordingMode}
                      onClick={() => goNext(true)}
                      className="h-8 rounded-full px-3.5 text-xs transition-colors duration-300"
                    >
                      {isLast ? "Start Exploring" : "Next"}
                      {!isLast ? <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" /> : null}
                    </Button>
                  </div>
                </div>
              </div>
            </div>
          </motion.div>
        </motion.div>
      ) : null}
    </AnimatePresence>,
    document.body
  );
}
