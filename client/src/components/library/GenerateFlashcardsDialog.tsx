import { useEffect, useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import { CheckCircle2, Layers3, Play, Plus, RefreshCcw, Trash2 } from "lucide-react";
import { ModalDialog } from "../../motion/overlays";
import { MOTION_EASE, useReducedMotionPreference } from "../../motion/system";
import { AiSynthesisStage } from "../ai/AiSynthesisStage";
import type { Flashcard } from "../article/FlashcardDeck";
import { Button } from "../ui/Button";

interface GenerateFlashcardsDialogProps {
  open: boolean;
  onClose: () => void;
  title: string;
  isArticle: boolean;
  existingSetCount?: number;
  generating: boolean;
  error: string;
  initialCards: Flashcard[];
  saving: boolean;
  saved: boolean;
  onRegenerate: () => void;
  onSaveCards: (cards: Flashcard[]) => Promise<void>;
  onPractice: () => void;
}

export function GenerateFlashcardsDialog({
  open,
  onClose,
  title,
  isArticle,
  existingSetCount = 0,
  generating,
  error,
  initialCards,
  saving,
  saved,
  onRegenerate,
  onSaveCards,
  onPractice
}: GenerateFlashcardsDialogProps) {
  const reducedMotion = useReducedMotionPreference();
  const [cards, setCards] = useState<Flashcard[]>(initialCards);

  useEffect(() => {
    setCards(initialCards);
  }, [initialCards]);

  const validCards = cards.filter((card) => card.question.trim() && card.answer.trim());

  const updateCard = (index: number, patch: Partial<Flashcard>) => {
    setCards((current) => current.map((item, idx) => (idx === index ? { ...item, ...patch } : item)));
  };

  const removeCard = (index: number) => {
    setCards((current) => current.filter((_, idx) => idx !== index));
  };

  const addBlankCard = () => {
    if (cards.length >= 20) return;
    setCards((current) => [...current, { question: "", answer: "" }]);
  };

  const footer =
    !generating && !error ? (
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap gap-2">
          <Button type="button" size="sm" variant="ghost" disabled={saving} onClick={onRegenerate}>
            <RefreshCcw className="h-3.5 w-3.5" aria-hidden="true" />
            Regenerate
          </Button>
          {!saved && cards.length < 20 ? (
            <Button type="button" size="sm" variant="ghost" onClick={addBlankCard}>
              <Plus className="h-3.5 w-3.5" aria-hidden="true" />
              Add card
            </Button>
          ) : null}
        </div>

        <div className="flex flex-wrap gap-2">
          {!saved ? (
            <Button
              type="button"
              size="sm"
              loading={saving}
              disabled={!validCards.length}
              onClick={() => void onSaveCards(validCards)}
            >
              <Layers3 className="h-3.5 w-3.5" aria-hidden="true" />
              Save {validCards.length} {validCards.length === 1 ? "card" : "cards"} to Library
            </Button>
          ) : (
            <Button type="button" size="sm" onClick={onPractice}>
              <Play className="h-3.5 w-3.5" aria-hidden="true" />
              {isArticle ? "Learn Now" : "Practice in Learn"}
            </Button>
          )}
        </div>
      </div>
    ) : undefined;

  return (
    <ModalDialog
      open={open}
      onClose={onClose}
      eyebrow="AI study deck"
      title="Generate flashcards"
      description={title}
      maxWidthClassName="max-w-2xl"
      footer={footer}
    >
      {existingSetCount > 0 && !generating ? (
        <div className="glass-card mb-3 flex flex-wrap items-center justify-between gap-2 rounded-xl px-3.5 py-2.5 text-xs text-content-secondary">
          <span>This article already has {existingSetCount} cards in your Flashcard Set.</span>
          <button type="button" onClick={onPractice} className="font-medium text-content-accent hover:underline">
            Practice existing set
          </button>
        </div>
      ) : null}

      <AnimatePresence mode="wait" initial={false}>
        {generating ? (
          <motion.div
            key="gen-cards-loading"
            initial={reducedMotion ? { opacity: 0 } : { opacity: 0, y: 6 }}
            animate={{ opacity: 1, y: 0 }}
            exit={reducedMotion ? { opacity: 0 } : { opacity: 0, y: -6 }}
            transition={{ duration: 0.18, ease: MOTION_EASE.out }}
          >
            <AiSynthesisStage mode="flashcards" subjectTitle={title} />
          </motion.div>
        ) : error ? (
          <motion.div
            key="gen-cards-error"
            initial={reducedMotion ? { opacity: 0 } : { opacity: 0, y: 6 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.18, ease: MOTION_EASE.out }}
            className="rounded-xl border border-red-200/80 bg-red-50/70 p-4 text-sm text-red-700 dark:border-red-900/60 dark:bg-red-950/30 dark:text-red-300"
          >
            <p>{error}</p>
            <Button size="sm" variant="secondary" className="mt-3" onClick={onRegenerate}>
              <RefreshCcw className="h-3.5 w-3.5" aria-hidden="true" />
              Try again
            </Button>
          </motion.div>
        ) : cards.length ? (
          <motion.div
            key="gen-cards-ready"
            initial={reducedMotion ? { opacity: 0 } : { opacity: 0, y: 8 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.2, ease: MOTION_EASE.out }}
            className="space-y-3"
          >
            <div className="flex flex-wrap items-center justify-between gap-2 px-0.5 text-xs text-content-muted">
              <span className="inline-flex items-center gap-1.5 font-medium text-content-secondary">
                <CheckCircle2 className="h-3.5 w-3.5 text-content-accent" aria-hidden="true" />
                {validCards.length} flashcards generated · Edit any card before saving
              </span>
              {saved ? (
                <span className="rounded-full border border-accent/30 bg-accent-subtle px-2.5 py-0.5 text-[11px] font-medium text-content-accent">
                  Saved to Library
                </span>
              ) : null}
            </div>

            <AnimatePresence initial={false}>
              {cards.map((card, index) => (
                <motion.div
                  key={index}
                  initial={reducedMotion ? { opacity: 0 } : { opacity: 0, y: 10 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={reducedMotion ? { opacity: 0 } : { opacity: 0, height: 0, marginTop: 0 }}
                  transition={
                    reducedMotion
                      ? { duration: 0 }
                      : { duration: 0.2, delay: Math.min(index * 0.035, 0.2), ease: MOTION_EASE.out }
                  }
                  className="glass-card space-y-2.5 rounded-2xl p-3.5 sm:p-4"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="inline-flex items-center gap-1.5 rounded-full bg-[color-mix(in_srgb,var(--bg-surface-subtle)_80%,transparent)] px-2.5 py-0.5 text-[11px] font-semibold uppercase tracking-wide text-content-secondary tabular-nums">
                      Card {String(index + 1).padStart(2, "0")}
                    </span>
                    <Button
                      type="button"
                      size="sm"
                      variant="ghost"
                      disabled={saved || saving}
                      onClick={() => removeCard(index)}
                      aria-label={`Remove card ${index + 1}`}
                    >
                      <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                    </Button>
                  </div>

                  <div>
                    <span className="mb-1 block text-[11px] font-medium text-content-muted">
                      Front · Question
                    </span>
                    <input
                      aria-label={`Card ${index + 1} question`}
                      value={card.question}
                      onChange={(event) => updateCard(index, { question: event.target.value })}
                      placeholder="Front / Question"
                      maxLength={1000}
                      disabled={saved}
                      className="glass-field h-10 w-full rounded-xl px-3 text-sm font-medium text-content-primary outline-none placeholder:text-content-muted disabled:opacity-60"
                    />
                  </div>

                  <div>
                    <span className="mb-1 block text-[11px] font-medium text-content-muted">
                      Back · Answer
                    </span>
                    <textarea
                      aria-label={`Card ${index + 1} answer`}
                      value={card.answer}
                      onChange={(event) => updateCard(index, { answer: event.target.value })}
                      placeholder="Back / Answer"
                      rows={2}
                      maxLength={3000}
                      disabled={saved}
                      className="glass-field min-h-16 w-full resize-y rounded-xl px-3 py-2 text-sm leading-6 text-content-primary outline-none placeholder:text-content-muted disabled:opacity-60"
                    />
                  </div>
                </motion.div>
              ))}
            </AnimatePresence>
          </motion.div>
        ) : (
          <p key="gen-cards-empty" className="py-4 text-sm text-content-muted">
            No flashcards generated yet.
          </p>
        )}
      </AnimatePresence>
    </ModalDialog>
  );
}
