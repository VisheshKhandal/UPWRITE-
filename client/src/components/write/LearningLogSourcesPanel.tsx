import { AnimatePresence, motion } from "framer-motion";
import {
  BookOpen,
  Check,
  ExternalLink,
  Globe,
  Link2,
  Pencil,
  Plus,
  RotateCcw,
  Trash2,
  X
} from "lucide-react";
import { useEffect, useId, useRef, useState, type KeyboardEvent } from "react";
import { POST_MAX_SOURCES } from "../../features/posts/postsApi";
import { MOTION_DURATION, MOTION_EASE, useReducedMotionPreference } from "../../motion/system";
import { cn } from "../../utils/cn";
import type { LearningLogDraftSource } from "../../utils/learningLogDraft";
import { isSafeExternalHref } from "../../utils/sourceUrl";
import { Button } from "../ui/Button";

interface LearningLogSourcesPanelProps {
  sources: LearningLogDraftSource[];
  highlightedSourceId: string | null;
  formOpen: boolean;
  formError: string;
  attaching: boolean;
  onToggleForm: (open: boolean) => void;
  onAttachUrl: (rawUrl: string, customTitle?: string) => Promise<boolean>;
  onRemoveSource: (sourceId: string) => void;
  onUpdateExternalTitle: (sourceId: string, nextTitle: string) => void;
  pasteSuggestion?: {
    rawUrl: string;
    labelHost: string;
    canRemoveFromBody: boolean;
  } | null;
  onAcceptPasteSuggestion?: () => void;
  onRemovePastedUrlFromBody?: () => void;
  onDismissPasteSuggestion?: () => void;
  hasRecoverablePreviousDraft?: boolean;
  onRestorePreviousDraft?: () => void;
  onDismissRecoverableDraft?: () => void;
}

export const LearningLogSourcesPanel = ({
  sources,
  highlightedSourceId,
  formOpen,
  formError,
  attaching,
  onToggleForm,
  onAttachUrl,
  onRemoveSource,
  onUpdateExternalTitle,
  pasteSuggestion,
  onAcceptPasteSuggestion,
  onRemovePastedUrlFromBody,
  onDismissPasteSuggestion,
  hasRecoverablePreviousDraft,
  onRestorePreviousDraft,
  onDismissRecoverableDraft
}: LearningLogSourcesPanelProps) => {
  const reducedMotion = useReducedMotionPreference();
  const triggerRef = useRef<HTMLButtonElement | null>(null);
  const urlInputRef = useRef<HTMLInputElement | null>(null);
  const panelId = useId();

  const [urlInput, setUrlInput] = useState("");
  const [titleInput, setTitleInput] = useState("");
  const [editingSourceId, setEditingSourceId] = useState<string | null>(null);
  const [editingTitleValue, setEditingTitleValue] = useState("");

  const atLimit = sources.length >= POST_MAX_SOURCES;

  useEffect(() => {
    if (formOpen) {
      window.requestAnimationFrame(() => {
        urlInputRef.current?.focus({ preventScroll: true });
      });
    }
  }, [formOpen]);

  const closeAndReturnFocus = () => {
    onToggleForm(false);
    setUrlInput("");
    setTitleInput("");
    window.requestAnimationFrame(() => {
      triggerRef.current?.focus({ preventScroll: true });
    });
  };

  const handleSubmitSource = async () => {
    if (!urlInput.trim() || attaching) return;
    const attached = await onAttachUrl(urlInput, titleInput);
    if (attached) {
      setUrlInput("");
      setTitleInput("");
      onToggleForm(false);
      window.requestAnimationFrame(() => {
        triggerRef.current?.focus({ preventScroll: true });
      });
    }
  };

  const handleInputKeyDown = (event: KeyboardEvent<HTMLInputElement>) => {
    if (event.key === "Enter") {
      event.preventDefault();
      event.stopPropagation();
      void handleSubmitSource();
    } else if (event.key === "Escape") {
      event.preventDefault();
      event.stopPropagation();
      closeAndReturnFocus();
    }
  };

  const startEditingTitle = (sourceId: string, currentTitle: string) => {
    setEditingSourceId(sourceId);
    setEditingTitleValue(currentTitle);
  };

  const saveEditedTitle = (sourceId: string) => {
    onUpdateExternalTitle(sourceId, editingTitleValue);
    setEditingSourceId(null);
    setEditingTitleValue("");
  };

  return (
    <div className="space-y-2.5 border-t border-subtle pt-3">
      {hasRecoverablePreviousDraft && onRestorePreviousDraft ? (
        <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-subtle bg-surface-subtle px-3 py-2 text-xs text-content-secondary">
          <span>Your previous draft was saved before starting this new log.</span>
          <div className="flex items-center gap-1.5">
            <Button
              type="button"
              variant="secondary"
              size="sm"
              onClick={onRestorePreviousDraft}
              className="h-7 px-2.5 text-xs"
            >
              <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
              Restore previous draft
            </Button>
            {onDismissRecoverableDraft ? (
              <Button
                type="button"
                variant="ghost"
                size="icon"
                aria-label="Dismiss previous draft notice"
                onClick={onDismissRecoverableDraft}
                className="h-7 w-7"
              >
                <X className="h-3.5 w-3.5" aria-hidden="true" />
              </Button>
            ) : null}
          </div>
        </div>
      ) : null}

      {pasteSuggestion ? (
        <div
          role="status"
          className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-accent/40 bg-accent-subtle px-3 py-2 text-xs text-content-primary"
        >
          <div className="flex min-w-0 items-center gap-2">
            <Link2 className="h-3.5 w-3.5 shrink-0 text-content-accent" aria-hidden="true" />
            <span className="truncate">
              Detected link ({pasteSuggestion.labelHost})
            </span>
          </div>
          <div className="flex flex-wrap items-center gap-1.5">
            {onAcceptPasteSuggestion ? (
              <Button
                type="button"
                variant="primary"
                size="sm"
                onClick={onAcceptPasteSuggestion}
                className="h-7 px-2.5 text-xs"
              >
                Attach this link as a source
              </Button>
            ) : null}
            {pasteSuggestion.canRemoveFromBody && onRemovePastedUrlFromBody ? (
              <Button
                type="button"
                variant="ghost"
                size="sm"
                onClick={onRemovePastedUrlFromBody}
                className="h-7 px-2 text-xs"
              >
                Remove link from text
              </Button>
            ) : null}
            {onDismissPasteSuggestion ? (
              <Button
                type="button"
                variant="ghost"
                size="icon"
                aria-label="Dismiss link suggestion"
                onClick={onDismissPasteSuggestion}
                className="h-7 w-7"
              >
                <X className="h-3.5 w-3.5" aria-hidden="true" />
              </Button>
            ) : null}
          </div>
        </div>
      ) : null}

      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <Button
            ref={triggerRef}
            type="button"
            variant="secondary"
            size="sm"
            aria-expanded={formOpen}
            aria-controls={panelId}
            disabled={atLimit && !formOpen}
            onClick={() => {
              if (formOpen) closeAndReturnFocus();
              else onToggleForm(true);
            }}
            className="h-8 gap-1.5 px-3 text-xs"
          >
            <Plus className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Add source</span>
          </Button>
          <span className="text-xs text-content-muted tabular-nums">
            {sources.length}/{POST_MAX_SOURCES} attached
          </span>
        </div>
        {atLimit ? (
          <span className="text-xs text-content-muted">
            Maximum {POST_MAX_SOURCES} sources per log reached
          </span>
        ) : null}
      </div>

      {formOpen ? (
        <div
          id={panelId}
          role="region"
          aria-label="Add external or Upwrite source"
          className="rounded-lg border border-subtle bg-surface-subtle p-3 space-y-2.5"
        >
          <div className="flex flex-col gap-2 sm:flex-row">
            <input
              ref={urlInputRef}
              type="url"
              inputMode="url"
              value={urlInput}
              onChange={(event) => setUrlInput(event.target.value)}
              onKeyDown={handleInputKeyDown}
              placeholder="Paste public HTTPS URL or Upwrite article link..."
              aria-label="Source URL"
              className="h-9 min-w-0 flex-1 rounded-md border border-subtle bg-surface px-3 text-sm text-content-primary placeholder:text-content-muted focus:border-accent focus:outline-none focus:ring-2 focus:ring-[var(--focus-ring)]"
            />
            <div className="flex shrink-0 items-center gap-1.5">
              <Button
                type="button"
                variant="primary"
                size="sm"
                loading={attaching}
                disabled={!urlInput.trim() || atLimit}
                onClick={() => void handleSubmitSource()}
                className="h-9 px-3 text-xs"
              >
                Attach
              </Button>
              <Button
                type="button"
                variant="ghost"
                size="sm"
                onClick={closeAndReturnFocus}
                className="h-9 px-2.5 text-xs"
              >
                Cancel
              </Button>
            </div>
          </div>

          <input
            type="text"
            value={titleInput}
            maxLength={160}
            onChange={(event) => setTitleInput(event.target.value)}
            onKeyDown={handleInputKeyDown}
            placeholder="Optional display title (useful if site blocks preview)"
            aria-label="Optional display title"
            className="h-8 w-full rounded-md border border-subtle bg-surface px-3 text-xs text-content-primary placeholder:text-content-muted focus:border-accent focus:outline-none focus:ring-2 focus:ring-[var(--focus-ring)]"
          />

          {formError ? (
            <p role="alert" className="text-xs font-medium text-danger">
              {formError}
            </p>
          ) : null}
        </div>
      ) : formError ? (
        <p role="alert" className="text-xs font-medium text-danger">
          {formError}
        </p>
      ) : null}

      {sources.length > 0 ? (
        <ul className="space-y-2" aria-label="Attached sources">
          <AnimatePresence initial={false}>
            {sources.map((source) => {
              const highlighted = highlightedSourceId === source.sourceId;

              if (source.kind === "upwrite_article") {
                const articleHref =
                  source.author?.username && source.slug
                    ? `/articles/${source.author.username}/${source.slug}`
                    : null;

                return (
                  <motion.li
                    key={source.sourceId}
                    initial={reducedMotion ? { opacity: 0 } : { opacity: 0, y: 4 }}
                    animate={{ opacity: 1, y: 0 }}
                    exit={reducedMotion ? { opacity: 0 } : { opacity: 0, y: -4 }}
                    transition={
                      reducedMotion
                        ? { duration: MOTION_DURATION.reducedFade }
                        : { duration: 0.18, ease: MOTION_EASE }
                    }
                    className={cn(
                      "flex min-h-[3.5rem] items-center justify-between gap-3 rounded-lg border border-subtle bg-surface-subtle/60 px-3 py-2 transition-colors duration-150",
                      highlighted && "border-accent ring-2 ring-[var(--accent-primary)]/40"
                    )}
                  >
                    <div className="flex min-w-0 items-start gap-2.5">
                      <BookOpen
                        className="mt-0.5 h-4 w-4 shrink-0 text-content-accent"
                        aria-hidden="true"
                      />
                      <div className="min-w-0">
                        <p className="truncate text-sm font-medium text-content-primary">
                          {source.resolutionStatus === "unavailable"
                            ? "Source unavailable"
                            : source.title || "Loading Upwrite article…"}
                        </p>
                        <p className="truncate text-xs text-content-muted">
                          Upwrite article
                          {source.author?.name ? ` · by ${source.author.name}` : ""}
                          {source.readingTimeMinutes ? ` · ${source.readingTimeMinutes} min read` : ""}
                        </p>
                      </div>
                    </div>

                    <div className="flex shrink-0 items-center gap-1">
                      {articleHref ? (
                        <a
                          href={articleHref}
                          target="_blank"
                          rel="noopener noreferrer"
                          aria-label={`Open ${source.title || "Upwrite article"} in new tab`}
                          className="inline-flex h-8 w-8 items-center justify-center rounded-md text-content-muted transition-colors hover:bg-surface-hover hover:text-content-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--focus-ring)]"
                        >
                          <ExternalLink className="h-3.5 w-3.5" aria-hidden="true" />
                        </a>
                      ) : null}
                      <Button
                        type="button"
                        variant="ghost"
                        size="icon"
                        aria-label={`Remove ${source.title || "Upwrite article"} source`}
                        onClick={() => onRemoveSource(source.sourceId)}
                        className="h-8 w-8 text-content-muted hover:text-danger"
                      >
                        <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                      </Button>
                    </div>
                  </motion.li>
                );
              }

              const isEditing = editingSourceId === source.sourceId;

              return (
                <motion.li
                  key={source.sourceId}
                  initial={reducedMotion ? { opacity: 0 } : { opacity: 0, y: 4 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={reducedMotion ? { opacity: 0 } : { opacity: 0, y: -4 }}
                  transition={
                    reducedMotion
                      ? { duration: MOTION_DURATION.reducedFade }
                      : { duration: 0.18, ease: MOTION_EASE }
                  }
                  className={cn(
                    "flex min-h-[3.5rem] items-start justify-between gap-3 rounded-lg border border-subtle bg-surface-subtle/60 px-3 py-2 transition-colors duration-150",
                    highlighted && "border-accent ring-2 ring-[var(--accent-primary)]/40"
                  )}
                >
                  <div className="flex min-w-0 flex-1 items-start gap-2.5">
                    <Globe
                      className="mt-0.5 h-4 w-4 shrink-0 text-content-muted"
                      aria-hidden="true"
                    />
                    <div className="min-w-0 flex-1">
                      {isEditing ? (
                        <div className="flex items-center gap-1.5">
                          <input
                            type="text"
                            maxLength={160}
                            value={editingTitleValue}
                            onChange={(event) => setEditingTitleValue(event.target.value)}
                            onKeyDown={(event) => {
                              if (event.key === "Enter") {
                                event.preventDefault();
                                event.stopPropagation();
                                saveEditedTitle(source.sourceId);
                              } else if (event.key === "Escape") {
                                event.preventDefault();
                                event.stopPropagation();
                                setEditingSourceId(null);
                              }
                            }}
                            aria-label="Edit source title"
                            className="h-7 min-w-0 flex-1 rounded-sm border border-subtle bg-surface px-2 text-xs text-content-primary focus:border-accent focus:outline-none"
                          />
                          <Button
                            type="button"
                            variant="secondary"
                            size="icon"
                            aria-label="Save title"
                            onClick={() => saveEditedTitle(source.sourceId)}
                            className="h-7 w-7"
                          >
                            <Check className="h-3.5 w-3.5" aria-hidden="true" />
                          </Button>
                          <Button
                            type="button"
                            variant="ghost"
                            size="icon"
                            aria-label="Cancel editing title"
                            onClick={() => setEditingSourceId(null)}
                            className="h-7 w-7"
                          >
                            <X className="h-3.5 w-3.5" aria-hidden="true" />
                          </Button>
                        </div>
                      ) : (
                        <p className="truncate text-sm font-medium text-content-primary">
                          {source.title || source.hostname}
                        </p>
                      )}

                      <p className="truncate text-xs text-content-muted">
                        {source.hostname}
                        {source.authorName ? ` · ${source.authorName}` : ""}
                        {source.previewStatus === "loading" ? " · Loading preview…" : ""}
                        {source.previewStatus === "unavailable"
                          ? ` · ${source.previewMessage || "Preview unavailable. Your source is attached."}`
                          : ""}
                      </p>
                    </div>
                  </div>

                  <div className="flex shrink-0 items-center gap-1">
                    {!isEditing ? (
                      <Button
                        type="button"
                        variant="ghost"
                        size="icon"
                        aria-label={`Edit display title for ${source.hostname}`}
                        onClick={() => startEditingTitle(source.sourceId, source.title || source.hostname)}
                        className="h-8 w-8 text-content-muted hover:text-content-primary"
                      >
                        <Pencil className="h-3.5 w-3.5" aria-hidden="true" />
                      </Button>
                    ) : null}
                    {isSafeExternalHref(source.url) ? (
                      <a
                        href={source.url}
                        target="_blank"
                        rel="noopener noreferrer"
                        referrerPolicy="no-referrer"
                        aria-label={`Open ${source.title || source.hostname} in new tab`}
                        className="inline-flex h-8 w-8 items-center justify-center rounded-md text-content-muted transition-colors hover:bg-surface-hover hover:text-content-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--focus-ring)]"
                      >
                        <ExternalLink className="h-3.5 w-3.5" aria-hidden="true" />
                      </a>
                    ) : null}
                    <Button
                      type="button"
                      variant="ghost"
                      size="icon"
                      aria-label={`Remove ${source.title || source.hostname} source`}
                      onClick={() => onRemoveSource(source.sourceId)}
                      className="h-8 w-8 text-content-muted hover:text-danger"
                    >
                      <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                    </Button>
                  </div>
                </motion.li>
              );
            })}
          </AnimatePresence>
        </ul>
      ) : null}
    </div>
  );
};
