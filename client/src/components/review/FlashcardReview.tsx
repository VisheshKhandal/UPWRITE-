import { useEffect, useMemo, useRef, useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import { ArrowLeft, ArrowRight, CheckCircle2, Layers3, LogOut, RotateCcw, Sparkles } from "lucide-react";
import { Link } from "react-router-dom";
import { Button } from "../ui/Button";
import { formatIntervalLabel, nextReview, type ReviewFlashcard, type ReviewRating } from "../../features/flashcards/flashcardsApi";
import { MOTION_EASE, useReducedMotionPreference } from "../../motion/system";
import { cn } from "../../utils/cn";

type SessionStats = Record<ReviewRating, number>;

interface PersistedSession {
  ids: string[];
  index: number;
  reviewed: number;
  startedAt: number;
  stats: SessionStats;
}

const emptyStats: SessionStats = { again: 0, hard: 0, good: 0, easy: 0 };

const storageKey = (ids: string[]) => `upwrite.learn.session.${ids.join(".")}`;

export function shouldIgnoreFlashcardShortcut(target: EventTarget | null, key: string, flipButton: HTMLElement | null): boolean {
  if (!(target instanceof HTMLElement)) return false;
  const tag = target.tagName;
  if (tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT" || target.isContentEditable) {
    return true;
  }
  if ((key === " " || key === "Enter") && flipButton && target !== flipButton) {
    const interactiveAncestor = target.closest("button, a, [role='button']");
    if (interactiveAncestor && interactiveAncestor !== flipButton) {
      return true;
    }
  }
  return false;
}

export function FlashcardReview({
  cards,
  onRate,
  onExit
}: {
  cards: ReviewFlashcard[];
  onRate: (id: string, patch: ReturnType<typeof nextReview>) => Promise<unknown> | void;
  onExit?: () => void;
}) {
  const reducedMotion = useReducedMotionPreference();
  const [sessionCards, setSessionCards] = useState(cards);
  const [requeuedIds, setRequeuedIds] = useState<string[]>([]);
  const [index, setIndex] = useState(0);
  const [flipped, setFlipped] = useState(false);
  const [direction, setDirection] = useState<1 | -1>(1);
  const [isRating, setIsRating] = useState(false);
  const ratingInFlightRef = useRef(false);
  const flipButtonRef = useRef<HTMLButtonElement | null>(null);
  const [reviewed, setReviewed] = useState(0);
  const [stats, setStats] = useState<SessionStats>(emptyStats);
  const [startedAt] = useState(Date.now());
  const [complete, setComplete] = useState(false);
  const [baseIds] = useState(() => cards.map((item) => item._id));
  const [effectiveBaseIds, setEffectiveBaseIds] = useState(baseIds);
  const restoredKeyRef = useRef<string | null>(null);

  useEffect(() => {
    if (!sessionCards.length && cards.length) {
      setSessionCards(cards);
      setEffectiveBaseIds(cards.map((item) => item._id));
    }
  }, [cards, sessionCards.length]);

  const card = sessionCards[index];
  const key = useMemo(() => storageKey(effectiveBaseIds), [effectiveBaseIds]);
  const progressRatio = useMemo(
    () => (sessionCards.length ? Math.min(1, Math.max(0, reviewed / sessionCards.length)) : 0),
    [sessionCards.length, reviewed]
  );
  const minutes = Math.max(1, Math.round((Date.now() - startedAt) / 60000));

  useEffect(() => {
    if (!effectiveBaseIds.length || restoredKeyRef.current === key) return;
    restoredKeyRef.current = key;
    try {
      const saved = window.localStorage.getItem(key);
      if (!saved) return;
      const parsed = JSON.parse(saved) as PersistedSession;
      if (parsed.ids.join(".") !== effectiveBaseIds.join(".")) return;
      setIndex(Math.min(parsed.index, sessionCards.length - 1));
      setReviewed(Math.min(parsed.reviewed, sessionCards.length));
      setStats(parsed.stats ?? emptyStats);
    } catch {
      window.localStorage.removeItem(key);
    }
  }, [effectiveBaseIds, key, sessionCards.length]);

  useEffect(() => {
    if (!effectiveBaseIds.length || !sessionCards.length || complete) return;
    const payload: PersistedSession = {
      ids: effectiveBaseIds,
      index,
      reviewed,
      startedAt,
      stats
    };
    window.localStorage.setItem(key, JSON.stringify(payload));
  }, [complete, effectiveBaseIds, index, key, reviewed, sessionCards.length, startedAt, stats]);

  function move(delta: number) {
    if (ratingInFlightRef.current) return;
    setDirection(delta >= 0 ? 1 : -1);
    setFlipped(false);
    setIndex((current) => Math.min(sessionCards.length - 1, Math.max(0, current + delta)));
  }

  async function rate(rating: ReviewRating) {
    if (!card || ratingInFlightRef.current) return;
    ratingInFlightRef.current = true;
    setIsRating(true);
    try {
      const patch = nextReview(card, rating);
      await onRate(card._id, patch);
      setStats((current) => ({ ...current, [rating]: current[rating] + 1 }));
      setReviewed((count) => count + 1);

      const shouldRequeue = rating === "again" && !requeuedIds.includes(card._id);
      const nextTotalLength = shouldRequeue ? sessionCards.length + 1 : sessionCards.length;

      if (shouldRequeue) {
        setRequeuedIds((current) => [...current, card._id]);
        setSessionCards((current) => [...current, { ...card, ...patch }]);
      }

      if (index === nextTotalLength - 1) {
        window.localStorage.removeItem(key);
        setComplete(true);
        return;
      }

      setDirection(1);
      setFlipped(false);
      setIndex((current) => Math.min(nextTotalLength - 1, current + 1));
    } finally {
      ratingInFlightRef.current = false;
      setIsRating(false);
    }
  }

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (!card || complete || ratingInFlightRef.current) return;
      if (shouldIgnoreFlashcardShortcut(event.target, event.key, flipButtonRef.current)) return;

      if (event.key === "Escape") {
        onExit?.();
        return;
      }
      if (event.key === "ArrowLeft") {
        event.preventDefault();
        move(-1);
        return;
      }
      if (event.key === "ArrowRight") {
        event.preventDefault();
        move(1);
        return;
      }
      if (event.key === " " || event.key === "Enter") {
        event.preventDefault();
        setFlipped((value) => !value);
        return;
      }
      if (!flipped) return;
      if (event.key === "1") void rate("again");
      if (event.key === "2") void rate("hard");
      if (event.key === "3") void rate("good");
      if (event.key === "4") void rate("easy");
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  });

  if (complete) {
    const scheduledAgain = stats.again + stats.hard;
    return (
      <motion.div
        initial={reducedMotion ? { opacity: 0 } : { opacity: 0, y: 12, scale: 0.985 }}
        animate={{ opacity: 1, y: 0, scale: 1 }}
        transition={{ duration: reducedMotion ? 0.1 : 0.24, ease: MOTION_EASE.out }}
        className="glass-panel mx-auto max-w-2xl min-w-0 rounded-2xl p-6 text-center sm:p-8"
      >
        <div className="mx-auto mb-3 grid h-12 w-12 place-items-center rounded-2xl border border-accent/35 bg-accent-subtle text-content-accent shadow-panel">
          <CheckCircle2 className="h-6 w-6" aria-hidden="true" />
        </div>
        <p className="text-xs font-semibold uppercase tracking-[0.16em] text-content-accent">Session complete</p>
        <h2 className="mt-2 text-2xl font-semibold text-content-primary tabular-nums">{reviewed} cards reviewed</h2>
        <p className="mt-2 text-sm text-content-muted">
          {scheduledAgain} cards queued for shorter reinforcement. Good and easy concepts moved further out.
        </p>
        <div className="mt-6 grid grid-cols-2 gap-2.5 sm:grid-cols-4">
          <SummaryStat label="Again" value={stats.again} />
          <SummaryStat label="Hard" value={stats.hard} />
          <SummaryStat label="Good" value={stats.good} />
          <SummaryStat label="Easy" value={stats.easy} />
        </div>
        <p className="mt-4 text-xs text-content-muted tabular-nums">Time spent: {minutes} min</p>
        <div className="mt-6 flex flex-wrap justify-center gap-2">
          {onExit ? (
            <Button variant="secondary" onClick={onExit}>Return to Learn</Button>
          ) : null}
          <Link
            to="/library"
            className="glass-card glass-card-interactive inline-flex h-10 items-center justify-center rounded-xl px-4 text-sm font-medium text-content-primary"
          >
            Library
          </Link>
          <Link
            to="/read"
            className="inline-flex h-10 items-center justify-center rounded-xl bg-accent px-4 text-sm font-medium text-content-on-accent transition-colors hover:bg-accent-hover"
          >
            Read more
          </Link>
        </div>
      </motion.div>
    );
  }

  if (!card) {
    return (
      <div className="glass-card rounded-2xl border border-dashed border-subtle/85 p-8 text-center">
        <div className="mx-auto mb-3 grid h-11 w-11 place-items-center rounded-2xl border border-subtle/80 bg-[color-mix(in_srgb,var(--bg-surface-subtle)_70%,transparent)] text-content-accent">
          <Layers3 className="h-5 w-5" aria-hidden="true" />
        </div>
        <p className="text-lg font-semibold text-content-primary">No cards due right now</p>
        <p className="mx-auto mt-1.5 max-w-md text-sm text-content-muted">
          You&apos;re caught up for today. Generate flashcards from saved articles or create custom cards to expand your queue.
        </p>
        <div className="mt-5 flex flex-wrap justify-center gap-2">
          <Link
            to="/read"
            className="glass-card glass-card-interactive inline-flex h-10 items-center justify-center rounded-xl px-4 text-sm font-medium text-content-primary"
          >
            Find articles
          </Link>
          <Link
            to="/library"
            className="inline-flex h-10 items-center justify-center rounded-xl bg-accent px-4 text-sm font-medium text-content-on-accent transition-colors hover:bg-accent-hover"
          >
            Open Library
          </Link>
        </div>
      </div>
    );
  }

  const cardTopics = (card.topics?.length ? card.topics : card.articleMeta?.tags ?? []).slice(0, 2);

  return (
    <div className="mx-auto w-full max-w-2xl min-w-0 overflow-x-clip">
      {/* Progress Track Header */}
      <div className="mb-3.5 flex items-center justify-between gap-3">
        <div className="min-w-0 flex-1">
          <div className="h-1.5 overflow-hidden rounded-full bg-[color-mix(in_srgb,var(--bg-surface-subtle)_85%,transparent)]">
            <div
              className="h-full w-full origin-left rounded-full bg-accent transition-transform duration-300 ease-out"
              style={{ transform: `scaleX(${progressRatio})` }}
            />
          </div>
          <div className="mt-2 flex items-center justify-between gap-2 text-xs text-content-muted tabular-nums">
            <span>
              {reviewed} reviewed · {Math.max(0, sessionCards.length - reviewed)} remaining
            </span>
            <span>Reps {card.repetitions ?? 0} · EF {(card.easeFactor ?? 2.5).toFixed(2)}</span>
          </div>
        </div>
        {onExit ? (
          <Button variant="ghost" size="sm" onClick={onExit} className="shrink-0">
            <LogOut className="h-4 w-4" aria-hidden="true" />
            Exit
          </Button>
        ) : null}
      </div>

      {/* Main Translucent Flashcard Surface */}
      <div className="min-h-80 w-full min-w-0">
        <AnimatePresence mode="wait" initial={false}>
          <motion.div
            key={`${card._id}-${flipped ? "answer" : "question"}`}
            initial={
              reducedMotion
                ? { opacity: 0 }
                : flipped
                  ? { opacity: 0, y: 8, scale: 0.99 }
                  : { opacity: 0, x: direction * 18 }
            }
            animate={{ opacity: 1, x: 0, y: 0, scale: 1 }}
            exit={
              reducedMotion
                ? { opacity: 0 }
                : flipped
                  ? { opacity: 0, y: -6, scale: 0.99 }
                  : { opacity: 0, x: direction * -14 }
            }
            transition={{ duration: reducedMotion ? 0.08 : 0.18, ease: MOTION_EASE.out }}
            className={cn(
              "glass-panel relative flex min-h-80 flex-col overflow-hidden rounded-2xl p-6 transition-[border-color,box-shadow] duration-200",
              flipped
                ? "border-accent/55"
                : "hover:border-accent/40"
            )}
          >
            {flipped ? (
              <div
                aria-hidden="true"
                className="pointer-events-none absolute -top-12 right-0 h-32 w-40 rounded-full bg-[color-mix(in_srgb,var(--accent-primary)_14%,transparent)] blur-2xl"
              />
            ) : null}

            <button
              ref={flipButtonRef}
              type="button"
              onClick={() => setFlipped((value) => !value)}
              aria-label={flipped ? "Show question" : "Reveal answer"}
              aria-pressed={flipped}
              className="relative z-10 flex flex-1 flex-col items-center justify-between rounded-xl text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--focus-ring)]"
            >
              <div className="flex w-full flex-wrap items-center justify-between gap-2 text-xs text-content-muted tabular-nums">
                <div className="flex items-center gap-2">
                  <span
                    className={cn(
                      "inline-flex items-center gap-1.5 rounded-full px-2.5 py-0.5 text-[11px] font-semibold uppercase tracking-[0.12em]",
                      flipped
                        ? "bg-accent-subtle text-content-accent"
                        : "bg-[color-mix(in_srgb,var(--bg-surface-subtle)_80%,transparent)] text-content-secondary"
                    )}
                  >
                    <Sparkles className="h-3 w-3" aria-hidden="true" />
                    {flipped ? "Answer" : "Question"}
                  </span>
                  {cardTopics.map((topic) => (
                    <span
                      key={topic}
                      className="rounded-full border border-accent/25 bg-accent-subtle/60 px-2 py-0.5 text-[11px] font-medium text-content-accent"
                    >
                      #{topic}
                    </span>
                  ))}
                </div>
                <span>Card {index + 1} of {sessionCards.length}</span>
              </div>

              {flipped ? (
                <div className="my-auto max-w-full space-y-3 py-6 text-center">
                  <p className="overflow-wrap-anywhere text-base leading-7 text-content-primary sm:text-lg">
                    {card.back?.trim() || "This card does not have a saved answer yet."}
                  </p>
                  {card.sourceText ? (
                    <p className="mx-auto max-w-lg rounded-xl border border-subtle/70 bg-[color-mix(in_srgb,var(--bg-surface-subtle)_60%,transparent)] px-3.5 py-2 text-xs italic text-content-muted">
                      “{card.sourceText}”
                    </p>
                  ) : null}
                </div>
              ) : (
                <>
                  <p className="my-auto max-w-full overflow-wrap-anywhere py-6 text-center text-lg font-medium leading-8 text-content-primary sm:text-xl">
                    {card.front}
                  </p>
                  <span className="inline-flex items-center gap-1.5 text-xs text-content-muted">
                    Tap card or press
                    <kbd className="rounded border border-subtle bg-surface px-1.5 py-0.5 font-mono text-[10px] text-content-secondary">
                      Space
                    </kbd>
                    to reveal answer
                  </span>
                </>
              )}
            </button>

            <AnimatePresence initial={false}>
              {flipped ? (
                <motion.div
                  initial={reducedMotion ? { opacity: 0 } : { opacity: 0, y: 6 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0 }}
                  transition={{ duration: 0.16, ease: MOTION_EASE.out }}
                  className="relative z-10 mt-4 flex flex-wrap justify-center gap-2 border-t border-subtle/60 pt-4"
                >
                  {(
                    [
                      {
                        keyHint: "1",
                        rating: "again",
                        label: "Again",
                        className: "border-rose-500/30 bg-rose-500/8 text-rose-600 hover:bg-rose-500/15 dark:text-rose-300",
                        variant: "secondary"
                      },
                      {
                        keyHint: "2",
                        rating: "hard",
                        label: "Hard",
                        className: "border-amber-500/30 bg-amber-500/8 text-amber-700 hover:bg-amber-500/15 dark:text-amber-300",
                        variant: "secondary"
                      },
                      {
                        keyHint: "3",
                        rating: "good",
                        label: "Good",
                        className: "px-4 shadow-soft",
                        variant: "primary"
                      },
                      {
                        keyHint: "4",
                        rating: "easy",
                        label: "Easy",
                        className: "border-accent/35 bg-accent-subtle/80 text-content-accent hover:bg-accent/15",
                        variant: "secondary"
                      }
                    ] as const
                  ).map((option) => {
                    const previewInterval = formatIntervalLabel(nextReview(card, option.rating).interval);
                    return (
                      <Button
                        key={option.rating}
                        size="sm"
                        variant={option.variant === "secondary" ? "secondary" : undefined}
                        disabled={isRating}
                        className={cn("h-9 rounded-xl", option.className)}
                        onClick={() => void rate(option.rating)}
                      >
                        <kbd
                          className={cn(
                            "rounded px-1.5 py-0.5 font-mono text-[10px]",
                            option.variant === "primary"
                              ? "bg-white/20 text-white dark:bg-black/20 dark:text-ink-950"
                              : "bg-[color-mix(in_srgb,var(--bg-surface-subtle)_85%,transparent)] text-content-muted"
                          )}
                        >
                          {option.keyHint}
                        </kbd>
                        <span>{option.label}</span>
                        <span className="opacity-75">· {previewInterval}</span>
                      </Button>
                    );
                  })}
                </motion.div>
              ) : null}
            </AnimatePresence>
          </motion.div>
        </AnimatePresence>
      </div>

      {/* Bottom Deck Controls */}
      <div className="mt-4 flex items-center justify-between gap-3">
        <Button
          variant="secondary"
          size="icon"
          className="glass-card glass-card-interactive h-9 w-9 rounded-xl"
          onClick={() => move(-1)}
          disabled={index === 0 || isRating}
          aria-label="Previous card"
        >
          <ArrowLeft className="h-4 w-4" aria-hidden="true" />
        </Button>
        <span className="inline-flex min-w-0 items-center gap-2 text-center text-xs text-content-muted">
          <RotateCcw className="h-3.5 w-3.5 shrink-0 text-content-accent" aria-hidden="true" />
          SM-2 adapts next review date from your rating
        </span>
        <Button
          variant="secondary"
          size="icon"
          className="glass-card glass-card-interactive h-9 w-9 rounded-xl"
          onClick={() => move(1)}
          disabled={index === sessionCards.length - 1 || isRating}
          aria-label="Next card"
        >
          <ArrowRight className="h-4 w-4" aria-hidden="true" />
        </Button>
      </div>
    </div>
  );
}

function SummaryStat({ label, value }: { label: string; value: number }) {
  return (
    <div className="glass-card rounded-xl px-3 py-2.5">
      <p className="text-lg font-semibold text-content-primary tabular-nums">{value}</p>
      <p className="text-xs text-content-muted">{label}</p>
    </div>
  );
}
