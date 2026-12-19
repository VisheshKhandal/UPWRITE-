import { useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import {
  ArrowRight,
  BookOpen,
  Brain,
  Highlighter,
  Layers3,
  PenLine,
  Play,
  Repeat2,
  Sparkles
} from "lucide-react";
import { Link } from "react-router-dom";
import { useAppDispatch } from "../../app/hooks";
import { Button } from "../../components/ui/Button";
import { Card } from "../../components/ui/Card";
import { openWhatsNew } from "../../features/ui/uiSlice";
import {
  MOTION_DURATION,
  MOTION_EASE,
  MOTION_SPRING,
  useReducedMotionPreference
} from "../../motion/system";
import { cn } from "../../utils/cn";

const JOURNEY_STAGES = [
  {
    id: "read",
    label: "Read",
    icon: BookOpen,
    headline: "Consume with intention, not endless tabs.",
    body: "Discover thoughtful articles and save what resonates into a calm, distraction-free reader.",
    previewTag: "Reader",
    previewText: "Highlight key passages and capture private margin notes while ideas are fresh."
  },
  {
    id: "understand",
    label: "Understand",
    icon: Highlighter,
    headline: "Turn highlights into clear mental models.",
    body: "Use Upwrite AI and Synthesis to connect concepts across articles, spot tensions, and clarify complex ideas.",
    previewTag: "Synthesis + AI",
    previewText: "Group highlights into themes and draft structured, source-cited insights."
  },
  {
    id: "remember",
    label: "Remember",
    icon: Repeat2,
    headline: "Keep important knowledge from fading.",
    body: "Convert key takeaways into flashcards and revisit them with spaced repetition in Learn Studio.",
    previewTag: "Learn Studio",
    previewText: "Short, focused review sessions reinforce what you actually want to retain."
  },
  {
    id: "create",
    label: "Create",
    icon: PenLine,
    headline: "Publish work grounded in real learning.",
    body: "Transform your notes and syntheses into articles or learning logs that build a credible public record.",
    previewTag: "Publish",
    previewText: "Share finished articles or synthesized insights with verifiable source citations."
  }
] as const;

const CAPABILITIES = [
  {
    icon: BookOpen,
    title: "Focused Reading & Notes",
    description: "Highlight passages, keep private margin notes, and organize sources into collections."
  },
  {
    icon: Sparkles,
    title: "Synthesis & Grounded AI",
    description: "Connect ideas across multiple articles, surface gaps, and draft with source provenance."
  },
  {
    icon: Brain,
    title: "Spaced Recall",
    description: "Turn reading into flashcards and review due cards before knowledge fades."
  },
  {
    icon: Layers3,
    title: "Writing & Public Identity",
    description: "Publish long-form articles, learning logs, and syntheses on your Upwrite profile."
  }
] as const;

export default function AboutPage() {
  const dispatch = useAppDispatch();
  const [activeIndex, setActiveIndex] = useState(0);
  const reducedMotion = useReducedMotionPreference();
  const activeStage = JOURNEY_STAGES[activeIndex];
  const ActiveIcon = activeStage.icon;

  return (
    <div className="app-fluid-page mx-auto w-full max-w-5xl space-y-16 pb-14 pt-4">
      {/* Hero */}
      <motion.section
        initial={reducedMotion ? false : { opacity: 0, y: 12 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: reducedMotion ? 0 : MOTION_DURATION.reveal, ease: MOTION_EASE.out }}
        className="space-y-6"
      >
        <p className="text-xs font-semibold uppercase tracking-[0.2em] text-content-accent">
          About Upwrite
        </p>
        <h1 className="font-editorial max-w-3xl text-4xl font-semibold leading-[1.08] tracking-tight text-content-primary sm:text-5xl">
          Where reading becomes knowledge that compounds.
        </h1>
        <p className="max-w-2xl text-base leading-relaxed text-content-secondary sm:text-lg">
          Knowledge is everywhere, but meaningful learning takes more than consuming feeds. Upwrite
          connects reading, highlights, Synthesis, spaced recall, and writing in one calm workspace.
        </p>
        <div className="flex flex-wrap items-center gap-3 pt-1">
          <Link to="/today">
            <Button className="gap-2 rounded-full">
              Explore Today
              <ArrowRight className="h-4 w-4" aria-hidden="true" />
            </Button>
          </Link>
          <Link to="/intro?replay=1">
            <Button variant="secondary" className="gap-2 rounded-full">
              <Play className="h-3.5 w-3.5" aria-hidden="true" />
              Watch 20s Intro
            </Button>
          </Link>
          <Button
            type="button"
            variant="ghost"
            onClick={() => dispatch(openWhatsNew())}
            className="gap-2 rounded-full border border-subtle"
          >
            <Sparkles className="h-3.5 w-3.5 text-content-accent" aria-hidden="true" />
            What&apos;s New
          </Button>
        </div>
      </motion.section>

      {/* Interactive 4-Stage Learning Loop */}
      <section aria-label="How Upwrite works" className="space-y-5">
        <div className="flex flex-wrap items-end justify-between gap-2">
          <div>
            <p className="text-xs font-semibold uppercase tracking-[0.16em] text-content-accent">
              The Upwrite Loop
            </p>
            <h2 className="font-editorial mt-1 text-2xl font-semibold text-content-primary sm:text-3xl">
              Read. Understand. Remember. Create.
            </h2>
          </div>
        </div>

        <div className="grid gap-5 lg:grid-cols-[0.95fr_1.05fr]">
          <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-4 lg:grid-cols-1">
            {JOURNEY_STAGES.map((stage, idx) => {
              const Icon = stage.icon;
              const isSelected = idx === activeIndex;
              return (
                <button
                  key={stage.id}
                  type="button"
                  onClick={() => setActiveIndex(idx)}
                  aria-pressed={isSelected}
                  className={cn(
                    "relative flex items-center gap-3 rounded-2xl border px-4 py-3 text-left transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--focus-ring)]",
                    isSelected
                      ? "border-accent/50 text-content-primary"
                      : "border-subtle bg-surface-subtle/50 text-content-secondary hover:border-strong hover:text-content-primary"
                  )}
                >
                  {isSelected ? (
                    <motion.span
                      layoutId={reducedMotion ? undefined : "about-stage-pill"}
                      transition={MOTION_SPRING.indicator}
                      aria-hidden="true"
                      className="absolute inset-0 rounded-2xl bg-accent-subtle/40"
                    />
                  ) : null}
                  <Icon
                    className={cn(
                      "relative z-10 h-4 w-4 shrink-0",
                      isSelected ? "text-content-accent" : "text-content-muted"
                    )}
                    aria-hidden="true"
                  />
                  <span className="relative z-10 text-sm font-semibold">{stage.label}</span>
                </button>
              );
            })}
          </div>

          <Card className="flex flex-col justify-between p-6">
            <AnimatePresence mode="wait">
              <motion.div
                key={activeStage.id}
                initial={reducedMotion ? { opacity: 0 } : { opacity: 0, y: 8 }}
                animate={{ opacity: 1, y: 0 }}
                exit={reducedMotion ? { opacity: 0 } : { opacity: 0, y: -6 }}
                transition={{ duration: reducedMotion ? 0.08 : 0.2, ease: MOTION_EASE.out }}
                className="space-y-4"
              >
                <div className="inline-flex items-center gap-2 rounded-full bg-accent-subtle px-3 py-1 text-xs font-semibold text-content-accent">
                  <ActiveIcon className="h-3.5 w-3.5" aria-hidden="true" />
                  {activeStage.previewTag}
                </div>
                <h3 className="font-editorial text-2xl font-semibold text-content-primary">
                  {activeStage.headline}
                </h3>
                <p className="text-sm leading-relaxed text-content-secondary">{activeStage.body}</p>
                <div className="rounded-xl border border-subtle bg-surface-subtle/60 p-3.5 text-xs leading-relaxed text-content-muted">
                  {activeStage.previewText}
                </div>
              </motion.div>
            </AnimatePresence>
          </Card>
        </div>
      </section>

      {/* Core Capabilities */}
      <section aria-label="Core capabilities" className="space-y-5">
        <h2 className="font-editorial text-2xl font-semibold text-content-primary">
          One connected workspace
        </h2>
        <div className="grid gap-4 sm:grid-cols-2">
          {CAPABILITIES.map((item, idx) => {
            const Icon = item.icon;
            return (
              <motion.div
                key={item.title}
                initial={reducedMotion ? false : { opacity: 0, y: 10 }}
                whileInView={{ opacity: 1, y: 0 }}
                viewport={{ once: true, margin: "-40px" }}
                transition={{
                  duration: reducedMotion ? 0 : 0.25,
                  delay: reducedMotion ? 0 : idx * 0.05,
                  ease: MOTION_EASE.out
                }}
              >
                <Card className="h-full space-y-2 p-5">
                  <div className="inline-flex h-9 w-9 items-center justify-center rounded-xl bg-accent-subtle text-content-accent">
                    <Icon className="h-4 w-4" aria-hidden="true" />
                  </div>
                  <h3 className="text-base font-semibold text-content-primary">{item.title}</h3>
                  <p className="text-sm leading-relaxed text-content-secondary">
                    {item.description}
                  </p>
                </Card>
              </motion.div>
            );
          })}
        </div>
      </section>

      {/* Closing CTA */}
      <Card className="flex flex-wrap items-center justify-between gap-4 p-6">
        <div className="space-y-1">
          <h2 className="font-editorial text-xl font-semibold text-content-primary">
            Your knowledge deserves a permanent home.
          </h2>
          <p className="text-sm text-content-secondary">
            Start reading, synthesizing ideas, and publishing what you learn.
          </p>
        </div>
        <div className="flex flex-wrap gap-2.5">
          <Link to="/synthesis">
            <Button variant="secondary" className="rounded-full">
              Open Synthesis
            </Button>
          </Link>
          <Link to="/write">
            <Button className="gap-1.5 rounded-full">
              Start Writing
              <ArrowRight className="h-4 w-4" aria-hidden="true" />
            </Button>
          </Link>
        </div>
      </Card>
    </div>
  );
}
