import { FormEvent, KeyboardEvent, useEffect, useId, useMemo, useRef, useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import { BookOpen, ChevronDown, Folder, Hash, Plus, Quote, Sparkles, X } from "lucide-react";
import { useAppDispatch, useAppSelector } from "../../app/hooks";
import { useCollectionsQuery } from "../../features/collections/collectionsApi";
import {
  useCreateFlashcardMutation,
  useUpdateFlashcardMutation,
  type ReviewFlashcard
} from "../../features/flashcards/flashcardsApi";
import { pushToast } from "../../features/ui/uiSlice";
import { ModalDialog } from "../../motion/overlays";
import { MOTION_EASE, MOTION_SPRING, useReducedMotionPreference } from "../../motion/system";
import type { Article } from "../../types/models";
import { cn } from "../../utils/cn";
import { getErrorMessage } from "../../utils/errors";
import { Button } from "../ui/Button";

interface FlashcardFormDialogProps {
  open: boolean;
  onClose: () => void;
  initialCard?: ReviewFlashcard | null;
  savedArticles?: Article[];
  defaultArticleId?: string;
}

const DIFFICULTIES: Array<{
  value: ReviewFlashcard["difficulty"];
  label: string;
  activeClass: string;
  dotClass: string;
}> = [
  {
    value: "easy",
    label: "Easy",
    activeClass: "border-emerald-500/35 bg-emerald-500/12 text-emerald-700 dark:text-emerald-300",
    dotClass: "bg-emerald-500"
  },
  {
    value: "medium",
    label: "Medium",
    activeClass: "border-accent/45 bg-accent-subtle text-content-accent",
    dotClass: "bg-accent"
  },
  {
    value: "hard",
    label: "Hard",
    activeClass: "border-rose-500/35 bg-rose-500/12 text-rose-700 dark:text-rose-300",
    dotClass: "bg-rose-500"
  }
];

const normalizeTopics = (items: string[]) =>
  Array.from(new Set(items.map((item) => item.trim().toLowerCase().replace(/^#+/, "")).filter(Boolean))).slice(0, 10);

export function FlashcardFormDialog({
  open,
  onClose,
  initialCard = null,
  savedArticles = [],
  defaultArticleId = ""
}: FlashcardFormDialogProps) {
  const dispatch = useAppDispatch();
  const user = useAppSelector((state) => state.auth.user);
  const reducedMotion = useReducedMotionPreference();
  const formId = useId();
  const difficultyGroupId = useId();
  const frontRef = useRef<HTMLTextAreaElement | null>(null);
  const topicInputRef = useRef<HTMLInputElement | null>(null);
  const isEditing = Boolean(initialCard);

  const [front, setFront] = useState("");
  const [back, setBack] = useState("");
  const [difficulty, setDifficulty] = useState<ReviewFlashcard["difficulty"]>("medium");
  const [collectionId, setCollectionId] = useState("");
  const [articleId, setArticleId] = useState("");
  const [topics, setTopics] = useState<string[]>([]);
  const [topicDraft, setTopicDraft] = useState("");
  const [sourceText, setSourceText] = useState("");
  const [showContext, setShowContext] = useState(false);
  const [submittedAttempt, setSubmittedAttempt] = useState(false);

  const { data: collections = [] } = useCollectionsQuery({ limit: 50 }, { skip: !open || !user });
  const [createFlashcard, createState] = useCreateFlashcardMutation();
  const [updateFlashcard, updateState] = useUpdateFlashcardMutation();

  useEffect(() => {
    if (!open) return;
    setFront(initialCard?.front ?? "");
    setBack(initialCard?.back ?? "");
    setDifficulty(initialCard?.difficulty ?? "medium");
    setCollectionId(initialCard?.collection ?? "");
    setArticleId(initialCard?.article ?? defaultArticleId);
    const initialSource = initialCard?.sourceText ?? "";
    setSourceText(initialSource);
    setShowContext(Boolean(initialSource.trim()));
    const existingTopics = initialCard?.topics?.length
      ? initialCard.topics
      : initialCard?.articleMeta?.tags ?? [];
    setTopics(normalizeTopics(existingTopics));
    setTopicDraft("");
    setSubmittedAttempt(false);
  }, [defaultArticleId, initialCard, open]);

  const busy = createState.isLoading || updateState.isLoading;

  const selectedArticle = useMemo(
    () => savedArticles.find((article) => article._id === articleId),
    [articleId, savedArticles]
  );

  const suggestedTags = useMemo(() => {
    const raw = selectedArticle?.tags ?? initialCard?.articleMeta?.tags ?? [];
    return normalizeTopics(raw).filter((tag) => !topics.includes(tag));
  }, [initialCard?.articleMeta?.tags, selectedArticle?.tags, topics]);

  const commitTopicDraft = (rawText: string) => {
    const parts = rawText
      .split(",")
      .map((item) => item.trim().toLowerCase().replace(/^#+/, ""))
      .filter(Boolean);
    if (!parts.length) {
      setTopicDraft("");
      return topics;
    }
    const merged = normalizeTopics([...topics, ...parts]);
    setTopics(merged);
    setTopicDraft("");
    return merged;
  };

  const removeTopic = (target: string) => {
    setTopics((current) => current.filter((item) => item !== target));
  };

  const handleTopicKeyDown = (event: KeyboardEvent<HTMLInputElement>) => {
    if (event.nativeEvent.isComposing) return;
    if (event.key === "Enter" || event.key === ",") {
      if (!topicDraft.trim()) return;
      event.preventDefault();
      commitTopicDraft(topicDraft);
      return;
    }
    if (event.key === "Backspace" && !topicDraft && topics.length) {
      setTopics((current) => current.slice(0, -1));
    }
  };

  const submitForm = async () => {
    if (busy) return;
    setSubmittedAttempt(true);
    const trimmedFront = front.trim();
    const trimmedBack = back.trim();
    if (!trimmedFront) {
      frontRef.current?.focus();
      return;
    }
    if (!trimmedBack) return;

    const finalTopics = topicDraft.trim() ? commitTopicDraft(topicDraft) : topics;

    try {
      if (initialCard) {
        await updateFlashcard({
          id: initialCard._id,
          front: trimmedFront,
          back: trimmedBack,
          difficulty,
          collection: collectionId || null,
          sourceText: sourceText.trim(),
          topics: finalTopics
        }).unwrap();
        dispatch(pushToast({ title: "Flashcard updated", tone: "success" }));
      } else {
        await createFlashcard({
          front: trimmedFront,
          back: trimmedBack,
          difficulty,
          ...(collectionId ? { collection: collectionId } : {}),
          ...(articleId ? { article: articleId } : {}),
          ...(sourceText.trim() ? { sourceText: sourceText.trim() } : {}),
          ...(finalTopics.length ? { topics: finalTopics } : {})
        }).unwrap();
        dispatch(pushToast({ title: "Flashcard created", tone: "success" }));
      }
      onClose();
    } catch (error) {
      dispatch(pushToast({ title: getErrorMessage(error, "Could not save flashcard"), tone: "error" }));
    }
  };

  const handleSubmit = (event: FormEvent) => {
    event.preventDefault();
    void submitForm();
  };

  const handleFormShortcut = (event: KeyboardEvent<HTMLFormElement>) => {
    if ((event.metaKey || event.ctrlKey) && event.key === "Enter") {
      event.preventDefault();
      void submitForm();
    }
  };

  const frontInvalid = submittedAttempt && !front.trim();
  const backInvalid = submittedAttempt && !back.trim();

  const footerContent = (
    <div className="flex flex-wrap items-center justify-between gap-3">
      <p className="hidden items-center gap-1.5 text-[11px] text-content-muted sm:inline-flex">
        <Sparkles className="h-3.5 w-3.5 text-content-accent" aria-hidden="true" />
        <span>
          Press{" "}
          <kbd className="rounded border border-subtle bg-surface px-1.5 py-0.5 font-mono text-[10px] text-content-secondary">
            Ctrl/⌘ + Enter
          </kbd>{" "}
          to save
        </span>
      </p>
      <div className="ml-auto flex items-center gap-2">
        <Button type="button" variant="ghost" onClick={onClose} disabled={busy}>
          Cancel
        </Button>
        <Button type="submit" form={formId} loading={busy}>
          {isEditing ? "Save changes" : "Create flashcard"}
        </Button>
      </div>
    </div>
  );

  return (
    <ModalDialog
      open={open}
      onClose={onClose}
      eyebrow="Spaced recall deck"
      title={isEditing ? "Edit flashcard" : "Create flashcard"}
      description={
        isEditing
          ? "Refine the recall prompt, answer, difficulty, or topics for this card."
          : "Craft a crisp active-recall pair to sharpen long-term retention."
      }
      maxWidthClassName="max-w-xl"
      footer={footerContent}
    >
      <form id={formId} onSubmit={handleSubmit} onKeyDown={handleFormShortcut} noValidate className="space-y-4">
        {/* Recall Prompt & Answer Card Pair */}
        <div className="space-y-3 rounded-xl border border-subtle/80 bg-[color-mix(in_srgb,var(--bg-surface)_52%,transparent)] p-3.5 shadow-panel">
          <div>
            <div className="mb-1.5 flex items-center justify-between gap-2">
              <label htmlFor="flashcard-front" className="text-xs font-medium text-content-secondary">
                Question · Front <span className="text-content-accent" aria-hidden="true">*</span>
              </label>
              <span className="text-[11px] tabular-nums text-content-muted">{front.length}/1000</span>
            </div>
            <textarea
              ref={frontRef}
              id="flashcard-front"
              name="front"
              value={front}
              onChange={(event) => setFront(event.target.value)}
              placeholder="What core mechanism, tradeoff, or concept should you recall?"
              rows={2}
              maxLength={1000}
              required
              aria-invalid={frontInvalid || undefined}
              aria-describedby={frontInvalid ? "flashcard-front-error" : undefined}
              className={cn(
                "glass-field min-h-[4.75rem] w-full resize-y rounded-lg px-3 py-2 text-sm leading-6 text-content-primary outline-none placeholder:text-content-muted",
                frontInvalid && "border-red-500/70"
              )}
            />
            {frontInvalid ? (
              <p id="flashcard-front-error" role="alert" className="mt-1 text-xs text-red-600 dark:text-red-400">
                Enter a prompt or question for the front of the card.
              </p>
            ) : null}
          </div>

          <div className="border-t border-subtle/60 pt-3">
            <div className="mb-1.5 flex items-center justify-between gap-2">
              <label htmlFor="flashcard-back" className="text-xs font-medium text-content-secondary">
                Answer · Back <span className="text-content-accent" aria-hidden="true">*</span>
              </label>
              <span className="text-[11px] tabular-nums text-content-muted">{back.length}/3000</span>
            </div>
            <textarea
              id="flashcard-back"
              name="back"
              value={back}
              onChange={(event) => setBack(event.target.value)}
              placeholder="Write a concise, crystal-clear answer you can grade honestly..."
              rows={3}
              maxLength={3000}
              required
              aria-invalid={backInvalid || undefined}
              aria-describedby={backInvalid ? "flashcard-back-error" : undefined}
              className={cn(
                "glass-field min-h-[5.5rem] w-full resize-y rounded-lg px-3 py-2 text-sm leading-6 text-content-primary outline-none placeholder:text-content-muted",
                backInvalid && "border-red-500/70"
              )}
            />
            {backInvalid ? (
              <p id="flashcard-back-error" role="alert" className="mt-1 text-xs text-red-600 dark:text-red-400">
                Enter the answer you want to recall during review.
              </p>
            ) : null}
          </div>
        </div>

        {/* Difficulty Segmented Control + Collection / Article Grid */}
        <div className="grid gap-3 sm:grid-cols-2">
          <div>
            <span id={difficultyGroupId} className="mb-1.5 block text-xs font-medium text-content-secondary">
              Initial difficulty
            </span>
            <div
              role="radiogroup"
              aria-labelledby={difficultyGroupId}
              className="glass-field grid grid-cols-3 gap-1 rounded-xl p-1"
            >
              {DIFFICULTIES.map((item) => {
                const selected = difficulty === item.value;
                return (
                  <button
                    key={item.value}
                    type="button"
                    role="radio"
                    aria-checked={selected}
                    onClick={() => setDifficulty(item.value)}
                    className={cn(
                      "relative isolate inline-flex h-8 items-center justify-center gap-1.5 rounded-lg px-2 text-xs font-medium transition-colors duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--focus-ring)]",
                      selected ? "text-content-primary" : "text-content-muted hover:text-content-primary"
                    )}
                  >
                    {selected ? (
                      <motion.span
                        layoutId={reducedMotion ? undefined : "flashcard-difficulty-pill"}
                        transition={reducedMotion ? { duration: 0 } : MOTION_SPRING.indicator}
                        className={cn("pointer-events-none absolute inset-0 rounded-lg border shadow-panel", item.activeClass)}
                        aria-hidden="true"
                      />
                    ) : null}
                    <span className={cn("relative z-10 h-1.5 w-1.5 rounded-full", item.dotClass)} aria-hidden="true" />
                    <span className="relative z-10">{item.label}</span>
                  </button>
                );
              })}
            </div>
          </div>

          <div>
            <label htmlFor="flashcard-collection" className="mb-1.5 block text-xs font-medium text-content-secondary">
              Collection (optional)
            </label>
            <div className="relative">
              <Folder
                className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-content-muted"
                aria-hidden="true"
              />
              <select
                id="flashcard-collection"
                name="collection"
                value={collectionId}
                onChange={(event) => setCollectionId(event.target.value)}
                className="glass-field h-10 w-full appearance-none rounded-xl pl-8 pr-8 text-sm text-content-primary outline-none"
              >
                <option value="">No collection</option>
                {collections.map((collection) => (
                  <option key={collection._id} value={collection._id}>
                    {collection.name}
                  </option>
                ))}
              </select>
              <ChevronDown
                className="pointer-events-none absolute right-2.5 top-1/2 h-4 w-4 -translate-y-1/2 text-content-muted"
                aria-hidden="true"
              />
            </div>
          </div>
        </div>

        {/* Linked Saved Article (when creating) */}
        {!isEditing && savedArticles.length ? (
          <div>
            <label htmlFor="flashcard-article" className="mb-1.5 block text-xs font-medium text-content-secondary">
              Link to saved article (inherits article tags automatically)
            </label>
            <div className="relative">
              <BookOpen
                className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-content-muted"
                aria-hidden="true"
              />
              <select
                id="flashcard-article"
                name="article"
                value={articleId}
                onChange={(event) => setArticleId(event.target.value)}
                className="glass-field h-10 w-full appearance-none rounded-xl pl-8 pr-8 text-sm text-content-primary outline-none"
              >
                <option value="">Standalone card</option>
                {savedArticles.map((article) => (
                  <option key={article._id} value={article._id}>
                    {article.title}
                  </option>
                ))}
              </select>
              <ChevronDown
                className="pointer-events-none absolute right-2.5 top-1/2 h-4 w-4 -translate-y-1/2 text-content-muted"
                aria-hidden="true"
              />
            </div>
          </div>
        ) : null}

        {/* Interactive Topic Tag Chips */}
        <div>
          <div className="mb-1.5 flex items-center justify-between gap-2">
            <label htmlFor="flashcard-topics" className="text-xs font-medium text-content-secondary">
              Topics (type & press Enter or comma)
            </label>
            <span className="text-[11px] tabular-nums text-content-muted">{topics.length}/10</span>
          </div>
          <div
            onClick={() => topicInputRef.current?.focus()}
            className="glass-field flex min-h-10 flex-wrap items-center gap-1.5 rounded-xl px-2.5 py-1.5"
          >
            <AnimatePresence initial={false}>
              {topics.map((topic) => (
                <motion.span
                  key={topic}
                  initial={reducedMotion ? { opacity: 0 } : { opacity: 0, scale: 0.9 }}
                  animate={{ opacity: 1, scale: 1 }}
                  exit={reducedMotion ? { opacity: 0 } : { opacity: 0, scale: 0.9 }}
                  transition={{ duration: 0.14, ease: MOTION_EASE.out }}
                  className="inline-flex items-center gap-1 rounded-full border border-accent/35 bg-accent-subtle px-2.5 py-0.5 text-xs font-medium text-content-accent"
                >
                  <Hash className="h-3 w-3 opacity-70" aria-hidden="true" />
                  <span>{topic}</span>
                  <button
                    type="button"
                    onClick={(event) => {
                      event.stopPropagation();
                      removeTopic(topic);
                    }}
                    aria-label={`Remove topic ${topic}`}
                    className="ml-0.5 rounded-full p-0.5 text-content-accent/80 transition-colors hover:bg-accent/15 hover:text-content-accent"
                  >
                    <X className="h-3 w-3" aria-hidden="true" />
                  </button>
                </motion.span>
              ))}
            </AnimatePresence>
            {topics.length < 10 ? (
              <input
                ref={topicInputRef}
                id="flashcard-topics"
                name="topics"
                type="text"
                value={topicDraft}
                onChange={(event) => setTopicDraft(event.target.value)}
                onKeyDown={handleTopicKeyDown}
                onBlur={() => {
                  if (topicDraft.trim()) commitTopicDraft(topicDraft);
                }}
                placeholder={topics.length ? "Add another topic..." : "react, system-design, dsa"}
                autoCorrect="off"
                autoCapitalize="none"
                spellCheck={false}
                className="min-w-[9rem] flex-1 bg-transparent py-1 text-sm text-content-primary outline-none placeholder:text-content-muted"
              />
            ) : null}
          </div>

          {suggestedTags.length ? (
            <div className="mt-2 flex flex-wrap items-center gap-1.5">
              <span className="text-[11px] text-content-muted">From article:</span>
              {suggestedTags.slice(0, 5).map((tag) => (
                <button
                  key={tag}
                  type="button"
                  onClick={() => setTopics((current) => normalizeTopics([...current, tag]))}
                  className="inline-flex items-center gap-1 rounded-full border border-subtle bg-surface-subtle/70 px-2 py-0.5 text-[11px] font-medium text-content-secondary transition-colors hover:border-accent hover:text-content-accent"
                >
                  <Plus className="h-2.5 w-2.5" aria-hidden="true" />
                  #{tag}
                </button>
              ))}
            </div>
          ) : null}
        </div>

        {/* Collapsible Source Quote / Memory Cue */}
        <div className="rounded-xl border border-subtle/70 bg-[color-mix(in_srgb,var(--bg-surface-subtle)_45%,transparent)]">
          <button
            type="button"
            aria-expanded={showContext}
            onClick={() => setShowContext((current) => !current)}
            className="flex w-full items-center justify-between gap-2 px-3.5 py-2.5 text-left text-xs font-medium text-content-secondary transition-colors hover:text-content-primary"
          >
            <span className="inline-flex items-center gap-2">
              <Quote className="h-3.5 w-3.5 text-content-accent" aria-hidden="true" />
              <span>Source quote or memory cue (optional)</span>
              {sourceText.trim() && !showContext ? (
                <span className="rounded-full bg-accent-subtle px-2 py-0.5 text-[10px] text-content-accent">Added</span>
              ) : null}
            </span>
            <ChevronDown
              className={cn(
                "h-4 w-4 text-content-muted transition-transform duration-200",
                showContext && "rotate-180"
              )}
              aria-hidden="true"
            />
          </button>

          <AnimatePresence initial={false}>
            {showContext ? (
              <motion.div
                initial={reducedMotion ? { opacity: 0 } : { opacity: 0, height: 0 }}
                animate={{ opacity: 1, height: "auto" }}
                exit={reducedMotion ? { opacity: 0 } : { opacity: 0, height: 0 }}
                transition={{ duration: 0.18, ease: MOTION_EASE.out }}
                className="overflow-hidden"
              >
                <div className="border-t border-subtle/60 px-3.5 pb-3.5 pt-2.5">
                  <textarea
                    id="flashcard-source"
                    name="sourceText"
                    aria-label="Source quote or memory cue"
                    value={sourceText}
                    onChange={(event) => setSourceText(event.target.value)}
                    placeholder="Paste a passage, mental model, or hint to anchor your memory..."
                    rows={2}
                    maxLength={6000}
                    className="glass-field min-h-[4.25rem] w-full resize-y rounded-lg px-3 py-2 text-sm leading-6 text-content-primary outline-none placeholder:text-content-muted"
                  />
                </div>
              </motion.div>
            ) : null}
          </AnimatePresence>
        </div>
      </form>
    </ModalDialog>
  );
}
