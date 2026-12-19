import { useEffect, useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import { BrainCircuit, Check, Layers3, Sparkles, Wand2 } from "lucide-react";
import { MOTION_EASE, useReducedMotionPreference } from "../../motion/system";
import { cn } from "../../utils/cn";

export type AiSynthesisMode = "summary" | "flashcards";

interface SynthesisStep {
  headline: string;
  detail: string;
  phaseIndex: number;
}

const SUMMARY_STEPS: SynthesisStep[] = [
  {
    headline: "Reading through your saved article…",
    detail: "Scanning structure, thesis, and key arguments",
    phaseIndex: 0
  },
  {
    headline: "Thinking & connecting core ideas…",
    detail: "Separating signal from supporting examples",
    phaseIndex: 1
  },
  {
    headline: "Distilling key takeaways…",
    detail: "Organizing crisp highlights and structured bullet points",
    phaseIndex: 2
  },
  {
    headline: "Refining clarity & readability…",
    detail: "Tightening explanations so every concept lands fast",
    phaseIndex: 2
  },
  {
    headline: "Finalizing your study summary…",
    detail: "Polishing takeaways ready to copy or save to Notes",
    phaseIndex: 3
  }
];

const FLASHCARD_STEPS: SynthesisStep[] = [
  {
    headline: "Reading article concepts & structure…",
    detail: "Identifying high-yield principles worth remembering",
    phaseIndex: 0
  },
  {
    headline: "Thinking like a study coach…",
    detail: "Picking the best active-recall angles and nuances",
    phaseIndex: 1
  },
  {
    headline: "Designing question & answer pairs…",
    detail: "Framing sharp front prompts and concise back answers",
    phaseIndex: 2
  },
  {
    headline: "Balancing clarity & card scope…",
    detail: "Keeping each card focused on one atomic idea",
    phaseIndex: 2
  },
  {
    headline: "Polishing your flashcard deck…",
    detail: "Preparing cards ready to edit and schedule via SM-2",
    phaseIndex: 3
  }
];

const PIPELINE_PHASES: Record<AiSynthesisMode, string[]> = {
  summary: ["Read", "Think", "Distill", "Finalize"],
  flashcards: ["Scan", "Think", "Design", "Polish"]
};

const STAGE_INTERVAL_MS = 2300;

export function AiSynthesisStage({
  mode,
  subjectTitle
}: {
  mode: AiSynthesisMode;
  subjectTitle?: string;
}) {
  const reducedMotion = useReducedMotionPreference();
  const steps = mode === "flashcards" ? FLASHCARD_STEPS : SUMMARY_STEPS;
  const phases = PIPELINE_PHASES[mode];

  const [stepIndex, setStepIndex] = useState(0);
  const [elapsedSeconds, setElapsedSeconds] = useState(0);

  useEffect(() => {
    setStepIndex(0);
    setElapsedSeconds(0);

    const stepTimer = window.setInterval(() => {
      setStepIndex((current) => (current + 1) % steps.length);
    }, STAGE_INTERVAL_MS);

    const clockTimer = window.setInterval(() => {
      setElapsedSeconds((sec) => sec + 1);
    }, 1000);

    return () => {
      window.clearInterval(stepTimer);
      window.clearInterval(clockTimer);
    };
  }, [mode, steps.length, subjectTitle]);

  const activeStep = steps[stepIndex] ?? steps[0]!;
  const activeDraftIndex = stepIndex % 3;

  return (
    <div className="space-y-4 py-1" role="status" aria-live="polite" aria-busy="true">
      {/* Live AI Thinking Console Card */}
      <div className="ai-processing-surface is-ai-processing glass-panel rounded-2xl p-4 sm:p-5">
        <div className="flex items-start justify-between gap-3">
          <div className="flex min-w-0 items-start gap-3.5">
            <div className="relative flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-accent/40 bg-accent-subtle text-content-accent shadow-panel">
              {!reducedMotion ? (
                <span
                  aria-hidden="true"
                  className="absolute inset-0 animate-ping rounded-xl bg-accent/20"
                  style={{ animationDuration: "2.4s" }}
                />
              ) : null}
              {mode === "flashcards" ? (
                <Wand2 className="relative z-10 h-4 w-4" aria-hidden="true" />
              ) : (
                <BrainCircuit className="relative z-10 h-4 w-4" aria-hidden="true" />
              )}
            </div>

            <div className="min-w-0 flex-1">
              <div className="flex items-center gap-2">
                <span className="inline-flex items-center gap-1 text-[11px] font-semibold uppercase tracking-[0.14em] text-content-accent">
                  <Sparkles className="h-3 w-3" aria-hidden="true" />
                  {mode === "flashcards" ? "AI Deck Builder" : "AI Synthesis"}
                </span>
                <span className="text-[11px] text-content-muted tabular-nums">· {elapsedSeconds}s</span>
              </div>

              <div className="relative mt-1 min-h-[2.75rem]">
                <AnimatePresence mode="wait" initial={false}>
                  <motion.div
                    key={`${mode}-${stepIndex}`}
                    initial={reducedMotion ? { opacity: 0 } : { opacity: 0, y: 6 }}
                    animate={{ opacity: 1, y: 0 }}
                    exit={reducedMotion ? { opacity: 0 } : { opacity: 0, y: -6 }}
                    transition={{ duration: 0.22, ease: MOTION_EASE.out }}
                  >
                    <p className="text-sm font-semibold text-content-primary">{activeStep.headline}</p>
                    <p className="mt-0.5 text-xs text-content-muted">{activeStep.detail}</p>
                  </motion.div>
                </AnimatePresence>
              </div>
            </div>
          </div>
        </div>

        {/* 4-Phase Pipeline Indicator */}
        <div className="mt-4 grid grid-cols-4 gap-1.5 border-t border-subtle/60 pt-3">
          {phases.map((phase, idx) => {
            const done = idx < activeStep.phaseIndex;
            const current = idx === activeStep.phaseIndex;
            return (
              <div key={phase} className="space-y-1.5">
                <div className="h-1 overflow-hidden rounded-full bg-[color-mix(in_srgb,var(--bg-surface-subtle)_85%,transparent)]">
                  <div
                    className={cn(
                      "h-full rounded-full transition-all duration-500 ease-out",
                      done && "w-full bg-accent",
                      current && "w-3/4 bg-accent",
                      !done && !current && "w-0 bg-transparent"
                    )}
                  />
                </div>
                <p
                  className={cn(
                    "inline-flex items-center gap-1 text-[11px] font-medium transition-colors",
                    current
                      ? "text-content-accent"
                      : done
                        ? "text-content-primary"
                        : "text-content-muted opacity-70"
                  )}
                >
                  {done ? <Check className="h-3 w-3 text-content-accent" aria-hidden="true" /> : null}
                  <span>{phase}</span>
                </p>
              </div>
            );
          })}
        </div>
      </div>

      {/* Mode-Specific Interactive Shimmer Preview Canvas */}
      {mode === "flashcards" ? (
        <div className="grid gap-2.5">
          {[0, 1, 2].map((cardIdx) => {
            const isDrafting = cardIdx === activeDraftIndex;
            return (
              <motion.div
                key={cardIdx}
                initial={reducedMotion ? false : { opacity: 0, y: 8 }}
                animate={{ opacity: 1, y: 0 }}
                transition={
                  reducedMotion
                    ? { duration: 0 }
                    : { duration: 0.2, delay: cardIdx * 0.06, ease: MOTION_EASE.out }
                }
                className={cn(
                  "glass-card rounded-xl p-3.5 transition-colors duration-300",
                  isDrafting && "border-accent/45 bg-[color-mix(in_srgb,var(--bg-surface-elevated)_76%,transparent)]"
                )}
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="inline-flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wide text-content-muted">
                    <Layers3 className="h-3 w-3 text-content-accent" aria-hidden="true" />
                    Card 0{cardIdx + 1}
                  </span>
                  <span
                    className={cn(
                      "rounded-full px-2 py-0.5 text-[10px] font-medium transition-colors duration-300",
                      isDrafting
                        ? "bg-accent-subtle text-content-accent"
                        : "bg-[color-mix(in_srgb,var(--bg-surface-subtle)_75%,transparent)] text-content-muted"
                    )}
                  >
                    {isDrafting ? "Drafting Q&A…" : cardIdx < activeDraftIndex ? "Structured" : "Queued"}
                  </span>
                </div>
                <div className="mt-2.5 space-y-2">
                  <div className="ai-shimmer-line h-3.5 w-3/4 rounded-md" />
                  <div className="border-t border-subtle/50 pt-2">
                    <div className="ai-shimmer-line h-2.5 w-full rounded-md" />
                    <div className="ai-shimmer-line mt-1.5 h-2.5 w-5/6 rounded-md" />
                  </div>
                </div>
              </motion.div>
            );
          })}
        </div>
      ) : (
        <div className="glass-card space-y-4 rounded-2xl p-4 sm:p-5">
          <div className="space-y-2">
            <span className="text-[11px] font-semibold uppercase tracking-[0.14em] text-content-muted">
              Executive Overview
            </span>
            <div className="ai-shimmer-line h-3.5 w-full rounded-md" />
            <div className="ai-shimmer-line h-3.5 w-11/12 rounded-md" />
            <div className="ai-shimmer-line h-3.5 w-3/4 rounded-md" />
          </div>

          <div className="space-y-2.5 border-t border-subtle/60 pt-3">
            <span className="text-[11px] font-semibold uppercase tracking-[0.14em] text-content-muted">
              Key Takeaways
            </span>
            {[0.88, 0.76, 0.82].map((ratio, idx) => (
              <div key={idx} className="flex items-center gap-2.5">
                <span className="h-1.5 w-1.5 shrink-0 rounded-full bg-accent/70" aria-hidden="true" />
                <div
                  className="ai-shimmer-line h-3 rounded-md"
                  style={{ width: `${Math.round(ratio * 100)}%` }}
                />
              </div>
            ))}
          </div>

          <div className="rounded-xl border border-accent/25 bg-accent-subtle/40 p-3">
            <div className="ai-shimmer-line h-3 w-4/5 rounded-md" />
          </div>
        </div>
      )}
    </div>
  );
}
