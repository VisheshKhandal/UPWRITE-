import { useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import { Eye, EyeOff, Folder, Layers3, Pencil, Play, Plus, Trash2 } from "lucide-react";
import type { SavedFlashcardSet } from "../../features/ai/aiApi";
import type { ReviewFlashcard } from "../../features/flashcards/flashcardsApi";
import { MOTION_EASE, MOTION_SPRING, useReducedMotionPreference } from "../../motion/system";
import { cn } from "../../utils/cn";
import { EmptyState } from "../common/EmptyState";
import { Button } from "../ui/Button";

interface LibraryFlashcardsTabProps {
  topics: string[];
  selectedTopic: string;
  onSelectTopic: (topic: string) => void;
  sets: SavedFlashcardSet[];
  cards: ReviewFlashcard[];
  collectionNames: Map<string, string>;
  searchQuery: string;
  isAuthenticated: boolean;
  deletingId: string | null;
  onClearSearch: () => void;
  onCreateCard: () => void;
  onEditCard: (card: ReviewFlashcard) => void;
  onDeleteCard: (card: ReviewFlashcard) => Promise<void>;
  onStudySet: (articleId: string) => void;
  onStudyDue: () => void;
  onFindArticles: () => void;
}

const DIFFICULTY_BADGE: Record<ReviewFlashcard["difficulty"], string> = {
  easy: "bg-emerald-500/12 text-emerald-700 ring-1 ring-emerald-500/20 dark:text-emerald-300",
  medium: "bg-amber-500/12 text-amber-700 ring-1 ring-amber-500/20 dark:text-amber-300",
  hard: "bg-rose-500/12 text-rose-700 ring-1 ring-rose-500/20 dark:text-rose-300"
};

export function LibraryFlashcardsTab({
  topics,
  selectedTopic,
  onSelectTopic,
  sets,
  cards,
  collectionNames,
  searchQuery,
  isAuthenticated,
  deletingId,
  onClearSearch,
  onCreateCard,
  onEditCard,
  onDeleteCard,
  onStudySet,
  onStudyDue,
  onFindArticles
}: LibraryFlashcardsTabProps) {
  const reducedMotion = useReducedMotionPreference();
  const [revealedIds, setRevealedIds] = useState<Set<string>>(() => new Set());
  const now = Date.now();
  const dueCount = cards.filter((card) => new Date(card.dueAt).getTime() <= now).length;

  const toggleReveal = (id: string) => {
    setRevealedIds((current) => {
      const next = new Set(current);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  return (
    <div className="space-y-5">
      <div className="glass-panel flex flex-wrap items-center justify-between gap-3 rounded-2xl p-4 sm:p-5">
        <div>
          <p className="text-sm font-semibold text-content-primary tabular-nums">
            {cards.length} {cards.length === 1 ? "flashcard" : "flashcards"} · {sets.length} article{" "}
            {sets.length === 1 ? "set" : "sets"}
          </p>
          <p className="mt-0.5 text-xs text-content-muted">
            {dueCount ? `${dueCount} due for review right now` : "Create custom cards or edit generated ones."}
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <Button size="sm" variant="secondary" onClick={onStudyDue} disabled={!cards.length}>
            <Play className="h-3.5 w-3.5" aria-hidden="true" />
            Practice ({dueCount || cards.length})
          </Button>
          <Button size="sm" onClick={onCreateCard}>
            <Plus className="h-3.5 w-3.5" aria-hidden="true" />
            Create flashcard
          </Button>
        </div>
      </div>

      {topics.length ? (
        <div className="flex flex-wrap items-center gap-2" role="group" aria-label="Filter flashcards by topic">
          {["all", ...topics].map((topic) => {
            const active = selectedTopic === topic;
            return (
              <button
                key={topic}
                type="button"
                onClick={() => onSelectTopic(topic)}
                className={cn(
                  "relative isolate rounded-full border px-3 py-1 text-xs font-medium transition-colors duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--focus-ring)]",
                  active
                    ? "border-transparent text-content-accent"
                    : "glass-card border-subtle/80 text-content-secondary hover:border-accent/50 hover:text-content-primary"
                )}
              >
                {active ? (
                  <motion.span
                    layoutId={reducedMotion ? undefined : "library-flashcard-topic-pill"}
                    transition={reducedMotion ? { duration: 0 } : MOTION_SPRING.indicator}
                    className="pointer-events-none absolute inset-0 rounded-full border border-accent/45 bg-accent-subtle shadow-panel"
                    aria-hidden="true"
                  />
                ) : null}
                <span className="relative z-10">{topic === "all" ? "All topics" : `#${topic}`}</span>
              </button>
            );
          })}
        </div>
      ) : null}

      {!sets.length && !cards.length ? (
        searchQuery.trim() || selectedTopic !== "all" ? (
          <EmptyState
            title="No flashcards match your filter"
            description="Try a different keyword or topic, or clear your Library filter."
            action={<Button variant="secondary" onClick={onClearSearch}>Clear filters</Button>}
          />
        ) : (
          <EmptyState
            title={isAuthenticated ? "No flashcards stored yet" : "Sign in to build your flashcard deck"}
            description="Create a flashcard manually, or generate flashcards directly from any saved article."
            action={
              <div className="flex flex-wrap justify-center gap-2">
                <Button onClick={onCreateCard}>
                  <Plus className="h-4 w-4" aria-hidden="true" />
                  Create flashcard
                </Button>
                <Button variant="secondary" onClick={onFindArticles}>Find an article</Button>
              </div>
            }
          />
        )
      ) : null}

      {sets.length ? (
        <section className="space-y-3">
          <h3 className="text-xs font-semibold uppercase tracking-[0.16em] text-content-muted">
            Article flashcard sets
          </h3>
          <div className="grid gap-3">
            {sets.map((set, idx) => (
              <motion.div
                key={set._id}
                initial={reducedMotion ? false : { opacity: 0, y: 10 }}
                animate={{ opacity: 1, y: 0 }}
                transition={
                  reducedMotion
                    ? { duration: 0 }
                    : { duration: 0.2, delay: Math.min(idx * 0.035, 0.2), ease: MOTION_EASE.out }
                }
                className="glass-card glass-card-interactive rounded-2xl p-4 sm:p-5"
              >
                <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                  <div className="min-w-0">
                    <p className="inline-flex items-center gap-1.5 text-xs font-medium uppercase tracking-[0.14em] text-content-muted">
                      <Layers3 className="h-3.5 w-3.5 text-content-accent" aria-hidden="true" />
                      Flashcard set
                    </p>
                    <h4 className="mt-1 truncate font-semibold text-content-primary">{set.articleTitle}</h4>
                    <p className="mt-1 text-xs text-content-muted tabular-nums">{set.cards.length} generated cards</p>
                  </div>
                  <Button size="sm" variant="secondary" onClick={() => onStudySet(set.articleId)}>
                    <Play className="h-3.5 w-3.5" aria-hidden="true" />
                    Learn Now
                  </Button>
                </div>
              </motion.div>
            ))}
          </div>
        </section>
      ) : null}

      {cards.length ? (
        <section className="space-y-3">
          <h3 className="text-xs font-semibold uppercase tracking-[0.16em] text-content-muted">
            All flashcards ({cards.length})
          </h3>
          <div className="grid gap-3">
            {cards.map((card, idx) => {
              const revealed = revealedIds.has(card._id);
              const isDue = new Date(card.dueAt).getTime() <= now;
              const collectionLabel = card.collection ? collectionNames.get(card.collection) : undefined;
              const displayTopics = card.topics?.length ? card.topics : card.articleMeta?.tags ?? [];

              return (
                <motion.article
                  key={card._id}
                  initial={reducedMotion ? false : { opacity: 0, y: 10 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={
                    reducedMotion
                      ? { duration: 0 }
                      : { duration: 0.22, delay: Math.min(idx * 0.03, 0.24), ease: MOTION_EASE.out }
                  }
                  className="glass-card glass-card-interactive rounded-2xl p-4 sm:p-5"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <span className={cn("rounded-full px-2.5 py-0.5 font-medium capitalize", DIFFICULTY_BADGE[card.difficulty])}>
                        {card.difficulty}
                      </span>
                      <span
                        className={cn(
                          "rounded-full px-2.5 py-0.5 font-medium",
                          isDue
                            ? "border border-accent/30 bg-accent-subtle text-content-accent"
                            : "bg-[color-mix(in_srgb,var(--bg-surface-subtle)_80%,transparent)] text-content-secondary"
                        )}
                      >
                        {isDue ? "Due now" : `Due ${new Date(card.dueAt).toLocaleDateString()}`}
                      </span>
                      {collectionLabel ? (
                        <span className="inline-flex items-center gap-1 rounded-full bg-[color-mix(in_srgb,var(--bg-surface-subtle)_80%,transparent)] px-2.5 py-0.5 text-content-secondary">
                          <Folder className="h-3 w-3" aria-hidden="true" />
                          {collectionLabel}
                        </span>
                      ) : null}
                      <span className="rounded-full bg-[color-mix(in_srgb,var(--bg-surface-subtle)_80%,transparent)] px-2.5 py-0.5 tabular-nums text-content-muted">
                        Reps {card.repetitions ?? 0} · EF {(card.easeFactor ?? 2.5).toFixed(2)}
                      </span>
                      {displayTopics.slice(0, 3).map((topic) => (
                        <span
                          key={topic}
                          className="rounded-full border border-accent/25 bg-accent-subtle/80 px-2 py-0.5 text-content-accent"
                        >
                          #{topic}
                        </span>
                      ))}
                    </div>
                    {card.articleMeta?.title ? (
                      <span className="max-w-xs truncate text-content-muted">{card.articleMeta.title}</span>
                    ) : null}
                  </div>

                  <h4 className="mt-3 text-base font-semibold leading-snug text-content-primary">{card.front}</h4>

                  <AnimatePresence initial={false}>
                    {revealed ? (
                      <motion.div
                        initial={reducedMotion ? { opacity: 0 } : { opacity: 0, height: 0 }}
                        animate={{ opacity: 1, height: "auto" }}
                        exit={reducedMotion ? { opacity: 0 } : { opacity: 0, height: 0 }}
                        transition={{ duration: 0.18, ease: MOTION_EASE.out }}
                        className="overflow-hidden"
                      >
                        <div className="mt-3 rounded-xl border border-subtle/80 bg-[color-mix(in_srgb,var(--bg-surface-subtle)_68%,transparent)] p-3.5 text-sm leading-6 text-content-primary backdrop-blur-sm">
                          <p className="whitespace-pre-wrap">{card.back}</p>
                          {card.sourceText ? (
                            <p className="mt-2 border-t border-subtle/70 pt-2 text-xs italic text-content-muted">
                              Context: {card.sourceText}
                            </p>
                          ) : null}
                        </div>
                      </motion.div>
                    ) : null}
                  </AnimatePresence>

                  <div className="mt-3.5 flex flex-wrap gap-2">
                    <Button size="sm" variant="ghost" onClick={() => toggleReveal(card._id)}>
                      {revealed ? <EyeOff className="h-3.5 w-3.5" aria-hidden="true" /> : <Eye className="h-3.5 w-3.5" aria-hidden="true" />}
                      {revealed ? "Hide answer" : "Show answer"}
                    </Button>
                    <Button size="sm" variant="ghost" onClick={() => onEditCard(card)}>
                      <Pencil className="h-3.5 w-3.5" aria-hidden="true" />
                      Edit
                    </Button>
                    <Button
                      size="sm"
                      variant="ghost"
                      loading={deletingId === card._id}
                      onClick={() => void onDeleteCard(card)}
                    >
                      <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                      Delete
                    </Button>
                  </div>
                </motion.article>
              );
            })}
          </div>
        </section>
      ) : null}
    </div>
  );
}
