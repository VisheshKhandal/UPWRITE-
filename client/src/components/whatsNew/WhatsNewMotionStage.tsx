import { useEffect, useState } from "react";
import { AnimatePresence, motion, useIsPresent } from "framer-motion";
import {
  BookOpen,
  Check,
  Download,
  Highlighter,
  Layers3,
  Link2,
  Quote,
  Sparkles,
  StickyNote
} from "lucide-react";
import type { PreviewAppearancePatch } from "../../features/ui/uiSlice";
import {
  BEAT_FOUR_AUTO_DEMO_PRESET,
  BEAT_ONE_PALETTE_SEQUENCE,
  WHATS_NEW_TIMING,
  type ReleaseCardId
} from "../../features/whatsNew/releaseUpdates";
import { MOTION_EASE, MOTION_SPRING } from "../../motion/system";
import type { AccentColor, SurfacePalette } from "../../types/models";
import {
  ACCENT_COLOR_OPTIONS,
  SURFACE_PALETTE_OPTIONS
} from "../../utils/appearance";
import { cn } from "../../utils/cn";

interface WhatsNewMotionStageProps {
  cardId: ReleaseCardId;
  direction: 1 | -1;
  reducedMotion: boolean;
  recordingMode: boolean;
  activePalette: SurfacePalette;
  activeAccent: AccentColor;
  hasUserInteractedBeat4: boolean;
  onAutoPreviewAppearance: (patch: PreviewAppearancePatch) => void;
  onInteractivePreviewAppearance: (patch: PreviewAppearancePatch) => void;
}

const GLOW_POSITIONS: Record<ReleaseCardId, { x: string; y: string; scale: number }> = {
  "reading-pulse": { x: "-12%", y: "-14%", scale: 1.05 },
  synthesis: { x: "0%", y: "-4%", scale: 1.15 },
  "reader-learn": { x: "-10%", y: "10%", scale: 1.0 },
  "portfolio-pwa": { x: "14%", y: "-10%", scale: 1.1 }
};

function UiThemesStage({
  reducedMotion,
  recordingMode,
  activePalette,
  onAutoPreviewAppearance
}: {
  reducedMotion: boolean;
  recordingMode: boolean;
  activePalette: SurfacePalette;
  onAutoPreviewAppearance: (patch: PreviewAppearancePatch) => void;
}) {
  const [step, setStep] = useState(0);

  useEffect(() => {
    setStep(0);
    onAutoPreviewAppearance({
      surfacePalette: BEAT_ONE_PALETTE_SEQUENCE[0]!.surfacePalette,
      accentColor: BEAT_ONE_PALETTE_SEQUENCE[0]!.accentColor
    });
    if (reducedMotion) return;

    const intervalMs = recordingMode ? 1000 : 1125;
    const timers: number[] = [];
    for (let idx = 1; idx < BEAT_ONE_PALETTE_SEQUENCE.length; idx += 1) {
      timers.push(
        window.setTimeout(() => {
          const preset = BEAT_ONE_PALETTE_SEQUENCE[idx]!;
          setStep(idx);
          onAutoPreviewAppearance({
            surfacePalette: preset.surfacePalette,
            accentColor: preset.accentColor
          });
        }, idx * intervalMs)
      );
    }

    if (!recordingMode) {
      const cycle = window.setInterval(() => {
        setStep((prev) => {
          const next = (prev + 1) % BEAT_ONE_PALETTE_SEQUENCE.length;
          const preset = BEAT_ONE_PALETTE_SEQUENCE[next]!;
          onAutoPreviewAppearance({
            surfacePalette: preset.surfacePalette,
            accentColor: preset.accentColor
          });
          return next;
        });
      }, intervalMs * BEAT_ONE_PALETTE_SEQUENCE.length);
      return () => {
        timers.forEach((id) => window.clearTimeout(id));
        window.clearInterval(cycle);
      };
    }

    return () => {
      timers.forEach((id) => window.clearTimeout(id));
    };
  }, [onAutoPreviewAppearance, recordingMode, reducedMotion]);

  const showReader = step >= 2;

  return (
    <div className="relative flex h-full w-full flex-col items-center justify-end px-4 pb-4 pt-12 sm:px-6 sm:pb-5">
      {/* Live Palette Strip */}
      <div className="mb-2.5 flex flex-wrap items-center justify-center gap-1.5">
        {BEAT_ONE_PALETTE_SEQUENCE.map((preset) => {
          const active = activePalette === preset.surfacePalette;
          return (
            <div
              key={preset.surfacePalette}
              className={cn(
                "whats-new-surface relative inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-[10px] font-medium transition-colors duration-300",
                active
                  ? "border-[var(--border-accent)] bg-[var(--accent-subtle)] text-[var(--accent-text)]"
                  : "border-[var(--border-subtle)] bg-[var(--bg-surface-elevated)] text-[var(--text-muted)]"
              )}
            >
              <span
                className="h-2 w-2 rounded-full"
                style={{
                  backgroundColor:
                    ACCENT_COLOR_OPTIONS.find((a) => a.id === preset.accentColor)?.darkHex ??
                    "var(--accent-primary)"
                }}
              />
              <span>{preset.label}</span>
            </div>
          );
        })}
      </div>

      {/* Miniature Real Upwrite Workspace Window */}
      <div className="whats-new-surface w-full max-w-[392px] overflow-hidden rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] shadow-soft">
        <div className="flex items-center justify-between border-b border-[var(--border-subtle)] bg-[var(--bg-surface-subtle)] px-3.5 py-2">
          <div className="flex items-center gap-2">
            <span className="h-2 w-2 rounded-full bg-[var(--accent-primary)]" />
            <span className="text-[11px] font-semibold text-[var(--text-primary)]">
              {showReader ? "Reader · Focus" : "Today · Reading Stream"}
            </span>
          </div>
          <span className="text-[10px] font-medium text-[var(--accent-text)]">
            {BEAT_ONE_PALETTE_SEQUENCE[step]?.label ?? "Botanical Charcoal"}
          </span>
        </div>

        {/* Continuous subtle reading progress sweep */}
        <div className="h-0.5 w-full bg-[var(--border-subtle)]">
          <motion.div
            className="h-full origin-left bg-[var(--accent-primary)]"
            initial={{ scaleX: 0.15 }}
            animate={{ scaleX: showReader ? 0.82 : 0.42 }}
            transition={{ duration: reducedMotion ? 0.15 : 0.6, ease: MOTION_EASE.out }}
          />
        </div>

        <div className="grid h-[116px] overflow-hidden p-3.5">
          <AnimatePresence mode="sync" initial={false}>
            {!showReader ? (
              <motion.div
                key="mini-today"
                initial={reducedMotion ? { opacity: 0 } : { opacity: 0, y: 8 }}
                animate={{ opacity: 1, y: 0 }}
                exit={reducedMotion ? { opacity: 0 } : { opacity: 0, y: -8 }}
                transition={{
                  duration: reducedMotion ? WHATS_NEW_TIMING.fastSec : WHATS_NEW_TIMING.mediumSec,
                  ease: MOTION_EASE.out
                }}
                className="col-start-1 row-start-1 flex flex-col justify-between"
              >
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0 space-y-1">
                    <span className="inline-block rounded-full bg-[var(--accent-subtle)] px-2 py-0.5 text-[9px] font-semibold uppercase tracking-wider text-[var(--accent-text)]">
                      Featured Essay
                    </span>
                    <p className="font-editorial truncate text-sm font-semibold text-[var(--text-primary)]">
                      Designing Reading Flows That Respect Attention
                    </p>
                    <p className="line-clamp-1 text-[11px] text-[var(--text-secondary)]">
                      Calm spacing and clear typography keep ideas readable for hours.
                    </p>
                  </div>
                </div>
                <div className="flex items-center justify-between pt-2 text-[10px] text-[var(--text-muted)]">
                  <span>Elena Vance · 6 min read</span>
                  <span className="font-medium text-[var(--accent-text)]">Open Reader →</span>
                </div>
              </motion.div>
            ) : (
              <motion.div
                key="mini-reader"
                initial={reducedMotion ? { opacity: 0 } : { opacity: 0, y: 8 }}
                animate={{ opacity: 1, y: 0 }}
                exit={reducedMotion ? { opacity: 0 } : { opacity: 0, y: -8 }}
                transition={{
                  duration: reducedMotion ? WHATS_NEW_TIMING.fastSec : WHATS_NEW_TIMING.mediumSec,
                  ease: MOTION_EASE.out
                }}
                className="col-start-1 row-start-1 flex flex-col justify-between"
              >
                <div className="space-y-1.5">
                  <p className="font-editorial text-sm font-semibold text-[var(--text-primary)]">
                    Designing Reading Flows That Respect Attention
                  </p>
                  <p className="text-[11px] leading-relaxed text-[var(--text-secondary)]">
                    When you pause to isolate a{" "}
                    <span className="rounded bg-[var(--accent-subtle)] px-1 font-medium text-[var(--accent-text)]">
                      single clear mental model
                    </span>
                    , passive browsing turns into lasting understanding.
                  </p>
                </div>
                <div className="flex items-center justify-between text-[10px] text-[var(--text-muted)]">
                  <span>Aa · Line spacing 1.7</span>
                  <span className="font-medium text-[var(--accent-text)]">Notebook ready</span>
                </div>
              </motion.div>
            )}
          </AnimatePresence>
        </div>
      </div>
    </div>
  );
}

function ReadingPulseStage({ reducedMotion }: { reducedMotion: boolean }) {
  return (
    <div className="relative flex h-full w-full items-end justify-center px-4 pb-4 pt-12 sm:px-6 sm:pb-5">
      {!reducedMotion ? (
        <motion.div aria-hidden="true" className="pointer-events-none absolute inset-x-10 top-14 h-20 rounded-full bg-[var(--accent-primary)]/10 blur-2xl"
          animate={{ opacity: [0.35, 0.7, 0.35], scaleX: [0.92, 1.04, 0.92] }}
          transition={{ duration: 5, repeat: Infinity, ease: "easeInOut" }} />
      ) : null}
      <div className="relative w-full max-w-[404px] space-y-2.5">
        <motion.div
          initial={reducedMotion ? { opacity: 0 } : { opacity: 0, y: 12, scale: 0.98 }}
          animate={{ opacity: 1, y: 0, scale: 1 }}
          transition={{ duration: reducedMotion ? 0.15 : 0.45, ease: MOTION_EASE.out }}
          className="whats-new-surface rounded-2xl border border-[var(--border-accent)] bg-[var(--bg-surface)] p-3.5 shadow-soft">
          <div className="flex items-center justify-between">
            <span className="inline-flex items-center gap-1.5 text-[10px] font-semibold uppercase tracking-wider text-[var(--accent-text)]"><Sparkles className="h-3 w-3" aria-hidden="true" />Your Reading Pulse</span>
            <motion.span className="text-[10px] font-medium text-[var(--text-muted)]" animate={reducedMotion ? undefined : { opacity: [0.65, 1, 0.65] }} transition={{ duration: 3, repeat: Infinity, ease: "easeInOut" }}>Today</motion.span>
          </div>
          <div className="mt-2 flex items-end gap-1.5" aria-hidden="true">
            {[22, 35, 27, 46, 34, 55, 42, 63, 48, 72, 57, 82].map((height, index) => (
              <motion.span key={index} className="flex-1 rounded-full bg-[var(--accent-primary)]/75" style={{ height }}
                initial={reducedMotion ? false : { scaleY: 0.15, opacity: 0.3 }} animate={reducedMotion ? { scaleY: 1, opacity: 0.8 } : { scaleY: [0.82, 1, 0.9], opacity: [0.58, 1, 0.72] }}
                transition={reducedMotion ? { duration: 0 } : { duration: 2.8, delay: 0.18 + index * 0.055, repeat: Infinity, repeatType: "mirror", ease: "easeInOut" }} />
            ))}
          </div>
          <div className="mt-1 flex justify-between text-[9px] text-[var(--text-muted)]"><span>Morning</span><span>Focus building</span><span>Now</span></div>
        </motion.div>
        <motion.div initial={reducedMotion ? { opacity: 0 } : { opacity: 0, x: 14 }} animate={{ opacity: 1, x: 0 }} transition={{ duration: reducedMotion ? 0.15 : 0.38, delay: reducedMotion ? 0 : 0.28, ease: MOTION_EASE.out }}
          className="whats-new-surface flex items-center gap-3 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-3 py-2.5 shadow-panel">
          <div className="grid h-9 w-9 shrink-0 place-items-center rounded-lg bg-[var(--accent-subtle)] text-[var(--accent-text)]"><BookOpen className="h-4 w-4" aria-hidden="true" /></div>
          <div className="min-w-0 flex-1"><p className="text-[9px] font-semibold uppercase tracking-wider text-[var(--text-muted)]">Continue reading</p><p className="truncate text-[11px] font-semibold text-[var(--text-primary)]">The Shape of a Curious Mind</p><div className="mt-1 h-1 overflow-hidden rounded-full bg-[var(--border-subtle)]"><motion.div className="h-full origin-left rounded-full bg-[var(--accent-primary)]" animate={reducedMotion ? { scaleX: 0.62 } : { scaleX: [0.56, 0.68, 0.56] }} transition={{ duration: 4, repeat: Infinity, ease: "easeInOut" }} /></div></div>
          <span className="text-[9px] font-medium text-[var(--accent-text)]">8 min</span>
        </motion.div>
      </div>
    </div>
  );
}

function SynthesisStage({ reducedMotion }: { reducedMotion: boolean }) {
  return (
    <div className="relative flex h-full w-full items-end justify-center px-3 pb-4 pt-12 sm:px-5 sm:pb-5">
      <div className="relative grid w-full max-w-[440px] grid-cols-[122px_54px_1fr] items-center sm:grid-cols-[138px_64px_1fr]">
        {/* Curved Bezier Connector SVG + Continuous Light Shimmer */}
        <svg
          viewBox="0 0 64 128"
          className="pointer-events-none col-start-2 row-start-1 h-[128px] w-full overflow-visible"
          aria-hidden="true"
        >
          <motion.path
            d="M -6 32 C 18 32, 18 64, 32 64"
            fill="none"
            stroke="var(--border-accent)"
            strokeWidth="1.75"
            strokeLinecap="round"
            initial={reducedMotion ? { pathLength: 1 } : { pathLength: 0, opacity: 0.3 }}
            animate={{ pathLength: 1, opacity: 0.9 }}
            transition={{ duration: reducedMotion ? 0.15 : 0.6, delay: reducedMotion ? 0 : 0.15, ease: MOTION_EASE.out }}
          />
          <motion.path
            d="M -6 96 C 18 96, 18 64, 32 64"
            fill="none"
            stroke="var(--border-accent)"
            strokeWidth="1.75"
            strokeLinecap="round"
            initial={reducedMotion ? { pathLength: 1 } : { pathLength: 0, opacity: 0.3 }}
            animate={{ pathLength: 1, opacity: 0.9 }}
            transition={{ duration: reducedMotion ? 0.15 : 0.6, delay: reducedMotion ? 0 : 0.2, ease: MOTION_EASE.out }}
          />
          <motion.path
            d="M 32 64 L 70 64"
            fill="none"
            stroke="var(--accent-primary)"
            strokeWidth="2"
            strokeLinecap="round"
            initial={reducedMotion ? { pathLength: 1 } : { pathLength: 0, opacity: 0.3 }}
            animate={{ pathLength: 1, opacity: 1 }}
            transition={{ duration: reducedMotion ? 0.15 : 0.5, delay: reducedMotion ? 0 : 0.55, ease: MOTION_EASE.out }}
          />

          {/* Continuous faint line shimmer after assembly */}
          {!reducedMotion ? (
            <motion.path
              d="M -6 32 C 18 32, 18 64, 32 64 L 70 64"
              fill="none"
              stroke="var(--accent-text)"
              strokeWidth="2"
              strokeLinecap="round"
              strokeDasharray="10 56"
              animate={{ strokeDashoffset: [66, 0] }}
              transition={{ duration: 2.2, repeat: Infinity, ease: "linear", delay: 0.9 }}
              opacity={0.75}
            />
          ) : null}
        </svg>

        {/* Left: Real Highlight + Margin Note Cards */}
        <div className="col-start-1 row-start-1 flex flex-col gap-2.5">
          <motion.div
            initial={reducedMotion ? { opacity: 0 } : { opacity: 0, x: -16, y: -6 }}
            animate={{ opacity: 1, x: 0, y: 0 }}
            transition={{ duration: reducedMotion ? 0.15 : 0.3, delay: reducedMotion ? 0 : 0.05, ease: MOTION_EASE.out }}
            className="whats-new-surface rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-2.5 shadow-panel"
          >
            <div className="flex items-center gap-1.5 text-[9px] font-semibold uppercase tracking-wider text-[var(--accent-text)]">
              <Highlighter className="h-3 w-3 shrink-0" aria-hidden="true" />
              Highlight
            </div>
            <p className="mt-1 line-clamp-2 text-[10px] leading-snug text-[var(--text-primary)]">
              “Spaced retrieval beats passive rereading.”
            </p>
          </motion.div>

          <motion.div
            initial={reducedMotion ? { opacity: 0 } : { opacity: 0, x: -16, y: 6 }}
            animate={{ opacity: 1, x: 0, y: 0 }}
            transition={{ duration: reducedMotion ? 0.15 : 0.3, delay: reducedMotion ? 0 : 0.11, ease: MOTION_EASE.out }}
            className="whats-new-surface rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-2.5 shadow-panel"
          >
            <div className="flex items-center gap-1.5 text-[9px] font-semibold uppercase tracking-wider text-[var(--text-muted)]">
              <StickyNote className="h-3 w-3 shrink-0 text-[var(--accent-text)]" aria-hidden="true" />
              Margin Note
            </div>
            <p className="mt-1 line-clamp-2 text-[10px] leading-snug text-[var(--text-secondary)]">
              Connect recall loops to weekly writing.
            </p>
          </motion.div>
        </div>

        {/* Center Sparkle Hub with Continuous Gentle Pulse */}
        <div className="relative z-10 col-start-2 row-start-1 flex items-center justify-center">
          {!reducedMotion ? (
            <motion.span
              aria-hidden="true"
              animate={{ scale: [1, 1.38, 1], opacity: [0.45, 0, 0.45] }}
              transition={{ duration: 2.4, repeat: Infinity, ease: "easeInOut" }}
              className="absolute h-10 w-10 rounded-xl border border-[var(--accent-primary)]"
            />
          ) : null}
          <motion.div
            initial={reducedMotion ? { opacity: 0 } : { opacity: 0, scale: 0.7 }}
            animate={{ opacity: 1, scale: 1 }}
            transition={reducedMotion ? { duration: 0.15 } : { ...MOTION_SPRING.indicator, delay: 0.35 }}
            className="whats-new-surface grid h-10 w-10 place-items-center rounded-xl border border-[var(--border-accent)] bg-[var(--accent-subtle)] text-[var(--accent-text)] shadow-soft"
          >
            <Sparkles className="h-4 w-4" aria-hidden="true" />
          </motion.div>
        </div>

        {/* Right: grounded synthesis draft with linked source citations */}
        <motion.div
          initial={reducedMotion ? { opacity: 0 } : { opacity: 0, x: 14, scale: 0.96 }}
          animate={{ opacity: 1, x: 0, scale: 1 }}
          transition={{ duration: reducedMotion ? 0.15 : 0.35, delay: reducedMotion ? 0 : 0.65, ease: MOTION_EASE.out }}
          className="whats-new-surface col-start-3 row-start-1 rounded-2xl border border-[var(--border-accent)] bg-[var(--bg-surface)] p-3 shadow-soft"
        >
          <div className="flex items-center justify-between gap-2">
            <span className="text-[10px] font-semibold uppercase tracking-wider text-[var(--accent-text)]">
              Synthesis Draft
            </span>
            <span className="rounded-full bg-[var(--accent-subtle)] px-2 py-0.5 text-[9px] font-medium text-[var(--accent-text)]">
              2 linked sources
            </span>
          </div>

          <p className="mt-1.5 font-editorial text-xs font-semibold text-[var(--text-primary)]">
            Why Active Recall Compounds
          </p>
          <p className="mt-1 text-[11px] leading-snug text-[var(--text-secondary)]">
            Memory strengthens when retrieval follows focused reading rather than passive review.
          </p>

          <div className="mt-2.5 flex flex-wrap gap-1.5">
            <motion.span
              initial={reducedMotion ? { opacity: 0 } : { opacity: 0, scale: 0.78 }}
              animate={{ opacity: 1, scale: 1 }}
              transition={reducedMotion ? { duration: 0.15 } : { ...MOTION_SPRING.indicator, delay: 0.95 }}
              className="inline-flex items-center gap-1 rounded-full border border-[var(--border-subtle)] bg-[var(--bg-surface-subtle)] px-2 py-0.5 text-[9px] font-medium text-[var(--text-primary)]"
            >
              <Quote className="h-2.5 w-2.5 text-[var(--accent-text)]" aria-hidden="true" />
              [1] Systems Thinking
            </motion.span>
            <motion.span
              initial={reducedMotion ? { opacity: 0 } : { opacity: 0, scale: 0.78 }}
              animate={{ opacity: 1, scale: 1 }}
              transition={reducedMotion ? { duration: 0.15 } : { ...MOTION_SPRING.indicator, delay: 1.05 }}
              className="inline-flex items-center gap-1 rounded-full border border-[var(--border-subtle)] bg-[var(--bg-surface-subtle)] px-2 py-0.5 text-[9px] font-medium text-[var(--text-primary)]"
            >
              <Quote className="h-2.5 w-2.5 text-[var(--accent-text)]" aria-hidden="true" />
              [2] Recall Note
            </motion.span>
          </div>
        </motion.div>
      </div>
    </div>
  );
}

function ReaderLearnStage({ reducedMotion }: { reducedMotion: boolean }) {
  return (
    <div className="relative flex h-full w-full items-end justify-center px-4 pb-4 pt-12 sm:px-6 sm:pb-5">
      <div className="w-full max-w-[404px] space-y-2.5">
        {/* Step 1: Real Reader Excerpt with Sweeping Highlight + "Passage saved" chip */}
        <motion.div animate={reducedMotion ? undefined : { y: [0, -2, 0] }} transition={{ duration: 4.8, repeat: Infinity, ease: "easeInOut" }} className="whats-new-surface rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-3.5 shadow-soft">
          <div className="mb-2 flex items-center justify-between gap-2">
            <span className="inline-flex items-center gap-1.5 text-[10px] font-semibold uppercase tracking-wider text-[var(--accent-text)]">
              <BookOpen className="h-3 w-3" aria-hidden="true" />
              Reader · Deep Reading
            </span>

            <motion.span
              initial={reducedMotion ? { opacity: 0 } : { opacity: 0, y: 6, scale: 0.92 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              transition={{ duration: reducedMotion ? 0.15 : 0.3, delay: reducedMotion ? 0 : 0.9, ease: MOTION_EASE.out }}
              className="inline-flex items-center gap-1 rounded-full border border-[var(--border-accent)] bg-[var(--accent-subtle)] px-2 py-0.5 text-[9px] font-semibold text-[var(--accent-text)]"
            >
              <Check className="h-2.5 w-2.5" aria-hidden="true" />
              Passage saved
            </motion.span>
          </div>

          <p className="text-xs leading-relaxed text-[var(--text-secondary)]">
            Reading passively fills tabs. Pausing to isolate a core idea{" "}
            <span className="relative inline-block px-1 font-medium text-[var(--text-primary)]">
              <motion.span
                aria-hidden="true"
                initial={reducedMotion ? { scaleX: 1 } : { scaleX: 0 }}
                animate={{ scaleX: 1 }}
                transition={{
                  duration: reducedMotion ? 0.15 : 0.7,
                  delay: reducedMotion ? 0 : 0.2,
                  ease: MOTION_EASE.out
                }}
                className="absolute inset-0 origin-left rounded bg-[var(--accent-subtle)] ring-1 ring-[var(--border-accent)]"
              />
              <span className="relative z-10">turns noise into reusable building blocks</span>
            </span>
            .
          </p>
        </motion.div>

        {/* Step 2: Attached Learning Log Source + SM-2 Recall Pill */}
        <motion.div
          initial={reducedMotion ? { opacity: 0 } : { opacity: 0, y: 12 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: reducedMotion ? 0.15 : 0.35, delay: reducedMotion ? 0 : 1.35, ease: MOTION_EASE.out }}
          className="grid gap-2 sm:grid-cols-[1fr_auto]"
        >
          {/* Authentic PostCardSources-style attached Upwrite article source */}
          <div className="whats-new-surface flex items-center justify-between gap-2.5 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-3 py-2 shadow-panel">
            <div className="flex min-w-0 items-center gap-2">
              <Link2 className="h-3.5 w-3.5 shrink-0 text-[var(--accent-text)]" aria-hidden="true" />
              <div className="min-w-0">
                <p className="truncate text-[11px] font-semibold text-[var(--text-primary)]">
                  Learning Log · The Craft of Deep Reading
                </p>
                <p className="truncate text-[9px] text-[var(--text-muted)]">
                  Upwrite article · 5 min read
                </p>
              </div>
            </div>
            <span className="shrink-0 rounded-full bg-[var(--accent-subtle)] px-2 py-0.5 text-[9px] font-semibold text-[var(--accent-text)]">
              Linked source
            </span>
          </div>

          {/* Authentic SM-2 Recall badge with gentle ongoing breathing loop */}
          <motion.div
            animate={
              reducedMotion
                ? undefined
                : { borderColor: ["var(--border-subtle)", "var(--border-accent)", "var(--border-subtle)"] }
            }
            transition={{ duration: 2.6, repeat: Infinity, ease: "easeInOut", delay: 2.0 }}
            className="whats-new-surface flex items-center justify-between gap-2 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-3 py-2 shadow-panel"
          >
            <span className="inline-flex items-center gap-1.5 text-[10px] font-semibold text-[var(--text-primary)]">
              <Layers3 className="h-3.5 w-3.5 text-[var(--accent-text)]" aria-hidden="true" />
              SM-2 Recall
            </span>
            <span className="rounded-md bg-[var(--accent-subtle)] px-1.5 py-0.5 text-[9px] font-semibold text-[var(--accent-text)]">
              Scheduled recall
            </span>
          </motion.div>
        </motion.div>
      </div>
    </div>
  );
}

function PortfolioPwaStage({
  reducedMotion,
  recordingMode,
  activePalette,
  activeAccent,
  hasUserInteractedBeat4,
  onAutoPreviewAppearance,
  onInteractivePreviewAppearance
}: {
  reducedMotion: boolean;
  recordingMode: boolean;
  activePalette: SurfacePalette;
  activeAccent: AccentColor;
  hasUserInteractedBeat4: boolean;
  onAutoPreviewAppearance: (patch: PreviewAppearancePatch) => void;
  onInteractivePreviewAppearance: (patch: PreviewAppearancePatch) => void;
}) {
  const [autoDemoFired, setAutoDemoFired] = useState(false);

  useEffect(() => {
    setAutoDemoFired(false);
    if (reducedMotion || hasUserInteractedBeat4) return;

    const timer = window.setTimeout(() => {
      setAutoDemoFired(true);
      onAutoPreviewAppearance({
        surfacePalette: BEAT_FOUR_AUTO_DEMO_PRESET.surfacePalette,
        accentColor: BEAT_FOUR_AUTO_DEMO_PRESET.accentColor
      });
    }, 1600);

    return () => window.clearTimeout(timer);
  }, [hasUserInteractedBeat4, onAutoPreviewAppearance, recordingMode, reducedMotion]);

  const topics = ["Systems", "Grounded AI", "Design"];

  return (
    <div className="relative flex h-full w-full flex-col items-center justify-end gap-2.5 px-4 pb-3.5 pt-12 sm:px-6 sm:pb-4">
      {/* Real Living Knowledge Portfolio Card + Install App Action */}
      <motion.div animate={reducedMotion ? undefined : { y: [0, -2, 0], rotate: [0, 0.18, 0] }} transition={{ duration: 5.5, repeat: Infinity, ease: "easeInOut" }} className="whats-new-surface w-full max-w-[404px] rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-3 shadow-soft">
        <div className="flex items-center justify-between gap-2">
          <div className="flex min-w-0 items-center gap-2.5">
            <div className="grid h-8 w-8 shrink-0 place-items-center rounded-full bg-[var(--accent-primary)] text-[11px] font-bold text-[var(--text-on-accent)]">
              AM
            </div>
            <div className="min-w-0">
              <p className="truncate text-xs font-semibold text-[var(--text-primary)]">
                Aarav Mehta
              </p>
              <p className="truncate text-[10px] text-[var(--accent-text)]">
                Living Knowledge Portfolio
              </p>
            </div>
          </div>

          {/* Truthful, prominent Install App chip (pulses once cleanly) */}
          <motion.span
            initial={reducedMotion ? false : { scale: 1 }}
            animate={reducedMotion ? undefined : { scale: [1, 1.07, 1] }}
            transition={{ duration: 0.55, delay: 0.45, ease: MOTION_EASE.out }}
            className="inline-flex shrink-0 items-center gap-1.5 rounded-full border border-[var(--border-accent)] bg-[var(--accent-subtle)] px-2.5 py-1 text-[10px] font-semibold text-[var(--accent-text)] shadow-xs"
          >
            <Download className="h-3 w-3" aria-hidden="true" />
            Install App
          </motion.span>
        </div>

        {/* Staggered Topic Chips (40-60ms stagger) */}
        <div className="mt-2 flex flex-wrap gap-1.5">
          {topics.map((topic, idx) => (
            <motion.span
              key={topic}
              initial={reducedMotion ? { opacity: 0 } : { opacity: 0, y: 4 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{
                duration: reducedMotion ? 0.15 : 0.25,
                delay: reducedMotion ? 0 : 0.12 + idx * WHATS_NEW_TIMING.staggerSec,
                ease: MOTION_EASE.out
              }}
              className="rounded-full bg-[var(--accent-subtle)] px-2 py-0.5 text-[9px] font-semibold text-[var(--accent-text)]"
            >
              #{topic}
            </motion.span>
          ))}
        </div>

        {/* Real Portfolio Evidence Rows (Zero grey bars) */}
        <div className="mt-2.5 grid gap-2 sm:grid-cols-2">
          <div className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface-subtle)] p-2">
            <div className="flex items-center gap-1 text-[9px] font-semibold text-[var(--accent-text)]">
              <BookOpen className="h-2.5 w-2.5" aria-hidden="true" />
              Article
            </div>
            <p className="mt-1 truncate text-[11px] font-semibold text-[var(--text-primary)]">
              Notes That Compound
            </p>
            <p className="text-[9px] text-[var(--text-muted)]">5 min read · Published</p>
          </div>

          <div className="rounded-xl border border-[var(--border-accent)] bg-[var(--bg-surface-subtle)] p-2">
            <div className="flex items-center gap-1 text-[9px] font-semibold text-[var(--accent-text)]">
              <Sparkles className="h-2.5 w-2.5" aria-hidden="true" />
              Synthesis
            </div>
            <p className="mt-1 truncate text-[11px] font-semibold text-[var(--text-primary)]">
              Active Recall Loops
            </p>
            <p className="text-[9px] text-[var(--text-muted)]">2 citations · Public</p>
          </div>
        </div>
      </motion.div>

      {/* Live Interactive Palette & Accent Switcher (Ephemeral Preview) */}
      <div
        className="whats-new-surface flex w-full max-w-[404px] flex-wrap items-center justify-between gap-2 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-3 py-2 shadow-panel"
        aria-label="Live theme preview controls"
      >
        <div className="flex items-center gap-1.5">
          {SURFACE_PALETTE_OPTIONS.map((palette) => {
            const selected = activePalette === palette.id;
            return (
              <button
                key={palette.id}
                type="button"
                onClick={() =>
                  onInteractivePreviewAppearance({ surfacePalette: palette.id })
                }
                aria-label={`Preview ${palette.label} palette`}
                aria-pressed={selected}
                title={palette.label}
                className={cn(
                  "relative flex items-center gap-1 rounded-full border px-2 py-0.5 text-[9px] font-medium transition-all duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--focus-ring)]",
                  selected
                    ? "border-[var(--accent-primary)] bg-[var(--accent-subtle)] text-[var(--accent-text)]"
                    : "border-[var(--border-subtle)] bg-[var(--bg-surface-subtle)] text-[var(--text-muted)] hover:text-[var(--text-primary)]"
                )}
              >
                <span
                  className="h-2 w-2 rounded-full border border-white/20"
                  style={{ backgroundColor: palette.dark.canvas }}
                />
                <span className="hidden min-[400px]:inline">
                  {palette.id === "paper"
                    ? "Editorial"
                    : palette.label.split(" ")[1] ?? palette.label}
                </span>
                {selected && autoDemoFired && !hasUserInteractedBeat4 && !reducedMotion ? (
                  <motion.span
                    aria-hidden="true"
                    initial={{ scale: 0.9, opacity: 0.8 }}
                    animate={{ scale: 1.28, opacity: 0 }}
                    transition={{ duration: 0.7 }}
                    className="pointer-events-none absolute inset-0 rounded-full border border-[var(--accent-primary)]"
                  />
                ) : null}
              </button>
            );
          })}
        </div>

        <div className="flex items-center gap-1.5" role="group" aria-label="Preview accent color">
          {ACCENT_COLOR_OPTIONS.map((accent) => {
            const selected = activeAccent === accent.id;
            return (
              <button
                key={accent.id}
                type="button"
                onClick={() =>
                  onInteractivePreviewAppearance({ accentColor: accent.id })
                }
                aria-label={`Preview ${accent.label} accent`}
                aria-pressed={selected}
                title={accent.label}
                className={cn(
                  "grid h-4 w-4 place-items-center rounded-full transition-transform duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--focus-ring)]",
                  selected ? "scale-115 ring-2 ring-[var(--text-primary)] ring-offset-1 ring-offset-[var(--bg-surface)]" : "opacity-80 hover:opacity-100"
                )}
                style={{ backgroundColor: accent.darkHex }}
              />
            );
          })}
        </div>
      </div>
    </div>
  );
}

function StageLayer({
  cardId,
  direction,
  reducedMotion,
  children
}: {
  cardId: ReleaseCardId;
  direction: 1 | -1;
  reducedMotion: boolean;
  children: React.ReactNode;
}) {
  const isPresent = useIsPresent();

  return (
    <motion.div
      custom={direction}
      variants={{
        enter: (dir: 1 | -1) =>
          reducedMotion
            ? { opacity: 0 }
            : { opacity: 0, x: dir * 28, scale: 0.985 },
        center: { opacity: 1, x: 0, scale: 1 },
        exit: (dir: 1 | -1) =>
          reducedMotion
            ? { opacity: 0 }
            : { opacity: 0, x: dir * -28, scale: 0.985 }
      }}
      initial="enter"
      animate="center"
      exit="exit"
      transition={{
        duration: reducedMotion ? WHATS_NEW_TIMING.fastSec : WHATS_NEW_TIMING.mediumSec,
        ease: MOTION_EASE.out
      }}
      aria-hidden={!isPresent}
      inert={!isPresent}
      className={cn(
        "col-start-1 row-start-1 h-full w-full",
        !isPresent && "pointer-events-none"
      )}
    >
      {children}
    </motion.div>
  );
}

export function WhatsNewMotionStage({
  cardId,
  direction,
  reducedMotion,
  recordingMode,
  activePalette,
  activeAccent,
  hasUserInteractedBeat4,
  onAutoPreviewAppearance,
  onInteractivePreviewAppearance
}: WhatsNewMotionStageProps) {
  const glowTarget = GLOW_POSITIONS[cardId];

  return (
    <div
      className="whats-new-surface relative h-full w-full overflow-hidden"
      style={{
        backgroundColor: "color-mix(in srgb, var(--bg-canvas) 92%, var(--accent-primary) 8%)",
        backgroundImage:
          "radial-gradient(color-mix(in srgb, var(--text-muted) 18%, transparent) 1px, transparent 1px)",
        backgroundSize: "18px 18px"
      }}
    >
      {/* Synchronized migrating background glow */}
      <motion.div
        aria-hidden="true"
        animate={{
          x: glowTarget.x,
          y: glowTarget.y,
          scale: glowTarget.scale
        }}
        transition={{
          duration: reducedMotion ? 0 : WHATS_NEW_TIMING.slowSec,
          ease: MOTION_EASE.out
        }}
        className="pointer-events-none absolute inset-0"
        style={{
          background:
            "radial-gradient(circle at 50% 48%, color-mix(in srgb, var(--accent-primary) 26%, transparent), transparent 64%)"
        }}
      />

      {/* Overlapping Grid Transition Layer — zero dead empty stage */}
      <div className="relative z-10 grid h-full w-full">
        <AnimatePresence mode="sync" initial={false} custom={direction}>
          <StageLayer
            key={cardId}
            cardId={cardId}
            direction={direction}
            reducedMotion={reducedMotion}
          >
            {cardId === "reading-pulse" ? <ReadingPulseStage reducedMotion={reducedMotion} /> : null}
            {cardId === "synthesis" ? <SynthesisStage reducedMotion={reducedMotion} /> : null}
            {cardId === "reader-learn" ? <ReaderLearnStage reducedMotion={reducedMotion} /> : null}
            {cardId === "portfolio-pwa" ? (
              <PortfolioPwaStage
                reducedMotion={reducedMotion}
                recordingMode={recordingMode}
                activePalette={activePalette}
                activeAccent={activeAccent}
                hasUserInteractedBeat4={hasUserInteractedBeat4}
                onAutoPreviewAppearance={onAutoPreviewAppearance}
                onInteractivePreviewAppearance={onInteractivePreviewAppearance}
              />
            ) : null}
          </StageLayer>
        </AnimatePresence>
      </div>
    </div>
  );
}
