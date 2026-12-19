import { useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import { BookOpen, Check, FileText, Lock, Pencil, Sparkles, Trash2 } from "lucide-react";
import {
  AddToSynthesisModal,
  type SynthesisBridgeItem
} from "../../features/synthesis/components/AddToSynthesisModal";
import { cn } from "../../utils/cn";
import type { LibraryHighlightArticle } from "../../features/highlights/highlightsApi";
import type { LibraryReaderNote } from "../../features/notes/notesApi";
import { MOTION_EASE, useReducedMotionPreference } from "../../motion/system";
import { EmptyState } from "../common/EmptyState";
import { Button } from "../ui/Button";

interface LibraryNotesTabProps {
  notes: LibraryReaderNote[];
  loading: boolean;
  isAuthenticated: boolean;
  searchQuery: string;
  savingId: string | null;
  deletingId: string | null;
  onClearSearch: () => void;
  onOpenArticle: (article: LibraryHighlightArticle | null, instanceId: string) => void;
  onFindArticles: () => void;
  onUpdateNote: (input: { id: string; articleId?: string; body: string }) => Promise<void>;
  onDeleteNote: (note: LibraryReaderNote) => Promise<void>;
}

export function LibraryNotesTab({
  notes,
  loading,
  isAuthenticated,
  searchQuery,
  savingId,
  deletingId,
  onClearSearch,
  onOpenArticle,
  onFindArticles,
  onUpdateNote,
  onDeleteNote
}: LibraryNotesTabProps) {
  const reducedMotion = useReducedMotionPreference();
  const [editingId, setEditingId] = useState<string | null>(null);
  const [draftBody, setDraftBody] = useState("");
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [synthesisItems, setSynthesisItems] = useState<SynthesisBridgeItem[] | null>(null);

  const toggleNoteSelection = (id: string) => {
    setSelectedIds((prev) =>
      prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id]
    );
  };

  const openSelectedInSynthesis = () => {
    const items: SynthesisBridgeItem[] = notes
      .filter((n) => selectedIds.includes(n._id) && Boolean(n.article?._id))
      .map((n) => ({
        itemType: "note" as const,
        itemId: n._id,
        sourceId: n.article!._id,
        previewText: n.body,
        sourceTitle: n.article?.title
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
            className="glass-card h-36 animate-pulse rounded-2xl bg-[color-mix(in_srgb,var(--bg-surface-subtle)_60%,transparent)]"
          />
        ))}
      </div>
    );
  }

  if (!notes.length) {
    if (searchQuery.trim()) {
      return (
        <EmptyState
          title="No notes match your search"
          description="Try searching by words in your note, linked highlight, article title, or topic tag."
          action={<Button variant="secondary" onClick={onClearSearch}>Clear search</Button>}
        />
      );
    }

    return (
      <EmptyState
        title={isAuthenticated ? "No private notes yet" : "Sign in to build a searchable note vault"}
        description={
          isAuthenticated
            ? "Capture private notes inside any article's Notebook and search or edit them all from here."
            : "Read freely as a guest, and sign in when you want to keep private study notes."
        }
        action={<Button variant="secondary" onClick={onFindArticles}>Find articles</Button>}
      />
    );
  }

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-content-muted">
        <span>
          {notes.length} private {notes.length === 1 ? "note" : "notes"}
          {searchQuery.trim() ? ` matching “${searchQuery.trim()}”` : " searchable across articles"}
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

      {notes.map((note, idx) => {
        const isEditing = editingId === note._id;
        const article = note.article;
        const instanceId = `library-note-${note._id}`;

        return (
          <motion.article
            key={note._id}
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
                <FileText className="h-3.5 w-3.5 shrink-0 text-content-accent" aria-hidden="true" />
                <span className="truncate font-medium text-content-primary">
                  {article?.title ?? "Saved article"}
                </span>
                {article?.author?.name ? <span className="truncate">by {article.author.name}</span> : null}
              </div>
              <div className="flex items-center gap-2">
                <span className="inline-flex items-center gap-1 rounded-full bg-[color-mix(in_srgb,var(--bg-surface-subtle)_80%,transparent)] px-2.5 py-0.5 text-[11px] font-medium text-content-secondary">
                  <Lock className="h-3 w-3" aria-hidden="true" />
                  Private
                </span>
                <span>{new Date(note.updatedAt || note.createdAt).toLocaleDateString()}</span>
              </div>
            </div>

            {note.highlightQuote ? (
              <blockquote className="mt-3 rounded-r-xl border-l-2 border-accent/60 bg-[color-mix(in_srgb,var(--bg-surface-subtle)_62%,transparent)] px-3.5 py-2.5 text-xs italic leading-5 text-content-secondary backdrop-blur-xs">
                “{note.highlightQuote}”
              </blockquote>
            ) : null}

            <AnimatePresence mode="wait" initial={false}>
              {isEditing ? (
                <motion.form
                  key="edit-note"
                  initial={reducedMotion ? { opacity: 0 } : { opacity: 0, y: 4 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={reducedMotion ? { opacity: 0 } : { opacity: 0, y: -4 }}
                  transition={{ duration: 0.14, ease: MOTION_EASE.out }}
                  onSubmit={async (event) => {
                    event.preventDefault();
                    if (!draftBody.trim()) return;
                    await onUpdateNote({
                      id: note._id,
                      articleId: article?._id,
                      body: draftBody.trim()
                    });
                    setEditingId(null);
                    setDraftBody("");
                  }}
                  className="mt-3 space-y-2.5"
                >
                  <textarea
                    aria-label="Edit note"
                    value={draftBody}
                    onChange={(event) => setDraftBody(event.target.value)}
                    className="glass-field min-h-24 w-full resize-y rounded-xl px-3 py-2.5 text-sm leading-6 text-content-primary outline-none placeholder:text-content-muted"
                    required
                  />
                  <div className="flex flex-wrap gap-2">
                    <Button type="submit" size="sm" loading={savingId === note._id} disabled={!draftBody.trim()}>
                      Save changes
                    </Button>
                    <Button
                      type="button"
                      size="sm"
                      variant="ghost"
                      onClick={() => {
                        setEditingId(null);
                        setDraftBody("");
                      }}
                    >
                      Cancel
                    </Button>
                  </div>
                </motion.form>
              ) : (
                <motion.p
                  key="view-note"
                  initial={reducedMotion ? { opacity: 0 } : { opacity: 0 }}
                  animate={{ opacity: 1 }}
                  exit={{ opacity: 0 }}
                  transition={{ duration: 0.14 }}
                  className="mt-3 whitespace-pre-wrap text-sm leading-6 text-content-primary"
                >
                  {note.body}
                </motion.p>
              )}
            </AnimatePresence>

            <div className="mt-3.5 flex flex-wrap gap-2">
              {article ? (
                <Button size="sm" variant="secondary" onClick={() => onOpenArticle(article, instanceId)}>
                  <BookOpen className="h-3.5 w-3.5" aria-hidden="true" />
                  Open article
                </Button>
              ) : null}
              {!isEditing ? (
                <Button
                  size="sm"
                  variant="ghost"
                  onClick={() => {
                    setEditingId(note._id);
                    setDraftBody(note.body);
                  }}
                >
                  <Pencil className="h-3.5 w-3.5" aria-hidden="true" />
                  Edit
                </Button>
              ) : null}
              {article ? (
                <Button
                  size="sm"
                  variant="ghost"
                  onClick={() =>
                    setSynthesisItems([
                      {
                        itemType: "note",
                        itemId: note._id,
                        sourceId: article._id,
                        previewText: note.body,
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
                  onClick={() => toggleNoteSelection(note._id)}
                  aria-pressed={selectedIds.includes(note._id)}
                  className={cn(
                    "inline-flex h-8 items-center gap-1.5 rounded-lg border px-2.5 text-xs font-medium transition-colors",
                    selectedIds.includes(note._id)
                      ? "border-accent bg-accent-subtle text-content-accent"
                      : "border-subtle text-content-muted hover:text-content-primary"
                  )}
                >
                  <Check className="h-3 w-3" aria-hidden="true" />
                  {selectedIds.includes(note._id) ? "Selected" : "Select"}
                </button>
              ) : null}
              <Button
                size="sm"
                variant="ghost"
                loading={deletingId === note._id}
                onClick={() => void onDeleteNote(note)}
              >
                <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                Delete
              </Button>
            </div>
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
