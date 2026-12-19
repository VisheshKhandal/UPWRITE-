import { useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import { BookOpen, Check, Highlighter, MessageSquarePlus, Sparkles, Trash2 } from "lucide-react";
import type { LibraryHighlight, LibraryHighlightArticle } from "../../features/highlights/highlightsApi";
import {
  AddToSynthesisModal,
  type SynthesisBridgeItem
} from "../../features/synthesis/components/AddToSynthesisModal";
import { MOTION_EASE, useReducedMotionPreference } from "../../motion/system";
import { cn } from "../../utils/cn";
import { EmptyState } from "../common/EmptyState";
import { Button } from "../ui/Button";

const HIGHLIGHT_ACCENT: Record<string, string> = {
  yellow: "border-l-amber-400 bg-amber-500/8",
  green: "border-l-emerald-500 bg-emerald-500/8",
  blue: "border-l-sky-500 bg-sky-500/8",
  pink: "border-l-rose-500 bg-rose-500/8"
};

interface LibraryHighlightsTabProps {
  highlights: LibraryHighlight[];
  loading: boolean;
  isAuthenticated: boolean;
  searchQuery: string;
  deletingId: string | null;
  savingNote: boolean;
  onClearSearch: () => void;
  onOpenArticle: (article: LibraryHighlightArticle | null, instanceId: string) => void;
  onFindArticles: () => void;
  onDeleteHighlight: (highlight: LibraryHighlight) => Promise<void>;
  onCreateNoteForHighlight: (input: { articleId: string; highlightId: string; body: string }) => Promise<void>;
}

export function LibraryHighlightsTab({
  highlights,
  loading,
  isAuthenticated,
  searchQuery,
  deletingId,
  savingNote,
  onClearSearch,
  onOpenArticle,
  onFindArticles,
  onDeleteHighlight,
  onCreateNoteForHighlight
}: LibraryHighlightsTabProps) {
  const reducedMotion = useReducedMotionPreference();
  const [noteTargetId, setNoteTargetId] = useState<string | null>(null);
  const [noteBody, setNoteBody] = useState("");
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [synthesisItems, setSynthesisItems] = useState<SynthesisBridgeItem[] | null>(null);

  const toggleHighlightSelection = (id: string) => {
    setSelectedIds((prev) =>
      prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id]
    );
  };

  const openSelectedInSynthesis = () => {
    const items: SynthesisBridgeItem[] = highlights
      .filter((h) => selectedIds.includes(h._id) && Boolean(h.article?._id))
      .map((h) => ({
        itemType: "highlight" as const,
        itemId: h._id,
        sourceId: h.article!._id,
        previewText: h.text,
        sourceTitle: h.article?.title
      }));
    if (items.length > 0) {
      setSynthesisItems(items);
    }
  };

  if (loading) {
    return (
      <div className="grid gap-3">
        {[0, 1, 2].map((item) => (
          <div
            key={item}
            className="glass-card h-32 animate-pulse rounded-2xl bg-[color-mix(in_srgb,var(--bg-surface-subtle)_60%,transparent)]"
          />
        ))}
      </div>
    );
  }

  if (!highlights.length) {
    if (searchQuery.trim()) {
      return (
        <EmptyState
          title="No highlights match your search"
          description="Try a different keyword from the highlighted passage, article title, or tag."
          action={<Button variant="secondary" onClick={onClearSearch}>Clear search</Button>}
        />
      );
    }

    return (
      <EmptyState
        title={isAuthenticated ? "No highlights saved yet" : "Sign in to save highlights"}
        description={
          isAuthenticated
            ? "Select any passage while reading an article to save it here for quick recall and note-taking."
            : "Browse articles freely, and sign in when you want your highlighted passages collected here."
        }
        action={<Button variant="secondary" onClick={onFindArticles}>Find articles</Button>}
      />
    );
  }

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-content-muted">
        <span>
          {highlights.length} {highlights.length === 1 ? "highlight" : "highlights"}
          {searchQuery.trim() ? ` matching “${searchQuery.trim()}”` : " across your reading"}
        </span>
        {selectedIds.length > 0 ? (
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setSelectedIds([])}
              className="text-content-muted hover:text-content-primary"
            >
              Clear ({selectedIds.length})
            </button>
            <Button size="sm" onClick={openSelectedInSynthesis} className="gap-1.5 rounded-xl">
              <Sparkles className="h-3.5 w-3.5" aria-hidden="true" />
              Create Synthesis ({selectedIds.length})
            </Button>
          </div>
        ) : null}
      </div>

      {highlights.map((highlight, idx) => {
        const accentClass = HIGHLIGHT_ACCENT[highlight.color ?? "yellow"] ?? HIGHLIGHT_ACCENT.yellow;
        const isAddingNote = noteTargetId === highlight._id;
        const article = highlight.article;
        const instanceId = `library-highlight-${highlight._id}`;

        return (
          <motion.article
            key={highlight._id}
            data-article-instance={instanceId}
            initial={reducedMotion ? false : { opacity: 0, y: 10 }}
            animate={{ opacity: 1, y: 0 }}
            transition={
              reducedMotion
                ? { duration: 0 }
                : { duration: 0.22, delay: Math.min(idx * 0.03, 0.24), ease: MOTION_EASE.out }
            }
            className="glass-card glass-card-interactive rounded-2xl p-4 sm:p-5"
          >
            <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-content-muted">
              <div className="flex min-w-0 items-center gap-2">
                <Highlighter className="h-3.5 w-3.5 shrink-0 text-content-accent" aria-hidden="true" />
                <span className="truncate font-medium text-content-primary">
                  {article?.title ?? "Saved article"}
                </span>
                {article?.author?.name ? <span className="truncate">by {article.author.name}</span> : null}
              </div>
              <div className="flex items-center gap-2">
                {highlight.noteCount ? (
                  <span className="rounded-full bg-[color-mix(in_srgb,var(--bg-surface-subtle)_80%,transparent)] px-2.5 py-0.5 text-[11px] font-medium text-content-secondary tabular-nums">
                    {highlight.noteCount} {highlight.noteCount === 1 ? "note" : "notes"}
                  </span>
                ) : null}
                <span>{new Date(highlight.createdAt).toLocaleDateString()}</span>
              </div>
            </div>

            <blockquote
              className={cn(
                "mt-3 rounded-r-xl border-l-4 px-4 py-3 text-sm leading-6 text-content-primary backdrop-blur-xs",
                accentClass
              )}
            >
              {highlight.text}
            </blockquote>

            <div className="mt-3.5 flex flex-wrap gap-2">
              {article ? (
                <Button size="sm" variant="secondary" onClick={() => onOpenArticle(article, instanceId)}>
                  <BookOpen className="h-3.5 w-3.5" aria-hidden="true" />
                  Open article
                </Button>
              ) : null}
              {article ? (
                <Button
                  size="sm"
                  variant="ghost"
                  onClick={() => {
                    if (isAddingNote) {
                      setNoteTargetId(null);
                      setNoteBody("");
                    } else {
                      setNoteTargetId(highlight._id);
                      setNoteBody("");
                    }
                  }}
                >
                  <MessageSquarePlus className="h-3.5 w-3.5" aria-hidden="true" />
                  {isAddingNote ? "Close note" : "Add note"}
                </Button>
              ) : null}
              {article ? (
                <Button
                  size="sm"
                  variant="ghost"
                  onClick={() =>
                    setSynthesisItems([
                      {
                        itemType: "highlight",
                        itemId: highlight._id,
                        sourceId: article._id,
                        previewText: highlight.text,
                        sourceTitle: article.title
                      }
                    ])
                  }
                >
                  <Sparkles className="h-3.5 w-3.5 text-content-accent" aria-hidden="true" />
                  Add to Synthesis
                </Button>
              ) : null}
              {article ? (
                <button
                  type="button"
                  onClick={() => toggleHighlightSelection(highlight._id)}
                  aria-pressed={selectedIds.includes(highlight._id)}
                  className={cn(
                    "inline-flex h-8 items-center gap-1.5 rounded-lg border px-2.5 text-xs font-medium transition-colors",
                    selectedIds.includes(highlight._id)
                      ? "border-accent bg-accent-subtle text-content-accent"
                      : "border-subtle text-content-muted hover:text-content-primary"
                  )}
                >
                  <Check className="h-3 w-3" aria-hidden="true" />
                  {selectedIds.includes(highlight._id) ? "Selected" : "Select"}
                </button>
              ) : null}
              <Button
                size="sm"
                variant="ghost"
                loading={deletingId === highlight._id}
                onClick={() => void onDeleteHighlight(highlight)}
              >
                <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                Remove
              </Button>
            </div>

            <AnimatePresence initial={false}>
              {isAddingNote && article ? (
                <motion.form
                  initial={reducedMotion ? { opacity: 0 } : { opacity: 0, height: 0 }}
                  animate={{ opacity: 1, height: "auto" }}
                  exit={reducedMotion ? { opacity: 0 } : { opacity: 0, height: 0 }}
                  transition={{ duration: 0.18, ease: MOTION_EASE.out }}
                  onSubmit={async (event) => {
                    event.preventDefault();
                    if (!noteBody.trim()) return;
                    await onCreateNoteForHighlight({
                      articleId: article._id,
                      highlightId: highlight._id,
                      body: noteBody.trim()
                    });
                    setNoteTargetId(null);
                    setNoteBody("");
                  }}
                  className="overflow-hidden"
                >
                  <div className="mt-3 space-y-2.5 rounded-xl border border-subtle/80 bg-[color-mix(in_srgb,var(--bg-surface-subtle)_62%,transparent)] p-3.5 backdrop-blur-sm">
                    <textarea
                      aria-label="Private note for highlight"
                      value={noteBody}
                      onChange={(event) => setNoteBody(event.target.value)}
                      placeholder="Write a private thought or takeaway about this passage..."
                      className="glass-field min-h-20 w-full resize-y rounded-lg px-3 py-2 text-sm leading-6 text-content-primary outline-none placeholder:text-content-muted"
                      required
                    />
                    <div className="flex flex-wrap gap-2">
                      <Button type="submit" size="sm" loading={savingNote} disabled={!noteBody.trim()}>
                        Save private note
                      </Button>
                      <Button
                        type="button"
                        size="sm"
                        variant="ghost"
                        onClick={() => {
                          setNoteTargetId(null);
                          setNoteBody("");
                        }}
                      >
                        Cancel
                      </Button>
                    </div>
                  </div>
                </motion.form>
              ) : null}
            </AnimatePresence>
          </motion.article>
        );
      })}

      <AddToSynthesisModal
        open={Boolean(synthesisItems?.length)}
        onClose={() => setSynthesisItems(null)}
        items={synthesisItems ?? []}
      />
    </div>
  );
}
