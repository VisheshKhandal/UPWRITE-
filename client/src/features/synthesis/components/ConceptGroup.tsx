import { useRef, useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import { ArrowRight, Check, GitMerge, Pencil, Plus, Split, Trash2, X } from "lucide-react";
import { FloatingDropdown } from "../../../components/ui/FloatingDropdown";
import { MOTION_EASE, useReducedMotionPreference } from "../../../motion/system";
import { cn } from "../../../utils/cn";
import type { HydratedSourceItem, SynthesisConcept } from "../synthesis.types";
import { getSourceItemPreviewText } from "../utils/synthesis.utils";

interface ConceptGroupProps {
  concept: SynthesisConcept;
  otherConcepts: SynthesisConcept[];
  hydratedSources: HydratedSourceItem[];
  readOnly?: boolean;
  onAccept: (id: string) => void;
  onReject: (id: string) => void;
  onRename: (id: string, name: string, description?: string) => void;
  onToggleSourceItem: (conceptId: string, itemId: string) => void;
  onMoveItemToConcept: (fromConceptId: string, toConceptId: string, itemId: string) => void;
  onMergeInto: (sourceConceptId: string, targetConceptId: string) => void;
  onSplit: (conceptId: string) => void;
  onDelete: (conceptId: string) => void;
}

export function ConceptGroup({
  concept,
  otherConcepts,
  hydratedSources,
  readOnly = false,
  onAccept,
  onReject,
  onRename,
  onToggleSourceItem,
  onMoveItemToConcept,
  onMergeInto,
  onSplit,
  onDelete
}: ConceptGroupProps) {
  const reducedMotion = useReducedMotionPreference();
  const [editing, setEditing] = useState(false);
  const [nameInput, setNameInput] = useState(concept.name);
  const [descInput, setDescInput] = useState(concept.description ?? "");
  const [showAssign, setShowAssign] = useState(false);
  const [mergeOpen, setMergeOpen] = useState(false);
  const [movingItemId, setMovingItemId] = useState<string | null>(null);
  const mergeBtnRef = useRef<HTMLButtonElement | null>(null);
  const moveRefs = useRef<Record<string, HTMLButtonElement | null>>({});

  const attachedSources = hydratedSources.filter((item) =>
    concept.sourceItemIds.includes(item.itemId)
  );
  const unattachedSources = hydratedSources.filter(
    (item) => !concept.sourceItemIds.includes(item.itemId)
  );

  const isSuggested = concept.status === "suggested";

  const handleSaveEdit = (event: React.FormEvent) => {
    event.preventDefault();
    if (!nameInput.trim()) return;
    onRename(concept.id, nameInput.trim(), descInput.trim() || undefined);
    setEditing(false);
  };

  return (
    <motion.div
      layout={reducedMotion ? false : "position"}
      initial={reducedMotion ? false : { opacity: 0, y: 6 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: reducedMotion ? 0.08 : 0.18, ease: MOTION_EASE.out }}
      className={cn(
        "rounded-2xl p-3.5 text-xs",
        isSuggested ? "synthesis-ai-callout" : "synthesis-card"
      )}
    >
      {editing ? (
        <form onSubmit={handleSaveEdit} className="space-y-2">
          <input
            type="text"
            value={nameInput}
            onChange={(event) => setNameInput(event.target.value)}
            className="synthesis-input-clean h-8 w-full rounded-lg px-2.5 text-xs font-medium"
            placeholder="Concept name"
            autoFocus
            required
          />
          <input
            type="text"
            value={descInput}
            onChange={(event) => setDescInput(event.target.value)}
            className="synthesis-input-clean h-8 w-full rounded-lg px-2.5 text-xs"
            placeholder="Short explanation (optional)"
          />
          <div className="flex justify-end gap-1.5">
            <button
              type="button"
              onClick={() => setEditing(false)}
              className="rounded-lg px-2.5 py-1 text-content-muted hover:text-content-primary"
            >
              Cancel
            </button>
            <button
              type="submit"
              className="rounded-lg bg-[var(--accent-primary)] px-3 py-1 font-medium text-[var(--text-on-accent)]"
            >
              Save
            </button>
          </div>
        </form>
      ) : (
        <div className="space-y-2.5">
          <div className="flex items-start justify-between gap-2">
            <div className="min-w-0 flex-1">
              <div className="flex flex-wrap items-center gap-1.5">
                <h4 className="font-editorial text-[15px] font-semibold text-content-primary">
                  {concept.name}
                </h4>
                <span
                  className={cn(
                    "rounded-full px-2 py-0.5 text-[10px] font-medium",
                    isSuggested
                      ? "bg-accent-subtle text-content-accent"
                      : "text-content-muted"
                  )}
                >
                  {isSuggested ? "Suggested" : concept.origin === "user" ? "Custom" : "Accepted"}
                </span>
              </div>
              {concept.description ? (
                <p className="mt-1 leading-relaxed text-content-secondary">{concept.description}</p>
              ) : null}
            </div>

            {!readOnly ? (
              <div className="flex shrink-0 items-center gap-1">
                {isSuggested ? (
                  <>
                    <button
                      type="button"
                      onClick={() => onAccept(concept.id)}
                      title="Accept concept"
                      aria-label={`Accept ${concept.name}`}
                      className="grid h-6 w-6 place-items-center rounded-full bg-accent-subtle text-content-accent transition-colors hover:bg-[var(--accent-primary)] hover:text-[var(--text-on-accent)]"
                    >
                      <Check className="h-3.5 w-3.5" aria-hidden="true" />
                    </button>
                    <button
                      type="button"
                      onClick={() => onReject(concept.id)}
                      title="Reject concept"
                      aria-label={`Reject ${concept.name}`}
                      className="grid h-6 w-6 place-items-center rounded-full text-content-muted hover:bg-red-500/10 hover:text-red-400"
                    >
                      <X className="h-3.5 w-3.5" aria-hidden="true" />
                    </button>
                  </>
                ) : (
                  <>
                    <button
                      type="button"
                      onClick={() => {
                        setNameInput(concept.name);
                        setDescInput(concept.description ?? "");
                        setEditing(true);
                      }}
                      title="Rename concept"
                      aria-label={`Rename ${concept.name}`}
                      className="grid h-6 w-6 place-items-center rounded-full text-content-muted hover:bg-surface-hover hover:text-content-primary"
                    >
                      <Pencil className="h-3 w-3" aria-hidden="true" />
                    </button>
                    {attachedSources.length >= 2 ? (
                      <button
                        type="button"
                        onClick={() => onSplit(concept.id)}
                        title="Split group in two"
                        aria-label={`Split ${concept.name}`}
                        className="grid h-6 w-6 place-items-center rounded-full text-content-muted hover:bg-surface-hover hover:text-content-primary"
                      >
                        <Split className="h-3 w-3" aria-hidden="true" />
                      </button>
                    ) : null}
                    <button
                      type="button"
                      onClick={() => onDelete(concept.id)}
                      title="Delete concept"
                      aria-label={`Delete ${concept.name}`}
                      className="grid h-6 w-6 place-items-center rounded-full text-content-muted hover:bg-red-500/10 hover:text-red-400"
                    >
                      <Trash2 className="h-3 w-3" aria-hidden="true" />
                    </button>
                  </>
                )}
              </div>
            ) : null}
          </div>

          {/* Linked highlights & notes */}
          {attachedSources.length > 0 ? (
            <div className="space-y-1.5">
              {attachedSources.map((item) => (
                <div
                  key={item.itemId}
                  className="synthesis-input-clean flex items-start justify-between gap-2 rounded-xl px-2.5 py-2"
                >
                  <p className="line-clamp-2 flex-1 text-[11px] leading-snug text-content-secondary">
                    {getSourceItemPreviewText(item)}
                  </p>
                  {!readOnly ? (
                    <div className="flex shrink-0 items-center gap-1">
                      {otherConcepts.length > 0 ? (
                        <>
                          <button
                            ref={(node) => {
                              moveRefs.current[item.itemId] = node;
                            }}
                            type="button"
                            onClick={() =>
                              setMovingItemId((curr) =>
                                curr === item.itemId ? null : item.itemId
                              )
                            }
                            aria-label="Move item to another concept"
                            className="inline-flex items-center gap-0.5 rounded-md px-1.5 py-0.5 text-[10px] font-medium text-content-muted hover:bg-surface-hover hover:text-content-primary"
                          >
                            Move
                            <ArrowRight className="h-2.5 w-2.5" aria-hidden="true" />
                          </button>
                          <FloatingDropdown
                            isOpen={movingItemId === item.itemId}
                            onClose={() => setMovingItemId(null)}
                            triggerRef={{ current: moveRefs.current[item.itemId] ?? null }}
                            align="right"
                            minWidth="min-w-[10rem]"
                          >
                            <div className="p-1 text-xs">
                              {otherConcepts.map((target) => (
                                <button
                                  key={target.id}
                                  type="button"
                                  onClick={() => {
                                    onMoveItemToConcept(concept.id, target.id, item.itemId);
                                    setMovingItemId(null);
                                  }}
                                  className="flex w-full items-center rounded-lg px-2.5 py-1.5 text-left text-content-primary hover:bg-surface-hover"
                                >
                                  {target.name}
                                </button>
                              ))}
                            </div>
                          </FloatingDropdown>
                        </>
                      ) : null}
                      <button
                        type="button"
                        onClick={() => onToggleSourceItem(concept.id, item.itemId)}
                        aria-label="Unlink from concept"
                        className="text-content-muted hover:text-content-primary"
                      >
                        <X className="h-3 w-3" aria-hidden="true" />
                      </button>
                    </div>
                  ) : null}
                </div>
              ))}
            </div>
          ) : null}

          {!readOnly ? (
            <div className="flex flex-wrap items-center justify-between gap-2 pt-0.5 text-[11px]">
              {unattachedSources.length > 0 ? (
                <button
                  type="button"
                  onClick={() => setShowAssign((prev) => !prev)}
                  className="inline-flex items-center gap-1 font-medium text-content-accent hover:underline"
                >
                  <Plus className="h-3 w-3" aria-hidden="true" />
                  {showAssign ? "Done linking" : "Link highlight/note"}
                </button>
              ) : (
                <span className="text-content-muted">All sources linked</span>
              )}

              {otherConcepts.length > 0 ? (
                <>
                  <button
                    ref={mergeBtnRef}
                    type="button"
                    onClick={() => setMergeOpen((prev) => !prev)}
                    className="inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[11px] text-content-muted hover:bg-surface-hover hover:text-content-primary"
                  >
                    <GitMerge className="h-3 w-3" aria-hidden="true" />
                    Merge…
                  </button>
                  <FloatingDropdown
                    isOpen={mergeOpen}
                    onClose={() => setMergeOpen(false)}
                    triggerRef={mergeBtnRef}
                    align="right"
                    minWidth="min-w-[11rem]"
                  >
                    <div className="p-1 text-xs">
                      <p className="px-2 py-1 text-[10px] font-semibold uppercase tracking-wider text-content-muted">
                        Merge into
                      </p>
                      {otherConcepts.map((target) => (
                        <button
                          key={target.id}
                          type="button"
                          onClick={() => {
                            onMergeInto(concept.id, target.id);
                            setMergeOpen(false);
                          }}
                          className="flex w-full items-center rounded-lg px-2.5 py-1.5 text-left text-content-primary hover:bg-surface-hover"
                        >
                          {target.name}
                        </button>
                      ))}
                    </div>
                  </FloatingDropdown>
                </>
              ) : null}
            </div>
          ) : null}

          <AnimatePresence initial={false}>
            {showAssign && !readOnly && unattachedSources.length > 0 ? (
              <motion.div
                initial={reducedMotion ? { opacity: 0 } : { opacity: 0, height: 0 }}
                animate={{ opacity: 1, height: "auto" }}
                exit={reducedMotion ? { opacity: 0 } : { opacity: 0, height: 0 }}
                transition={{ duration: reducedMotion ? 0.08 : 0.18, ease: MOTION_EASE.out }}
                className="overflow-hidden"
              >
                <div className="synthesis-input-clean max-h-36 space-y-1 overflow-y-auto rounded-xl p-2">
                  {unattachedSources.map((item) => (
                    <button
                      key={item.itemId}
                      type="button"
                      onClick={() => onToggleSourceItem(concept.id, item.itemId)}
                      className="flex w-full items-start gap-2 rounded-lg px-2 py-1.5 text-left text-[11px] text-content-secondary hover:bg-surface-hover hover:text-content-primary"
                    >
                      <Plus className="mt-0.5 h-3 w-3 shrink-0 text-content-accent" aria-hidden="true" />
                      <span className="line-clamp-2">{getSourceItemPreviewText(item)}</span>
                    </button>
                  ))}
                </div>
              </motion.div>
            ) : null}
          </AnimatePresence>
        </div>
      )}
    </motion.div>
  );
}
