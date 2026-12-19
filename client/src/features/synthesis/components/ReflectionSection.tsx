import { useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import { ChevronDown, Globe, Lock, PenLine } from "lucide-react";
import { MOTION_EASE, useReducedMotionPreference } from "../../../motion/system";
import { cn } from "../../../utils/cn";
import type { SynthesisReflectionAnswer } from "../synthesis.types";
import { SYNTHESIS_REFLECTION_PROMPTS } from "../utils/synthesis.utils";
import { AutoGrowTextarea } from "./AutoGrowTextarea";

interface ReflectionSectionProps {
  reflection: string;
  reflectionPublic: boolean;
  reflectionAnswers: SynthesisReflectionAnswer[];
  readOnly?: boolean;
  onChangeReflection: (value: string) => void;
  onChangeReflectionPublic: (value: boolean) => void;
  onChangeAnswer: (promptId: string, question: string, answer: string) => void;
}

export function ReflectionSection({
  reflection,
  reflectionPublic,
  reflectionAnswers,
  readOnly = false,
  onChangeReflection,
  onChangeReflectionPublic,
  onChangeAnswer
}: ReflectionSectionProps) {
  const reducedMotion = useReducedMotionPreference();
  const [showPrompts, setShowPrompts] = useState(
    reflectionAnswers.some((item) => item.answer.trim().length > 0)
  );

  const customPrompts = reflectionAnswers.filter(
    (item) => !SYNTHESIS_REFLECTION_PROMPTS.some((p) => p.id === item.promptId)
  );

  const combinedPrompts = [
    ...customPrompts.map((item) => ({
      id: item.promptId,
      question: item.prompt || item.question || "Reflection prompt",
      hint: "Suggested for this Synthesis from your attached material."
    })),
    ...SYNTHESIS_REFLECTION_PROMPTS
  ];

  const getAnswerValue = (promptId: string) =>
    reflectionAnswers.find((item) => item.promptId === promptId)?.answer ?? "";

  const answeredCount = reflectionAnswers.filter((item) => item.answer.trim().length > 0).length;

  return (
    <section
      id="synthesis-reflection"
      aria-labelledby="reflection-heading"
      className="synthesis-reflection-panel rounded-2xl p-5 sm:p-6"
    >
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div className="space-y-1">
          <div className="flex items-center gap-2 text-[11px] font-semibold uppercase tracking-[0.16em] text-content-accent">
            <PenLine className="h-3.5 w-3.5" aria-hidden="true" />
            Your Understanding
          </div>
          <h2
            id="reflection-heading"
            className="font-editorial text-2xl font-semibold tracking-tight text-content-primary"
          >
            Personal Reflection
          </h2>
          <p className="text-xs leading-relaxed text-content-secondary">
            In your own voice—separate what the sources claim from what you actually believe and can apply.
          </p>
        </div>

        <button
          type="button"
          disabled={readOnly}
          onClick={() => onChangeReflectionPublic(!reflectionPublic)}
          aria-pressed={reflectionPublic}
          className={cn(
            "inline-flex items-center gap-1.5 rounded-full px-3 py-1.5 text-xs font-medium transition-all focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--focus-ring)] disabled:opacity-60",
            reflectionPublic
              ? "synthesis-card-selected text-content-accent"
              : "synthesis-input-clean text-content-secondary hover:text-content-primary"
          )}
        >
          {reflectionPublic ? (
            <>
              <Globe className="h-3.5 w-3.5" aria-hidden="true" />
              Included if published
            </>
          ) : (
            <>
              <Lock className="h-3.5 w-3.5" aria-hidden="true" />
              Private to you
            </>
          )}
        </button>
      </div>

      {/* Borderless auto-growing prose surface directly on the elevated reflection card */}
      <div className="mt-4 border-t border-subtle pt-3.5">
        <label htmlFor="synthesis-main-reflection" className="sr-only">
          Personal reflection summary
        </label>
        <AutoGrowTextarea
          id="synthesis-main-reflection"
          value={reflection}
          disabled={readOnly}
          minRows={2}
          onChange={(event) => onChangeReflection(event.target.value)}
          placeholder="Synthesize your takeaway in your own words: what clicks now, what remains uncertain, and how will you apply this?"
          className="text-[15px] leading-[1.75]"
        />
      </div>

      <div className="mt-3 border-t border-subtle pt-3">
        <button
          type="button"
          onClick={() => setShowPrompts((prev) => !prev)}
          aria-expanded={showPrompts}
          className="group inline-flex items-center gap-2 rounded-lg py-1 text-xs font-medium text-content-secondary transition-colors hover:text-content-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--focus-ring)]"
        >
          <ChevronDown
            className={cn(
              "h-3.5 w-3.5 text-content-muted transition-transform duration-200",
              showPrompts && "rotate-180 text-content-accent"
            )}
            aria-hidden="true"
          />
          <span>Guided reflection prompts</span>
          {answeredCount > 0 || customPrompts.length > 0 ? (
            <span className="rounded-full bg-accent-subtle px-2 py-0.5 text-[10px] font-semibold text-content-accent tabular-nums">
              {answeredCount}/{combinedPrompts.length}
            </span>
          ) : null}
        </button>

        <AnimatePresence initial={false}>
          {showPrompts ? (
            <motion.div
              initial={reducedMotion ? { opacity: 0 } : { opacity: 0, height: 0 }}
              animate={{ opacity: 1, height: "auto" }}
              exit={reducedMotion ? { opacity: 0 } : { opacity: 0, height: 0 }}
              transition={{ duration: reducedMotion ? 0.1 : 0.22, ease: MOTION_EASE.out }}
              className="overflow-hidden"
            >
              <div className="mt-3.5 grid gap-3">
                {combinedPrompts.map((prompt) => {
                  const current = getAnswerValue(prompt.id);
                  return (
                    <div
                      key={prompt.id}
                      className="synthesis-card rounded-xl p-4 focus-within:border-accent"
                    >
                      <label
                        htmlFor={`reflection-prompt-${prompt.id}`}
                        className="block text-[13px] font-medium text-content-primary"
                      >
                        {prompt.question}
                      </label>
                      <p className="mt-0.5 text-xs leading-snug text-content-muted">
                        {prompt.hint}
                      </p>
                      <AutoGrowTextarea
                        id={`reflection-prompt-${prompt.id}`}
                        value={current}
                        disabled={readOnly}
                        minRows={2}
                        onChange={(event) =>
                          onChangeAnswer(prompt.id, prompt.question, event.target.value)
                        }
                        placeholder="Write your reflection in your own words…"
                        className="mt-2.5 text-sm leading-relaxed"
                      />
                    </div>
                  );
                })}
              </div>
            </motion.div>
          ) : null}
        </AnimatePresence>
      </div>
    </section>
  );
}
