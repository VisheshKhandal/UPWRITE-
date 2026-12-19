import { useEffect, useMemo, useState } from "react";
import { Link, useLocation, useNavigate, useSearchParams } from "react-router-dom";
import { AnimatePresence, motion } from "framer-motion";
import {
  ArrowLeft,
  ArrowUpRight,
  BookOpen,
  ChevronRight,
  FileText,
  FolderOpen,
  Layers3,
  Maximize2,
  Play,
  Plus,
  RotateCcw,
  Sparkles
} from "lucide-react";
import { AuthPrompt } from "../../components/auth/AuthPrompt";
import { GuestAccessBanner } from "../../components/auth/GuestAccessBanner";
import { EmptyState } from "../../components/common/EmptyState";
import { FlashcardFormDialog } from "../../components/flashcards/FlashcardFormDialog";
import { FlashcardReview } from "../../components/review/FlashcardReview";
import { Button } from "../../components/ui/Button";
import { useAppSelector } from "../../app/hooks";
import { useFlashcardSetsQuery, useSaveFlashcardSetMutation } from "../../features/ai/aiApi";
import { useCollectionsQuery } from "../../features/collections/collectionsApi";
import { nextReview, type ReviewFlashcard, useFlashcardsQuery, useUpdateFlashcardMutation } from "../../features/flashcards/flashcardsApi";
import { useReadingProgressQuery } from "../../features/readingProgress/readingProgressApi";
import { useSavedQuery } from "../../features/saved/savedApi";
import { recordArticleActivation } from "../../motion/articleTransition";
import { getLocalRevealTransition, MOTION_EASE, MOTION_SPRING, useReducedMotionPreference } from "../../motion/system";
import { cn } from "../../utils/cn";

export default function ReviewPage() {
  const navigate = useNavigate();
  const location = useLocation();
  const [params, setParams] = useSearchParams();
  const user = useAppSelector((state) => state.auth.user);
  const authInitialized = useAppSelector((state) => state.auth.initialized);
  const reducedMotion = useReducedMotionPreference();
  const localReveal = getLocalRevealTransition(reducedMotion);

  const [authPrompt, setAuthPrompt] = useState<{ open: boolean; message: string; action?: string }>({
    open: false,
    message: "Continue with Upwrite"
  });
  const [syncingArticle, setSyncingArticle] = useState("");
  const [cardModalOpen, setCardModalOpen] = useState(false);

  const sessionMode = params.get("session");
  const sessionArticle = params.get("article") ?? "";
  const sessionTopic = (params.get("topic") ?? "all").trim().toLowerCase() || "all";

  const { data: dueCards = [], isLoading: dueLoading } = useFlashcardsQuery(
    sessionTopic !== "all" ? { due: true, topic: sessionTopic } : { due: true },
    { skip: !user }
  );
  const { data: practiceTopicCards = [], isLoading: practiceLoading } = useFlashcardsQuery(
    sessionTopic !== "all" ? { topic: sessionTopic } : undefined,
    { skip: !user || sessionMode !== "practice" }
  );
  const { data: articleCards = [], isLoading: articleCardsLoading } = useFlashcardsQuery(
    sessionMode === "article" && sessionArticle ? { article: sessionArticle } : undefined,
    { skip: !user }
  );
  const { data: allCards = [], isLoading: cardsLoading } = useFlashcardsQuery(undefined, { skip: !user });
  const { data: flashcardSets = [] } = useFlashcardSetsQuery(undefined, { skip: !user });
  const { data: collections = [] } = useCollectionsQuery({ limit: 6 }, { skip: !user });
  const { data: saved = [] } = useSavedQuery({ limit: 12 }, { skip: !user });
  const { data: progress = [] } = useReadingProgressQuery(undefined, { skip: !user });
  const [updateCard] = useUpdateFlashcardMutation();
  const [saveFlashcardSet] = useSaveFlashcardSetMutation();

  const sessionActive = sessionMode === "due" || sessionMode === "article" || sessionMode === "practice";
  const sessionCards =
    sessionMode === "article"
      ? articleCards
      : sessionMode === "practice"
        ? practiceTopicCards
        : dueCards;
  const sessionLoading =
    sessionMode === "article"
      ? articleCardsLoading
      : sessionMode === "practice"
        ? practiceLoading
        : dueLoading;
  const selectedSet = flashcardSets.find((set) => set.articleId === sessionArticle);

  const getCardTopics = (card: ReviewFlashcard) =>
    (card.topics?.length ? card.topics : card.articleMeta?.tags ?? [])
      .map((t) => t.trim().toLowerCase())
      .filter(Boolean);

  const availableTopics = useMemo(
    () => Array.from(new Set(allCards.flatMap(getCardTopics))).sort((a, b) => a.localeCompare(b)),
    [allCards]
  );

  const scopedCards = useMemo(
    () => (sessionTopic === "all" ? allCards : allCards.filter((card) => getCardTopics(card).includes(sessionTopic))),
    [allCards, sessionTopic]
  );

  const learnedCards = scopedCards.filter((card) => card.lastReviewedAt).length;
  const hardCards = scopedCards.filter((card) => card.difficulty === "hard").length;
  const recentlyReviewed = allCards
    .filter((card) => card.lastReviewedAt)
    .sort((a, b) => new Date(b.lastReviewedAt ?? 0).getTime() - new Date(a.lastReviewedAt ?? 0).getTime());
  const weeklyReviewed = recentlyReviewed.filter(
    (card) => Date.now() - new Date(card.lastReviewedAt ?? 0).getTime() < 7 * 24 * 60 * 60 * 1000
  ).length;
  const inProgressReads = progress.filter((item) => !item.completedAt && item.progressPercent > 0);
  const readyCollections = collections.filter((collection) => collection.itemsCount > 0);
  const hasLearningMaterial = dueCards.length || allCards.length || flashcardSets.length || saved.length;

  const openLastRead = () => {
    const last = progress[0]?.article;
    const author = last && typeof last === "object" && typeof last.author === "object" ? last.author : null;
    if (last && typeof last === "object" && author?.username) {
      recordArticleActivation({
        slug: last.slug,
        instanceId: `learn-last-${last._id}`,
        mode: "continue",
        sourcePath: `${location.pathname}${location.search}`,
        sourceScrollY: window.scrollY
      });
      navigate(`/articles/${author.username}/${last.slug}`);
    } else {
      navigate("/read");
    }
  };

  useEffect(() => {
    if (sessionMode !== "article" || !sessionArticle || articleCardsLoading || articleCards.length || !selectedSet) return;
    if (syncingArticle === sessionArticle) return;
    setSyncingArticle(sessionArticle);
    void saveFlashcardSet({
      articleId: selectedSet.articleId,
      articleTitle: selectedSet.articleTitle,
      cards: selectedSet.cards
    });
  }, [articleCards.length, articleCardsLoading, saveFlashcardSet, selectedSet, sessionArticle, sessionMode, syncingArticle]);

  const startDueSession = () => {
    if (!user) {
      setAuthPrompt({ open: true, message: "Sign in to save your flashcards.", action: "study" });
      return;
    }
    const next = new URLSearchParams(params);
    next.set("session", "due");
    next.delete("article");
    setParams(next);
  };

  const startPracticeSession = () => {
    if (!user) {
      setAuthPrompt({ open: true, message: "Sign in to save your flashcards.", action: "study" });
      return;
    }
    const next = new URLSearchParams(params);
    next.set("session", "practice");
    next.delete("article");
    setParams(next);
  };

  const startArticleSession = (articleId: string) => {
    if (!user) {
      setAuthPrompt({ open: true, message: "Sign in to save your flashcards.", action: "study" });
      return;
    }
    const next = new URLSearchParams(params);
    next.set("session", "article");
    next.set("article", articleId);
    setParams(next);
  };

  const selectTopic = (topic: string) => {
    const next = new URLSearchParams(params);
    if (!topic || topic === "all") next.delete("topic");
    else next.set("topic", topic);
    setParams(next);
  };

  const exitSession = () => {
    const next = new URLSearchParams(params);
    next.delete("session");
    next.delete("article");
    setParams(next);
  };

  const openNewCardModal = () => {
    if (!user) {
      setAuthPrompt({ open: true, message: "Sign in to create flashcards.", action: "study" });
      return;
    }
    setCardModalOpen(true);
  };

  if (sessionActive) {
    const sessionTitle =
      sessionMode === "article" && selectedSet
        ? selectedSet.articleTitle
        : sessionTopic !== "all"
          ? `Practice: #${sessionTopic}`
          : "Focused Recall Session";
    return (
      <div className="learn-workspace app-fluid-page mx-auto w-full min-w-0 space-y-5">
        <section className="workspace-hero relative overflow-hidden rounded-2xl p-5 sm:p-6">
          <div className="relative flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <div className="min-w-0">
              <p className="inline-flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-[0.16em] text-content-accent">
                <span className="h-1.5 w-1.5 rounded-full bg-accent" aria-hidden="true" />
                Active Recall Session
              </p>
              <h1 className="mt-1 truncate text-2xl font-semibold tracking-tight text-content-primary sm:text-3xl">
                {sessionTitle}
              </h1>
              <p className="mt-1 text-sm text-content-muted">
                Reveal each answer, rate honestly, and Upwrite schedules the optimal SM-2 interval.
              </p>
            </div>
            <Button
              variant="secondary"
              size="sm"
              className="glass-card glass-card-interactive h-9 shrink-0 self-start rounded-xl px-3.5 sm:self-auto"
              onClick={exitSession}
            >
              <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Back to Learn</span>
            </Button>
          </div>
        </section>

        {sessionLoading ? (
          <div className="glass-card mx-auto h-80 max-w-2xl animate-pulse rounded-2xl bg-[color-mix(in_srgb,var(--bg-surface-subtle)_60%,transparent)]" />
        ) : (
          <FlashcardReview
            key={`${sessionMode}:${sessionArticle}:${sessionTopic}`}
            cards={sessionCards}
            onExit={exitSession}
            onRate={(id, patch: ReturnType<typeof nextReview>) =>
              user
                ? updateCard({ id, ...patch }).unwrap()
                : Promise.resolve(setAuthPrompt({ open: true, message: "Sign in to save your flashcards.", action: "study" }))
            }
          />
        )}
      </div>
    );
  }

  return (
    <div className="learn-workspace app-fluid-page mx-auto w-full min-w-0 space-y-5">
      {/* Unified Learn Command Header & Topic Filter Bar */}
      <section className="workspace-hero relative overflow-hidden rounded-2xl px-5 pt-5 pb-3.5 sm:px-6 sm:pt-6 sm:pb-4">
        <div className="relative flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
          <div className="min-w-0">
            <p className="inline-flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-[0.16em] text-content-accent">
              <span className="h-1.5 w-1.5 rounded-full bg-accent" aria-hidden="true" />
              Active Recall Studio
            </p>
            <h1 className="mt-1 text-2xl font-semibold tracking-tight text-content-primary sm:text-3xl">
              Learn
            </h1>
            <p className="mt-1 max-w-md text-sm text-content-muted">
              {user
                ? "Turn saved reads into spaced recall, track weak concepts, and keep learning momentum."
                : "See how Upwrite transforms articles into spaced repetition and lasting mastery."}
            </p>
          </div>

          <div className="flex shrink-0 flex-wrap items-center gap-2 sm:flex-nowrap">
            <Button
              type="button"
              variant="secondary"
              size="sm"
              className="glass-card glass-card-interactive h-9 shrink-0 whitespace-nowrap rounded-xl px-3"
              onClick={() => navigate("/library")}
            >
              <FolderOpen className="h-3.5 w-3.5 text-content-accent" aria-hidden="true" />
              <span>Library</span>
            </Button>

            <Button
              type="button"
              variant="secondary"
              size="sm"
              className="glass-card glass-card-interactive h-9 shrink-0 whitespace-nowrap rounded-xl px-3"
              onClick={openNewCardModal}
            >
              <Plus className="h-3.5 w-3.5 text-content-accent" aria-hidden="true" />
              <span>New card</span>
            </Button>

            <Button
              type="button"
              size="sm"
              disabled={!dueCards.length && !scopedCards.length}
              className="h-9 shrink-0 whitespace-nowrap rounded-xl px-3.5"
              onClick={() => (dueCards.length ? startDueSession() : startPracticeSession())}
            >
              <Play className="h-3.5 w-3.5" aria-hidden="true" />
              <span>
                {dueCards.length ? `Start session (${dueCards.length})` : `Practice (${scopedCards.length})`}
              </span>
            </Button>
          </div>
        </div>

        {/* Integrated Topic Filter Strip + Live Scoped Metrics */}
        <div className="relative mt-4 flex flex-col gap-2.5 border-t border-subtle/60 pt-3 lg:flex-row lg:items-center lg:justify-between">
          {availableTopics.length ? (
            <div className="flex flex-wrap items-center gap-1.5" role="group" aria-label="Filter study queue by topic">
              {["all", ...availableTopics].map((topic) => {
                const active = sessionTopic === topic;
                return (
                  <button
                    key={topic}
                    type="button"
                    onClick={() => selectTopic(topic)}
                    className={cn(
                      "relative isolate rounded-lg px-2.5 py-1 text-xs font-medium transition-colors duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--focus-ring)]",
                      active
                        ? "text-content-accent"
                        : "text-content-muted hover:bg-[color-mix(in_srgb,var(--bg-surface-subtle)_65%,transparent)] hover:text-content-primary"
                    )}
                  >
                    {active ? (
                      <motion.span
                        layoutId={reducedMotion ? undefined : "learn-topic-pill"}
                        transition={reducedMotion ? { duration: 0 } : MOTION_SPRING.indicator}
                        className="pointer-events-none absolute inset-0 rounded-lg border border-accent/35 bg-accent-subtle shadow-panel"
                        aria-hidden="true"
                      />
                    ) : null}
                    <span className="relative z-10">{topic === "all" ? "All topics" : `#${topic}`}</span>
                  </button>
                );
              })}
            </div>
          ) : (
            <p className="text-xs text-content-muted">
              Add topics to flashcards to filter study sessions by subject.
            </p>
          )}

          <div className="flex shrink-0 flex-wrap items-center gap-2 text-xs text-content-muted tabular-nums">
            <span className="inline-flex items-center gap-1.5 rounded-full bg-[color-mix(in_srgb,var(--bg-surface-subtle)_72%,transparent)] px-2.5 py-1 font-medium text-content-primary">
              <span className="h-1.5 w-1.5 rounded-full bg-accent" aria-hidden="true" />
              {dueCards.length} due
            </span>
            <span>· {learnedCards} reviewed</span>
            <span>· {hardCards} hard</span>
          </div>
        </div>
      </section>

      {authInitialized && !user ? (
        <GuestAccessBanner
          title="Log in to start your Learn & Flashcards studio"
          description="Sign in or create an Upwrite account to turn saved reads into spaced-repetition flashcards, track due reviews, and save your progress."
          actionReason="Sign in to review flashcards and track spaced repetition in Learn."
          onOpenAuthPrompt={() =>
            setAuthPrompt({
              open: true,
              message: "Sign in to continue to Learn.",
              action: "study"
            })
          }
        />
      ) : null}

      {!hasLearningMaterial && !dueLoading && !cardsLoading && user ? (
        <EmptyState
          title="Your learning queue is ready when your library is."
          description="Save articles, generate flashcards, or create collections to start building lasting recall."
          action={<Button variant="secondary" onClick={() => navigate("/library")}>Open Library</Button>}
        />
      ) : null}

      {/* Main 2-Column Studio Grid (Flush Top Alignment Matching Library) */}
      <div className="grid min-w-0 gap-6 lg:grid-cols-[minmax(0,1fr)_19rem]">
        <main className="min-w-0 space-y-6">
          {/* Interactive Active Recall Deck */}
          <section id="flashcard-session" className="scroll-mt-24 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h2 className="text-lg font-semibold text-content-primary">
                  {sessionTopic === "all" ? "Today’s Review Queue" : `Queue: #${sessionTopic}`}
                </h2>
                <p className="text-xs text-content-muted">
                  Flip each card, recall from memory, and let SM-2 space your next review.
                </p>
              </div>
              {dueCards.length ? (
                <Button
                  variant="ghost"
                  size="sm"
                  onClick={startDueSession}
                  className="h-8 rounded-lg px-2.5 text-xs text-content-accent"
                >
                  <Maximize2 className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>Focus mode</span>
                </Button>
              ) : null}
            </div>

            {dueLoading ? (
              <div className="glass-card h-80 animate-pulse rounded-2xl bg-[color-mix(in_srgb,var(--bg-surface-subtle)_60%,transparent)]" />
            ) : (
              <AnimatePresence mode="wait" initial={false}>
                <motion.div
                  key={`deck-${sessionTopic}`}
                  initial={localReveal.initial}
                  animate={localReveal.animate}
                  exit={reducedMotion ? { opacity: 0 } : { opacity: 0, y: -4 }}
                  transition={localReveal.transition}
                >
                  <FlashcardReview
                    key={`inline:${sessionTopic}`}
                    cards={dueCards}
                    onRate={(id, patch: ReturnType<typeof nextReview>) =>
                      user
                        ? updateCard({ id, ...patch }).unwrap()
                        : Promise.resolve(setAuthPrompt({ open: true, message: "Sign in to save your flashcards.", action: "study" }))
                    }
                  />
                </motion.div>
              </AnimatePresence>
            )}
          </section>

          {/* Continue Unfinished Reading */}
          {inProgressReads.length ? (
            <section className="space-y-3">
              <div className="flex items-center justify-between">
                <h2 className="text-lg font-semibold text-content-primary">Continue Reading</h2>
                <Link to="/library" className="text-xs font-medium text-content-accent hover:underline">
                  All saved
                </Link>
              </div>
              <div className="grid gap-3">
                {inProgressReads.slice(0, 3).map((item, idx) => {
                  const article = typeof item.article === "object" ? item.article : null;
                  const author = article && typeof article.author === "object" ? article.author : null;
                  const instanceId = `learn-progress-${item._id}`;
                  const pct = Math.max(0, Math.min(100, Math.round(item.progressPercent)));
                  return (
                    <motion.div
                      key={item._id}
                      data-article-instance={instanceId}
                      initial={reducedMotion ? false : { opacity: 0, y: 8 }}
                      animate={{ opacity: 1, y: 0 }}
                      transition={
                        reducedMotion
                          ? { duration: 0 }
                          : { duration: 0.2, delay: Math.min(idx * 0.04, 0.16), ease: MOTION_EASE.out }
                      }
                      className="glass-card glass-card-interactive overflow-hidden rounded-2xl p-4"
                    >
                      <div className="flex min-w-0 flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                        <div className="min-w-0 flex-1">
                          <div className="flex items-center justify-between gap-2 text-xs">
                            <span className="font-medium uppercase tracking-[0.14em] text-content-muted">
                              Reading progress
                            </span>
                            <span className="font-semibold text-content-accent tabular-nums">{pct}%</span>
                          </div>
                          <h3 className="mt-1 truncate font-semibold text-content-primary">
                            {article?.title ?? "Saved article"}
                          </h3>
                          <div className="mt-2.5 h-1.5 w-full overflow-hidden rounded-full bg-[color-mix(in_srgb,var(--bg-surface-subtle)_85%,transparent)]">
                            <div
                              className="h-full w-full origin-left rounded-full bg-accent transition-transform duration-300 motion-reduce:transition-none"
                              style={{ transform: `scaleX(${pct / 100})` }}
                            />
                          </div>
                        </div>
                        <Button
                          variant="secondary"
                          size="sm"
                          className="shrink-0 self-start rounded-xl sm:self-center"
                          onClick={() => {
                            if (article && author?.username) {
                              recordArticleActivation({
                                slug: article.slug,
                                instanceId,
                                mode: "continue",
                                sourcePath: `${location.pathname}${location.search}`,
                                sourceScrollY: window.scrollY
                              });
                              navigate(`/articles/${author.username}/${article.slug}`);
                            } else {
                              openLastRead();
                            }
                          }}
                        >
                          <span>Continue</span>
                          <ArrowUpRight className="h-3.5 w-3.5" aria-hidden="true" />
                        </Button>
                      </div>
                    </motion.div>
                  );
                })}
              </div>
            </section>
          ) : null}

          {/* Recent Review Trail & Weak Areas Grid */}
          <section className="grid gap-4 md:grid-cols-2">
            <div className="glass-card rounded-2xl p-5">
              <p className="text-[11px] font-semibold uppercase tracking-[0.16em] text-content-accent">
                Review trail
              </p>
              <h2 className="mt-1.5 text-lg font-semibold text-content-primary tabular-nums">
                {weeklyReviewed} cards reviewed this week
              </h2>
              <div className="mt-3.5 space-y-2.5">
                {recentlyReviewed.slice(0, 3).map((card) => (
                  <div key={card._id} className="glass-field rounded-xl px-3 py-2.5">
                    <p className="line-clamp-2 text-sm font-medium text-content-primary">{card.front}</p>
                    <p className="mt-1 text-xs text-content-muted">
                      Reviewed {card.lastReviewedAt ? new Date(card.lastReviewedAt).toLocaleDateString() : "recently"}
                    </p>
                  </div>
                ))}
                {!recentlyReviewed.length ? (
                  <p className="text-sm text-content-muted">Review cards above to build your visible learning trail.</p>
                ) : null}
              </div>
            </div>

            <div className="glass-card flex flex-col justify-between rounded-2xl p-5">
              <div>
                <p className="inline-flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-[0.16em] text-content-accent">
                  <RotateCcw className="h-3 w-3" aria-hidden="true" />
                  Reinforcement
                </p>
                <h2 className="mt-1.5 text-lg font-semibold text-content-primary tabular-nums">
                  {hardCards} {hardCards === 1 ? "card needs" : "cards need"} focus
                </h2>
                <p className="mt-1.5 text-sm leading-6 text-content-muted">
                  Cards rated Again or Hard receive tighter intervals so tough concepts stay fresh before fading.
                </p>
              </div>
              <Button
                className="mt-4 self-start rounded-xl"
                variant="secondary"
                disabled={!hardCards}
                onClick={() => (dueCards.length ? startDueSession() : startPracticeSession())}
              >
                <Play className="h-3.5 w-3.5 text-content-accent" aria-hidden="true" />
                <span>Review weak cards</span>
              </Button>
            </div>
          </section>
        </main>

        {/* Right Sticky Study Rail (2 Cohesive Translucent Panels Matching Library) */}
        <aside className="min-w-0 space-y-4 lg:sticky lg:top-24 lg:self-start">
          {/* Article Flashcard Decks */}
          <section className="glass-panel rounded-2xl p-4">
            <div className="flex items-center justify-between gap-2 px-1">
              <h2 className="text-xs font-semibold uppercase tracking-[0.16em] text-content-muted">
                Article Decks
              </h2>
              <span className="text-[11px] font-medium text-content-muted tabular-nums">
                {flashcardSets.length} sets
              </span>
            </div>

            <div className="mt-3 space-y-2">
              {flashcardSets.slice(0, 4).map((set) => (
                <button
                  key={set._id}
                  type="button"
                  onClick={() => startArticleSession(set.articleId)}
                  className="glass-field group flex w-full items-center justify-between gap-3 rounded-xl px-3 py-2.5 text-left transition-colors hover:border-accent/45"
                >
                  <div className="min-w-0">
                    <p className="truncate text-sm font-medium text-content-primary group-hover:text-content-accent">
                      {set.articleTitle}
                    </p>
                    <p className="mt-0.5 text-xs text-content-muted tabular-nums">
                      {set.cards.length} flashcards
                    </p>
                  </div>
                  <span className="inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-accent-subtle text-content-accent transition-transform duration-150 group-hover:scale-105">
                    <Play className="h-3.5 w-3.5" aria-hidden="true" />
                  </span>
                </button>
              ))}
              {!flashcardSets.length ? (
                <p className="px-1 py-2 text-xs leading-5 text-content-muted">
                  Generate flashcards from any saved article in Library to build focused study decks.
                </p>
              ) : null}
            </div>
          </section>

          {/* Vault Bridges & Weekly Reflection */}
          <section className="glass-panel space-y-4 rounded-2xl p-4">
            {readyCollections.length ? (
              <div>
                <div className="flex items-center justify-between px-1">
                  <h2 className="text-xs font-semibold uppercase tracking-[0.16em] text-content-muted">
                    Collections
                  </h2>
                  <Link to="/library" className="text-[11px] font-medium text-content-accent hover:underline">
                    Manage
                  </Link>
                </div>
                <div className="mt-2.5 space-y-1.5">
                  {readyCollections.slice(0, 3).map((collection) => (
                    <Link
                      key={collection._id}
                      to="/library"
                      className="glass-field flex items-center justify-between gap-2 rounded-xl px-3 py-2 text-sm transition-colors hover:border-accent/45"
                    >
                      <span className="truncate font-medium text-content-primary">{collection.name}</span>
                      <span className="inline-flex shrink-0 items-center gap-1 text-xs text-content-muted tabular-nums">
                        {collection.itemsCount}
                        <ChevronRight className="h-3.5 w-3.5" aria-hidden="true" />
                      </span>
                    </Link>
                  ))}
                </div>
              </div>
            ) : null}

            <div className={cn(readyCollections.length > 0 && "border-t border-subtle/60 pt-4")}>
              <p className="inline-flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-[0.16em] text-content-accent">
                <Sparkles className="h-3 w-3" aria-hidden="true" />
                Reflect & Synthesize
              </p>
              <p className="mt-1.5 text-xs leading-5 text-content-muted">
                {weeklyReviewed
                  ? `You reviewed ${weeklyReviewed} cards this week. Distill your strongest takeaway into a learning log.`
                  : "Review a few cards and capture what clicked in a short learning log."}
              </p>
              <div className="mt-3 grid gap-2">
                <Button size="sm" variant="secondary" className="w-full justify-center rounded-xl" onClick={() => navigate("/write?mode=log")}>
                  <FileText className="h-3.5 w-3.5 text-content-accent" aria-hidden="true" />
                  <span>Write reflection</span>
                </Button>
                <Button size="sm" variant="ghost" className="w-full justify-center rounded-xl" onClick={() => navigate("/read")}>
                  <BookOpen className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>Discover articles</span>
                </Button>
              </div>
            </div>
          </section>
        </aside>
      </div>

      <FlashcardFormDialog
        open={cardModalOpen}
        onClose={() => setCardModalOpen(false)}
        initialCard={null}
      />

      <AuthPrompt
        open={authPrompt.open}
        message={authPrompt.message}
        action={authPrompt.action}
        onClose={() => setAuthPrompt((current) => ({ ...current, open: false }))}
      />
    </div>
  );
}
