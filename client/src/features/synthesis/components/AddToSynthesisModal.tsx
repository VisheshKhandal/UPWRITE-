import { useState } from "react";
import { ArrowRight, Highlighter, Lock, Plus, Sparkles } from "lucide-react";
import { useNavigate } from "react-router-dom";
import { useAppDispatch } from "../../../app/hooks";
import { Button } from "../../../components/ui/Button";
import { pushToast } from "../../../features/ui/uiSlice";
import { ModalDialog } from "../../../motion/overlays";
import { getErrorMessage } from "../../../utils/errors";
import {
  useCreateSynthesisMutation,
  useSynthesisDashboardQuery,
  useUpdateSynthesisSourcesMutation
} from "../synthesisApi";
import type { SourceSelectionInputItem } from "../synthesis.types";
import { formatRelativeSavedTime } from "../utils/synthesis.utils";

export interface SynthesisBridgeItem extends SourceSelectionInputItem {
  previewText: string;
  sourceTitle?: string;
}

interface AddToSynthesisModalProps {
  open: boolean;
  onClose: () => void;
  items: SynthesisBridgeItem[];
}

export function AddToSynthesisModal({
  open,
  onClose,
  items
}: AddToSynthesisModalProps) {
  const navigate = useNavigate();
  const dispatch = useAppDispatch();
  const [newTitle, setNewTitle] = useState("");

  const { data: dashboard, isLoading: draftsLoading } = useSynthesisDashboardQuery(
    { status: "draft", page: 1, limit: 8 },
    { skip: !open }
  );

  const [createSynthesis, createState] = useCreateSynthesisMutation();
  const [updateSources, updateState] = useUpdateSynthesisSourcesMutation();

  const drafts = dashboard?.items ?? [];
  const sourceInputs: SourceSelectionInputItem[] = items.map((item) => ({
    itemType: item.itemType,
    itemId: item.itemId,
    sourceId: item.sourceId
  }));

  const handleCreateNew = async (event: React.FormEvent) => {
    event.preventDefault();
    if (sourceInputs.length === 0) return;

    try {
      const result = await createSynthesis({
        title: newTitle.trim() || undefined,
        sourceItems: sourceInputs
      }).unwrap();
      dispatch(
        pushToast({
          title: "Synthesis draft created with your selection",
          tone: "success"
        })
      );
      setNewTitle("");
      onClose();
      navigate(`/synthesis/${result.synthesis._id}`);
    } catch (err) {
      dispatch(
        pushToast({
          title: getErrorMessage(err, "Could not create Synthesis draft."),
          tone: "error"
        })
      );
    }
  };

  const handleAddToExisting = async (synthesisId: string, title: string) => {
    if (sourceInputs.length === 0) return;
    try {
      await updateSources({
        id: synthesisId,
        body: {
          mode: "add",
          items: sourceInputs
        }
      }).unwrap();
      dispatch(
        pushToast({
          title: `Added to “${title || "Untitled Synthesis"}”`,
          tone: "success"
        })
      );
      onClose();
      navigate(`/synthesis/${synthesisId}`);
    } catch (err) {
      dispatch(
        pushToast({
          title: getErrorMessage(err, "Could not add items to Synthesis."),
          tone: "error"
        })
      );
    }
  };

  return (
    <ModalDialog
      open={open}
      onClose={onClose}
      eyebrow="Synthesis Workspace"
      title={`Send ${items.length} ${items.length === 1 ? "item" : "items"} to Synthesis`}
      description="Create a new Synthesis document or attach this material to an existing draft."
      maxWidthClassName="max-w-lg"
    >
      <div className="space-y-5 text-xs">
        <div className="synthesis-card max-h-36 space-y-2 overflow-y-auto rounded-2xl p-3">
          {items.map((item) => (
            <div key={`${item.itemType}:${item.itemId}`} className="flex items-start gap-2">
              {item.itemType === "highlight" ? (
                <Highlighter
                  className="mt-0.5 h-3.5 w-3.5 shrink-0 text-content-accent"
                  aria-hidden="true"
                />
              ) : (
                <Lock
                  className="mt-0.5 h-3.5 w-3.5 shrink-0 text-content-muted"
                  aria-hidden="true"
                />
              )}
              <div className="min-w-0 flex-1">
                <p className="line-clamp-2 text-content-primary">{item.previewText}</p>
                {item.sourceTitle ? (
                  <p className="truncate text-[11px] text-content-muted">{item.sourceTitle}</p>
                ) : null}
              </div>
            </div>
          ))}
        </div>

        <form onSubmit={(event) => void handleCreateNew(event)} className="space-y-2.5">
          <label
            htmlFor="add-synthesis-title"
            className="block font-semibold text-content-primary"
          >
            Start a new Synthesis
          </label>
          <div className="flex gap-2">
            <input
              id="add-synthesis-title"
              type="text"
              value={newTitle}
              onChange={(event) => setNewTitle(event.target.value)}
              placeholder="Optional working title…"
              className="synthesis-input-clean h-9 flex-1 rounded-xl px-3 text-xs"
            />
            <Button
              type="submit"
              size="sm"
              loading={createState.isLoading}
              disabled={sourceInputs.length === 0 || updateState.isLoading}
              className="shrink-0 gap-1.5 rounded-full"
            >
              <Plus className="h-3.5 w-3.5" aria-hidden="true" />
              New Draft
            </Button>
          </div>
        </form>

        <div className="space-y-2 border-t border-subtle pt-4">
          <p className="font-semibold text-content-primary">Or add to an active draft</p>
          {draftsLoading ? (
            <div className="h-20 animate-pulse rounded-2xl bg-surface-subtle" />
          ) : drafts.length === 0 ? (
            <p className="synthesis-card rounded-2xl p-3 text-content-muted">
              No active Synthesis drafts yet. Create your first one above.
            </p>
          ) : (
            <div className="synthesis-card max-h-48 divide-y divide-[var(--border-subtle)] overflow-y-auto rounded-2xl">
              {drafts.map((draft) => (
                <button
                  key={draft._id}
                  type="button"
                  disabled={updateState.isLoading || createState.isLoading}
                  onClick={() => void handleAddToExisting(draft._id, draft.title)}
                  className="flex w-full items-center justify-between gap-3 px-3.5 py-2.5 text-left transition-colors hover:bg-surface-hover disabled:opacity-60"
                >
                  <div className="min-w-0 flex-1">
                    <p className="flex items-center gap-1.5 truncate font-medium text-content-primary">
                      <Sparkles
                        className="h-3 w-3 shrink-0 text-content-accent"
                        aria-hidden="true"
                      />
                      {draft.title || "Untitled Synthesis"}
                    </p>
                    <p className="text-[11px] text-content-muted">
                      {(draft.sourcesCount ?? draft.sourceCount ?? 0)}{" "}
                      {(draft.sourcesCount ?? draft.sourceCount ?? 0) === 1 ? "source" : "sources"} ·{" "}
                      {formatRelativeSavedTime(draft.updatedAt)}
                    </p>
                  </div>
                  <ArrowRight className="h-3.5 w-3.5 shrink-0 text-content-muted" aria-hidden="true" />
                </button>
              ))}
            </div>
          )}
        </div>
      </div>
    </ModalDialog>
  );
}
