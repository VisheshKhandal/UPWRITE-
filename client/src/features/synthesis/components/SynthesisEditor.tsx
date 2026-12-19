import { useRef, useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import {
  ArrowDown,
  ArrowUp,
  BookOpen,
  Eye,
  HelpCircle,
  ListChecks,
  Pencil,
  Plus,
  Quote,
  Sparkles,
  Trash2,
  UserCheck,
  X
} from "lucide-react";
import { ReaderMarkdown } from "../../../components/article/ReaderMarkdown";
import { Button } from "../../../components/ui/Button";
import { FloatingDropdown } from "../../../components/ui/FloatingDropdown";
import { MOTION_EASE, useReducedMotionPreference } from "../../../motion/system";
import { cn } from "../../../utils/cn";
import type {
  HydratedSourceItem,
  SynthesisDocument,
  SynthesisEditorSelection,
  SynthesisSection
} from "../synthesis.types";
import {
  CONTENT_ORIGIN_LABELS,
  createLocalId,
  ensureCitationForSourceItem,
  getSourceItemPreviewText,
  getSynthesisWordCount
} from "../utils/synthesis.utils";
import { AutoGrowTextarea } from "./AutoGrowTextarea";
import { CitationList } from "./CitationReference";
import { ReflectionSection } from "./ReflectionSection";

interface SynthesisEditorProps {
  draft: SynthesisDocument;
  hydratedSources: HydratedSourceItem[];
  activeSectionId: string | null;
  activeSelection?: SynthesisEditorSelection | null;
  readOnly?: boolean;
  onSelectActiveSection: (sectionId: string) => void;
  onSelectionChange?: (selection: SynthesisEditorSelection | null) => void;
  onAskAiAboutSelection?: (selection: SynthesisEditorSelection) => void;
  onChangeDraft: (updater: (prev: SynthesisDocument) => SynthesisDocument) => void;
}

export function SynthesisEditor({
  draft,
  hydratedSources,
  activeSectionId,
  activeSelection,
  readOnly = false,
  onSelectActiveSection,
  onSelectionChange,
  onAskAiAboutSelection,
  onChangeDraft
}: SynthesisEditorProps) {
  const reducedMotion = useReducedMotionPreference();
  const [previewSections, setPreviewSections] = useState<Record<string, boolean>>({});
  const [addingTag, setAddingTag] = useState(false);
  const [tagInput, setTagInput] = useState("");
  const [newTakeaway, setNewTakeaway] = useState("");
  const [newQuestion, setNewQuestion] = useState("");
  const [citeMenuSectionId, setCiteMenuSectionId] = useState<string | null>(null);
  const citeButtonRefs = useRef<Record<string, HTMLButtonElement | null>>({});

  const tags = draft.tags ?? [];
  const sections = draft.sections ?? [];
  const takeaways = draft.takeaways ?? [];
  const openQuestions = draft.openQuestions ?? [];
  const citations = draft.citations ?? [];
  const reflectionAnswers = draft.reflectionAnswers ?? [];
  const wordCount = getSynthesisWordCount(sections, draft.description, draft.reflection);
  const sourceItemsCount = (draft.sourceItems ?? []).length;
  const sectionsCount = sections.length;

  const captureSelectionFromTextarea = (
    sectionId: string,
    target: HTMLTextAreaElement
  ) => {
    if (!onSelectionChange || readOnly) return;
    const start = target.selectionStart ?? 0;
    const end = target.selectionEnd ?? 0;
    if (end <= start) {
      return;
    }
    const text = target.value.slice(start, end).trim();
    if (text.length >= 6) {
      onSelectionChange({
        sectionId,
        start,
        end,
        text: text.slice(0, 2000)
      });
    }
  };

  const toggleSectionPreview = (sectionId: string) => {
    setPreviewSections((prev) => ({ ...prev, [sectionId]: !prev[sectionId] }));
  };

  const updateSection = (
    sectionId: string,
    fn: (section: SynthesisSection) => SynthesisSection
  ) => {
    onChangeDraft((prev) => ({
      ...prev,
      sections: prev.sections.map((section) =>
        section.id === sectionId ? fn(section) : section
      )
    }));
  };

  const handleMoveSection = (index: number, direction: -1 | 1) => {
    const target = index + direction;
    if (target < 0 || target >= draft.sections.length) return;
    onChangeDraft((prev) => {
      const next = [...prev.sections];
      const [moved] = next.splice(index, 1);
      next.splice(target, 0, moved);
      return {
        ...prev,
        sections: next.map((section, pos) => ({ ...section, position: pos }))
      };
    });
  };

  const handleDeleteSection = (sectionId: string) => {
    onChangeDraft((prev) => ({
      ...prev,
      sections: prev.sections
        .filter((s) => s.id !== sectionId)
        .map((s, pos) => ({ ...s, position: pos }))
    }));
  };

  const handleAddSection = () => {
    const sectionId = createLocalId("sec");
    onChangeDraft((prev) => ({
      ...prev,
      sections: [
        ...(prev.sections ?? []),
        {
          id: sectionId,
          heading: `Section ${(prev.sections ?? []).length + 1}`,
          content: "",
          contentOrigin: "user",
          citationIds: [],
          position: (prev.sections ?? []).length
        }
      ]
    }));
    onSelectActiveSection(sectionId);
  };

  const handleAttachCitation = (sectionId: string, sourceItem: HydratedSourceItem) => {
    onChangeDraft((prev) => {
      const { citations, citationId } = ensureCitationForSourceItem(prev.citations, sourceItem);
      return {
        ...prev,
        citations,
        sections: prev.sections.map((section) => {
          if (section.id !== sectionId) return section;
          if (section.citationIds.includes(citationId)) return section;
          return {
            ...section,
            citationIds: [...section.citationIds, citationId]
          };
        })
      };
    });
  };

  const handleDetachCitation = (sectionId: string, citationId: string) => {
    onChangeDraft((prev) => ({
      ...prev,
      sections: prev.sections.map((section) =>
        section.id === sectionId
          ? {
              ...section,
              citationIds: section.citationIds.filter((id) => id !== citationId)
            }
          : section
      )
    }));
  };

  const commitTag = () => {
    const cleaned = tagInput.trim().toLowerCase().replace(/^#/, "");
    if (cleaned && !draft.tags.includes(cleaned) && draft.tags.length < 10) {
      onChangeDraft((prev) => ({ ...prev, tags: [...prev.tags, cleaned] }));
    }
    setTagInput("");
    setAddingTag(false);
  };

  const handleAddTakeaway = () => {
    const trimmed = newTakeaway.trim();
    if (!trimmed) return;
    onChangeDraft((prev) => ({
      ...prev,
      takeaways: [...prev.takeaways, trimmed]
    }));
    setNewTakeaway("");
  };

  const handleAddQuestion = () => {
    const trimmed = newQuestion.trim();
    if (!trimmed) return;
    onChangeDraft((prev) => ({
      ...prev,
      openQuestions: [...prev.openQuestions, trimmed]
    }));
    setNewQuestion("");
  };

  return (
    <div className="mx-auto w-full max-w-[48rem] space-y-8 pb-2 pt-2 sm:pt-3">
      {/* Editorial Document Title & Framing Thesis */}
      <header className="space-y-4">
        <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-content-muted tabular-nums">
          <span className="inline-flex items-center gap-1.5 font-medium text-content-accent">
            <BookOpen className="h-3.5 w-3.5" aria-hidden="true" />
            {sourceItemsCount} {sourceItemsCount === 1 ? "source item" : "source items"}
          </span>
          <span aria-hidden="true">·</span>
          <span>
            {sectionsCount} {sectionsCount === 1 ? "section" : "sections"}
          </span>
          <span aria-hidden="true">·</span>
          <span>
            {wordCount} {wordCount === 1 ? "word" : "words"}
          </span>
        </div>

        <div>
          <label htmlFor="synthesis-title-input" className="sr-only">
            Synthesis title
          </label>
          <input
            id="synthesis-title-input"
            type="text"
            value={draft.title}
            disabled={readOnly}
            onChange={(event) =>
              onChangeDraft((prev) => ({ ...prev, title: event.target.value }))
            }
            placeholder="Untitled Synthesis…"
            className="w-full bg-transparent font-editorial text-[2.25rem] font-semibold leading-[1.12] tracking-[-0.025em] text-content-primary placeholder:text-content-muted/45 focus:outline-none sm:text-[2.75rem]"
          />
        </div>

        <div>
          <label htmlFor="synthesis-overview-input" className="sr-only">
            Brief thesis or framing question
          </label>
          <AutoGrowTextarea
            id="synthesis-overview-input"
            value={draft.description ?? ""}
            disabled={readOnly}
            minRows={1}
            onChange={(event) =>
              onChangeDraft((prev) => ({ ...prev, description: event.target.value }))
            }
            placeholder="Frame the central question or idea tying your sources together…"
            className="text-[1.0625rem] leading-[1.6] text-content-secondary"
          />
        </div>

        {/* Restrained inline tags strip */}
        <div className="flex flex-wrap items-center gap-1.5 pt-1">
          {tags.map((tag) => (
            <span
              key={tag}
              className="synthesis-card inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-xs text-content-secondary"
            >
              <span className="text-content-accent">#</span>
              {tag}
              {!readOnly ? (
                <button
                  type="button"
                  aria-label={`Remove tag ${tag}`}
                  onClick={() =>
                    onChangeDraft((prev) => ({
                      ...prev,
                      tags: (prev.tags ?? []).filter((item) => item !== tag)
                    }))
                  }
                  className="ml-0.5 text-content-muted hover:text-content-primary"
                >
                  <X className="h-3 w-3" aria-hidden="true" />
                </button>
              ) : null}
            </span>
          ))}

          {!readOnly && tags.length < 10 ? (
            addingTag ? (
              <input
                type="text"
                value={tagInput}
                autoFocus
                onChange={(event) => setTagInput(event.target.value)}
                onKeyDown={(event) => {
                  if (event.key === "Enter" || event.key === ",") {
                    event.preventDefault();
                    commitTag();
                  } else if (event.key === "Escape") {
                    setTagInput("");
                    setAddingTag(false);
                  }
                }}
                onBlur={commitTag}
                placeholder="topic-tag"
                aria-label="New topic tag"
                className="synthesis-input-clean h-6 w-28 rounded-full px-2.5 text-xs"
              />
            ) : (
              <button
                type="button"
                onClick={() => setAddingTag(true)}
                className="inline-flex items-center gap-1 rounded-full border border-dashed border-subtle px-2.5 py-0.5 text-[11px] font-medium text-content-muted transition-colors hover:border-strong hover:text-content-primary"
              >
                <Plus className="h-3 w-3" aria-hidden="true" />
                Add tag
              </button>
            )
          ) : null}
        </div>
      </header>

      {/* Borderless Living Document Sections */}
      <section aria-label="Document sections" className="space-y-3">
        {sections.length === 0 ? (
          <div className="synthesis-card rounded-2xl p-8 text-center space-y-3">
            <p className="font-editorial text-xl font-semibold text-content-primary">
              Shape your understanding section by section
            </p>
            <p className="mx-auto max-w-md text-sm leading-relaxed text-content-secondary">
              Write directly onto the canvas below, or open the Assistant drawer to structure your attached highlights with AI.
            </p>
            {!readOnly ? (
              <div className="pt-2">
                <Button type="button" onClick={handleAddSection} className="gap-1.5 rounded-full">
                  <Plus className="h-4 w-4" aria-hidden="true" />
                  Write first section
                </Button>
              </div>
            ) : null}
          </div>
        ) : (
          <AnimatePresence initial={false} mode="popLayout">
            {sections.map((section, idx) => {
              const isActive = activeSectionId === section.id;
              const isPreview = Boolean(previewSections[section.id]);
              const sectionCitations = section.citationIds ?? [];

              return (
                <motion.article
                  key={section.id}
                  id={`synthesis-section-${section.id}`}
                  layout={reducedMotion ? false : "position"}
                  initial={reducedMotion ? false : { opacity: 0, y: 10 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={reducedMotion ? { opacity: 0 } : { opacity: 0, y: -6 }}
                  transition={{ duration: reducedMotion ? 0.08 : 0.22, ease: MOTION_EASE.out }}
                  onFocus={() => onSelectActiveSection(section.id)}
                  onClick={() => onSelectActiveSection(section.id)}
                  className={cn(
                    "synthesis-section-block group",
                    isActive && "synthesis-section-block-active"
                  )}
                >
                  {/* Whisper-quiet Section Header Controls */}
                  <div className="mb-2 flex flex-wrap items-center justify-between gap-2 text-[11px] text-content-muted">
                    <div className="flex items-center gap-2">
                      <span
                        className={cn(
                          "font-mono font-semibold tracking-wider",
                          isActive ? "text-content-accent" : "text-content-muted"
                        )}
                      >
                        {String(idx + 1).padStart(2, "0")}
                      </span>
                      <span
                        className={cn(
                          "inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[10.5px] font-medium",
                          section.contentOrigin === "ai"
                            ? "bg-accent-subtle text-content-accent"
                            : "text-content-muted"
                        )}
                      >
                        {section.contentOrigin === "user" ? (
                          <UserCheck className="h-3 w-3" aria-hidden="true" />
                        ) : (
                          <Sparkles className="h-3 w-3 text-content-accent" aria-hidden="true" />
                        )}
                        {CONTENT_ORIGIN_LABELS[section.contentOrigin]}
                      </span>
                    </div>

                    <div
                      className={cn(
                        "flex items-center gap-1 transition-opacity duration-150",
                        isActive
                          ? "opacity-100"
                          : "opacity-80 sm:opacity-45 sm:group-hover:opacity-100 sm:group-focus-within:opacity-100"
                      )}
                    >
                      {!readOnly && hydratedSources.length > 0 ? (
                        <>
                          <button
                            ref={(node) => {
                              citeButtonRefs.current[section.id] = node;
                            }}
                            type="button"
                            onClick={() =>
                              setCiteMenuSectionId((curr) =>
                                curr === section.id ? null : section.id
                              )
                            }
                            aria-expanded={citeMenuSectionId === section.id}
                            className="inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-[11px] font-medium text-content-secondary transition-colors hover:bg-surface-hover hover:text-content-primary"
                          >
                            <Quote className="h-3 w-3 text-content-accent" aria-hidden="true" />
                            Cite
                          </button>
                          <FloatingDropdown
                            isOpen={citeMenuSectionId === section.id}
                            onClose={() => setCiteMenuSectionId(null)}
                            triggerRef={{ current: citeButtonRefs.current[section.id] ?? null }}
                            align="right"
                            minWidth="w-72"
                          >
                            <div className="max-h-64 overflow-y-auto p-1.5 text-xs">
                              <p className="px-2 py-1 text-[10px] font-semibold uppercase tracking-wider text-content-muted">
                                Attach citation from sources
                              </p>
                              {hydratedSources.map((src) => (
                                <button
                                  key={src.itemId}
                                  type="button"
                                  onClick={() => {
                                    handleAttachCitation(section.id, src);
                                    setCiteMenuSectionId(null);
                                  }}
                                  className="flex w-full flex-col gap-0.5 rounded-lg px-2 py-1.5 text-left hover:bg-surface-hover"
                                >
                                  <span className="line-clamp-2 text-content-primary">
                                    {getSourceItemPreviewText(src)}
                                  </span>
                                  <span className="text-[10px] text-content-muted">
                                    {src.itemType === "note" ? "Private note" : "Highlight"} ·{" "}
                                    {src.article?.title ?? "Article"}
                                  </span>
                                </button>
                              ))}
                            </div>
                          </FloatingDropdown>
                        </>
                      ) : null}

                      <button
                        type="button"
                        onClick={() => toggleSectionPreview(section.id)}
                        aria-label={isPreview ? "Edit markdown" : "Preview rendered markdown"}
                        className="inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-[11px] font-medium text-content-muted transition-colors hover:bg-surface-hover hover:text-content-primary"
                      >
                        {isPreview ? (
                          <>
                            <Pencil className="h-3 w-3" aria-hidden="true" />
                            Edit
                          </>
                        ) : (
                          <>
                            <Eye className="h-3 w-3" aria-hidden="true" />
                            Preview
                          </>
                        )}
                      </button>

                      {!readOnly ? (
                        <>
                          <button
                            type="button"
                            disabled={idx === 0}
                            onClick={() => handleMoveSection(idx, -1)}
                            aria-label="Move section up"
                            className="grid h-6 w-6 place-items-center rounded-full text-content-muted transition-colors hover:bg-surface-hover hover:text-content-primary disabled:opacity-25"
                          >
                            <ArrowUp className="h-3.5 w-3.5" aria-hidden="true" />
                          </button>
                          <button
                            type="button"
                            disabled={idx === draft.sections.length - 1}
                            onClick={() => handleMoveSection(idx, 1)}
                            aria-label="Move section down"
                            className="grid h-6 w-6 place-items-center rounded-full text-content-muted transition-colors hover:bg-surface-hover hover:text-content-primary disabled:opacity-25"
                          >
                            <ArrowDown className="h-3.5 w-3.5" aria-hidden="true" />
                          </button>
                          <button
                            type="button"
                            onClick={() => handleDeleteSection(section.id)}
                            aria-label={`Delete section ${section.heading || idx + 1}`}
                            className="grid h-6 w-6 place-items-center rounded-full text-content-muted transition-colors hover:bg-red-500/10 hover:text-red-400"
                          >
                            <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                          </button>
                        </>
                      ) : null}
                    </div>
                  </div>

                  {/* Section Editorial Heading */}
                  <input
                    type="text"
                    value={section.heading}
                    disabled={readOnly}
                    onChange={(event) => {
                      const value = event.target.value;
                      updateSection(section.id, (curr) => ({
                        ...curr,
                        heading: value,
                        contentOrigin: curr.contentOrigin === "ai" ? "mixed" : curr.contentOrigin
                      }));
                    }}
                    placeholder="Section heading…"
                    className="mb-3 w-full bg-transparent font-editorial text-[1.375rem] font-semibold leading-snug tracking-tight text-content-primary placeholder:text-content-muted/45 focus:outline-none sm:text-[1.5rem]"
                  />

                  {/* Borderless Fluid Writing Surface or Markdown Preview */}
                  {isPreview ? (
                    <div className="reading-prose text-[15.5px] leading-[1.78]">
                      <ReaderMarkdown content={section.content || "_No content yet._"} />
                    </div>
                  ) : (
                    <div className="space-y-2">
                      <AutoGrowTextarea
                        value={section.content}
                        disabled={readOnly}
                        minRows={3}
                        onSelect={(event) =>
                          captureSelectionFromTextarea(section.id, event.currentTarget)
                        }
                        onMouseUp={(event) =>
                          captureSelectionFromTextarea(section.id, event.currentTarget)
                        }
                        onKeyUp={(event) =>
                          captureSelectionFromTextarea(section.id, event.currentTarget)
                        }
                        onChange={(event) => {
                          const value = event.target.value;
                          if (activeSelection?.sectionId === section.id) {
                            onSelectionChange?.(null);
                          }
                          updateSection(section.id, (curr) => ({
                            ...curr,
                            content: value,
                            contentOrigin: curr.contentOrigin === "ai" ? "mixed" : curr.contentOrigin
                          }));
                        }}
                        placeholder="Write your explanation, connect evidence across sources, or note open tensions (Markdown supported)…"
                        className="text-[15.5px] leading-[1.78]"
                      />

                      {!readOnly &&
                      activeSelection?.sectionId === section.id &&
                      onAskAiAboutSelection ? (
                        <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-[var(--border-accent)]/40 bg-[var(--accent-primary)]/10 px-3 py-1.5 text-[11px]">
                          <span className="min-w-0 flex-1 truncate text-content-secondary">
                            Selected:{" "}
                            <span className="font-medium text-content-primary">
                              “{activeSelection.text.slice(0, 72)}
                              {activeSelection.text.length > 72 ? "…" : ""}”
                            </span>
                          </span>
                          <div className="flex shrink-0 items-center gap-1.5">
                            <button
                              type="button"
                              onClick={() => onAskAiAboutSelection(activeSelection)}
                              className="inline-flex items-center gap-1 rounded-full bg-[var(--accent-primary)] px-2.5 py-0.5 font-semibold text-[var(--text-on-accent)] transition-opacity hover:opacity-90"
                            >
                              <Sparkles className="h-3 w-3" aria-hidden="true" />
                              Ask AI
                            </button>
                            <button
                              type="button"
                              onClick={() => onSelectionChange?.(null)}
                              aria-label="Clear text selection"
                              className="text-content-muted hover:text-content-primary"
                            >
                              <X className="h-3.5 w-3.5" aria-hidden="true" />
                            </button>
                          </div>
                        </div>
                      ) : null}
                    </div>
                  )}

                  {/* Linked Inline Citations */}
                  {sectionCitations.length > 0 ? (
                    <div className="mt-3 pt-2">
                      <CitationList
                        citations={citations}
                        citationIds={sectionCitations}
                        onRemoveCitation={
                          readOnly
                            ? undefined
                            : (citationId) => handleDetachCitation(section.id, citationId)
                        }
                      />
                    </div>
                  ) : null}
                </motion.article>
              );
            })}
          </AnimatePresence>
        )}

        {/* Restrained hairline Add Section divider */}
        {!readOnly && draft.sections.length > 0 ? (
          <div className="flex items-center gap-3 pt-3">
            <div className="h-px flex-1 bg-[var(--border-subtle)]/70" aria-hidden="true" />
            <button
              type="button"
              onClick={handleAddSection}
              className="synthesis-card inline-flex items-center gap-1.5 rounded-full px-4 py-1.5 text-xs font-medium text-content-secondary transition-all hover:border-accent hover:text-content-accent focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--focus-ring)]"
            >
              <Plus className="h-3.5 w-3.5 text-content-accent" aria-hidden="true" />
              Add section
            </button>
            <div className="h-px flex-1 bg-[var(--border-subtle)]/70" aria-hidden="true" />
          </div>
        ) : null}
      </section>

      {/* Generous Full-Width Key Takeaways & Open Questions Lists */}
      <section className="space-y-8 border-t border-subtle pt-8">
        <div className="space-y-3">
          <h3 className="flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-[0.16em] text-content-muted">
            <ListChecks className="h-3.5 w-3.5 text-content-accent" aria-hidden="true" />
            Key Takeaways ({takeaways.length})
          </h3>
          <div className="space-y-2.5">
            {takeaways.map((item, idx) => (
              <div
                key={idx}
                className="synthesis-card flex items-start gap-3 rounded-2xl px-4 py-3 text-sm"
              >
                <span className="mt-1 font-mono text-xs font-semibold text-content-accent">
                  {idx + 1}.
                </span>
                <AutoGrowTextarea
                  value={item}
                  disabled={readOnly}
                  minRows={1}
                  aria-label={`Key takeaway ${idx + 1}`}
                  onChange={(event) => {
                    const value = event.target.value;
                    onChangeDraft((prev) => ({
                      ...prev,
                      takeaways: (prev.takeaways ?? []).map((entry, i) =>
                        i === idx ? value : entry
                      )
                    }));
                  }}
                  className="flex-1 text-sm leading-relaxed"
                />
                {!readOnly ? (
                  <button
                    type="button"
                    aria-label="Remove takeaway"
                    onClick={() =>
                      onChangeDraft((prev) => ({
                        ...prev,
                        takeaways: (prev.takeaways ?? []).filter((_, i) => i !== idx)
                      }))
                    }
                    className="mt-1 text-content-muted hover:text-content-primary"
                  >
                    <X className="h-3.5 w-3.5" aria-hidden="true" />
                  </button>
                ) : null}
              </div>
            ))}
            {!readOnly ? (
              <div className="synthesis-input-clean flex items-end gap-2 rounded-2xl px-4 py-2.5">
                <AutoGrowTextarea
                  value={newTakeaway}
                  minRows={1}
                  onChange={(event) => setNewTakeaway(event.target.value)}
                  onKeyDown={(event) => {
                    if (event.key === "Enter" && !event.shiftKey) {
                      event.preventDefault();
                      handleAddTakeaway();
                    }
                  }}
                  placeholder="+ Write a complete takeaway in full sentences (Enter to add)…"
                  aria-label="Add key takeaway"
                  className="flex-1 text-sm leading-relaxed"
                />
                {newTakeaway.trim() ? (
                  <Button
                    type="button"
                    size="sm"
                    variant="secondary"
                    onClick={handleAddTakeaway}
                    className="h-8 shrink-0 rounded-full px-3.5 text-xs"
                  >
                    Add
                  </Button>
                ) : null}
              </div>
            ) : null}
          </div>
        </div>

        <div className="space-y-3">
          <h3 className="flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-[0.16em] text-content-muted">
            <HelpCircle className="h-3.5 w-3.5 text-content-accent" aria-hidden="true" />
            Open Questions ({openQuestions.length})
          </h3>
          <div className="space-y-2.5">
            {openQuestions.map((item, idx) => (
              <div
                key={idx}
                className="synthesis-card flex items-start gap-3 rounded-2xl px-4 py-3 text-sm"
              >
                <span className="mt-1 font-mono text-xs font-semibold text-content-muted">
                  ?
                </span>
                <AutoGrowTextarea
                  value={item}
                  disabled={readOnly}
                  minRows={1}
                  aria-label={`Open question ${idx + 1}`}
                  onChange={(event) => {
                    const value = event.target.value;
                    onChangeDraft((prev) => ({
                      ...prev,
                      openQuestions: (prev.openQuestions ?? []).map((entry, i) =>
                        i === idx ? value : entry
                      )
                    }));
                  }}
                  className="flex-1 text-sm leading-relaxed"
                />
                {!readOnly ? (
                  <button
                    type="button"
                    aria-label="Remove question"
                    onClick={() =>
                      onChangeDraft((prev) => ({
                        ...prev,
                        openQuestions: (prev.openQuestions ?? []).filter((_, i) => i !== idx)
                      }))
                    }
                    className="mt-1 text-content-muted hover:text-content-primary"
                  >
                    <X className="h-3.5 w-3.5" aria-hidden="true" />
                  </button>
                ) : null}
              </div>
            ))}
            {!readOnly ? (
              <div className="synthesis-input-clean flex items-end gap-2 rounded-2xl px-4 py-2.5">
                <AutoGrowTextarea
                  value={newQuestion}
                  minRows={1}
                  onChange={(event) => setNewQuestion(event.target.value)}
                  onKeyDown={(event) => {
                    if (event.key === "Enter" && !event.shiftKey) {
                      event.preventDefault();
                      handleAddQuestion();
                    }
                  }}
                  placeholder="+ Add an open question or unresolved tension (Enter to add)…"
                  aria-label="Add unresolved question"
                  className="flex-1 text-sm leading-relaxed"
                />
                {newQuestion.trim() ? (
                  <Button
                    type="button"
                    size="sm"
                    variant="secondary"
                    onClick={handleAddQuestion}
                    className="h-8 shrink-0 rounded-full px-3.5 text-xs"
                  >
                    Add
                  </Button>
                ) : null}
              </div>
            ) : null}
          </div>
        </div>
      </section>

      {/* Personal Reflection */}
      <ReflectionSection
        reflection={draft.reflection ?? ""}
        reflectionPublic={Boolean(draft.reflectionPublic)}
        reflectionAnswers={reflectionAnswers}
        readOnly={readOnly}
        onChangeReflection={(value) =>
          onChangeDraft((prev) => ({ ...prev, reflection: value }))
        }
        onChangeReflectionPublic={(value) =>
          onChangeDraft((prev) => ({ ...prev, reflectionPublic: value }))
        }
        onChangeAnswer={(promptId, question, answer) =>
          onChangeDraft((prev) => {
            const existing = prev.reflectionAnswers ?? [];
            const exists = existing.some((item) => item.promptId === promptId);
            const next = exists
              ? existing.map((item) =>
                  item.promptId === promptId
                    ? { ...item, prompt: question, question, answer }
                    : item
                )
              : [...existing, { promptId, prompt: question, question, answer }];
            return { ...prev, reflectionAnswers: next };
          })
        }
      />
    </div>
  );
}
