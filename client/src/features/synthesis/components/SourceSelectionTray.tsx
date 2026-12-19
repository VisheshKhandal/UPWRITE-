import { useState } from "react";
import { ArrowRight, BookmarkPlus, FolderHeart, Layers, Sparkles, Trash2 } from "lucide-react";
import { Button } from "../../../components/ui/Button";
import { MobileBottomSheet } from "../../../components/ui/MobileBottomSheet";
import { ModalDialog } from "../../../motion/overlays";
import type { HydratedSourceItem } from "../synthesis.types";
import { SelectedHighlightItem } from "./SelectedHighlightItem";

interface SourceSelectionTrayProps {
  mode: "create" | "attach";
  selectedItems: HydratedSourceItem[];
  highlightsCount: number;
  notesCount: number;
  uniqueSourcesCount: number;
  maxItems: number;
  limitReached: boolean;
  isSubmitting: boolean;
  isSavingCollection: boolean;
  draftTitle?: string;
  onDraftTitleChange?: (title: string) => void;
  onRemoveItem: (itemType: "highlight" | "note", itemId: string) => void;
  onClearAll: () => void;
  onPrimaryAction: () => void;
  onSaveCollection?: (input: { name: string; description?: string }) => Promise<void>;
}

export function SourceSelectionTray({
  mode,
  selectedItems,
  highlightsCount,
  notesCount,
  uniqueSourcesCount,
  maxItems,
  limitReached,
  isSubmitting,
  isSavingCollection,
  draftTitle = "",
  onDraftTitleChange,
  onRemoveItem,
  onClearAll,
  onPrimaryAction,
  onSaveCollection
}: SourceSelectionTrayProps) {
  const [collectionModalOpen, setCollectionModalOpen] = useState(false);
  const [mobileSheetOpen, setMobileSheetOpen] = useState(false);
  const [collectionName, setCollectionName] = useState("");
  const [collectionDescription, setCollectionDescription] = useState("");

  const handleSaveCollectionSubmit = async (event: React.FormEvent) => {
    event.preventDefault();
    if (!collectionName.trim() || !onSaveCollection) return;
    await onSaveCollection({
      name: collectionName.trim(),
      description: collectionDescription.trim() || undefined
    });
    setCollectionName("");
    setCollectionDescription("");
    setCollectionModalOpen(false);
  };

  const trayBody = (
    <div className="space-y-4">
      <div className="flex items-start justify-between gap-2">
        <div>
          <p className="text-[11px] font-semibold uppercase tracking-[0.16em] text-content-accent">
            Selected Material
          </p>
          <p className="mt-1 text-sm font-medium text-content-primary tabular-nums">
            {selectedItems.length} of {maxItems} items · {uniqueSourcesCount}{" "}
            {uniqueSourcesCount === 1 ? "source" : "sources"}
          </p>
          <p className="text-xs text-content-muted tabular-nums">
            {highlightsCount} {highlightsCount === 1 ? "highlight" : "highlights"} · {notesCount}{" "}
            {notesCount === 1 ? "note" : "notes"}
          </p>
        </div>

        {selectedItems.length > 0 ? (
          <button
            type="button"
            onClick={onClearAll}
            className="synthesis-input-clean inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-xs text-content-muted hover:text-content-primary"
          >
            <Trash2 className="h-3 w-3" aria-hidden="true" />
            Clear
          </button>
        ) : null}
      </div>

      {limitReached ? (
        <p className="rounded-xl border border-amber-500/40 bg-amber-500/10 px-3 py-2 text-xs text-amber-200">
          Selection cap ({maxItems} items) reached to keep synthesis context focused.
        </p>
      ) : null}

      {mode === "create" && onDraftTitleChange ? (
        <div>
          <label
            htmlFor="synthesis-draft-title-input"
            className="mb-1.5 block text-xs font-medium text-content-secondary"
          >
            Working title (optional)
          </label>
          <input
            id="synthesis-draft-title-input"
            type="text"
            value={draftTitle}
            onChange={(event) => onDraftTitleChange(event.target.value)}
            placeholder="e.g., React Rendering & Performance"
            className="synthesis-input-clean h-9 w-full rounded-xl px-3 text-sm"
          />
        </div>
      ) : null}

      {selectedItems.length === 0 ? (
        <div className="synthesis-card rounded-2xl p-4 text-xs leading-relaxed text-content-muted">
          <p className="font-medium text-content-secondary">Start from any selection</p>
          <p className="mt-1">
            {mode === "create"
              ? "Pick highlights and notes from one or more articles—or start a blank canvas right away."
              : "Pick highlights or private notes on the left to attach here."}
          </p>
        </div>
      ) : (
        <div className="sidebar-scroll max-h-[40vh] space-y-2 overflow-y-auto pr-0.5">
          {selectedItems.map((item) => (
            <SelectedHighlightItem
              key={`${item.itemType}:${item.itemId}`}
              item={item}
              compact
              showSourceTitle
              onRemove={() => onRemoveItem(item.itemType, item.itemId)}
            />
          ))}
        </div>
      )}

      <div className="space-y-2 border-t border-subtle pt-3">
        <Button
          type="button"
          onClick={onPrimaryAction}
          loading={isSubmitting}
          disabled={mode === "attach" && selectedItems.length === 0}
          className="w-full justify-center gap-2 rounded-full"
        >
          <Sparkles className="h-4 w-4" aria-hidden="true" />
          {mode === "create"
            ? selectedItems.length > 0
              ? `Open Synthesis (${selectedItems.length})`
              : "Start Empty Synthesis"
            : `Attach Selected (${selectedItems.length})`}
          <ArrowRight className="h-4 w-4" aria-hidden="true" />
        </Button>

        {mode === "create" && onSaveCollection && selectedItems.length > 0 ? (
          <Button
            type="button"
            variant="secondary"
            onClick={() => setCollectionModalOpen(true)}
            loading={isSavingCollection}
            className="w-full justify-center gap-2 rounded-full"
          >
            <BookmarkPlus className="h-4 w-4" aria-hidden="true" />
            Save as Source Collection
          </Button>
        ) : null}
      </div>
    </div>
  );

  return (
    <>
      <aside className="hidden lg:block">
        <div className="synthesis-rail-shell sticky top-20 rounded-2xl p-4">
          {trayBody}
        </div>
      </aside>

      <div className="fixed inset-x-3 bottom-[4.75rem] z-30 lg:hidden">
        <div className="synthesis-drawer-shell flex items-center justify-between gap-2 rounded-2xl px-3.5 py-2.5">
          <button
            type="button"
            onClick={() => setMobileSheetOpen(true)}
            className="flex min-w-0 flex-1 items-center gap-2.5 text-left"
          >
            <span className="grid h-8 w-8 shrink-0 place-items-center rounded-xl bg-accent-subtle text-content-accent">
              <Layers className="h-4 w-4" aria-hidden="true" />
            </span>
            <div className="min-w-0">
              <p className="truncate text-xs font-semibold text-content-primary tabular-nums">
                {selectedItems.length} selected · {uniqueSourcesCount} sources
              </p>
              <p className="truncate text-[11px] text-content-muted">
                Review selection or save collection
              </p>
            </div>
          </button>

          <Button
            type="button"
            size="sm"
            loading={isSubmitting}
            disabled={mode === "attach" && selectedItems.length === 0}
            onClick={onPrimaryAction}
            className="shrink-0 gap-1.5 rounded-full"
          >
            {mode === "create"
              ? selectedItems.length > 0
                ? "Create"
                : "Blank"
              : "Attach"}
            <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
          </Button>
        </div>
      </div>

      <MobileBottomSheet
        isOpen={mobileSheetOpen}
        onClose={() => setMobileSheetOpen(false)}
        title="Selected Source Material"
      >
        <div className="p-4">{trayBody}</div>
      </MobileBottomSheet>

      <ModalDialog
        open={collectionModalOpen}
        onClose={() => setCollectionModalOpen(false)}
        eyebrow="Reusable Input Workspace"
        title="Save Source Collection"
        description="Group these highlights and notes cleanly so you can revisit, refine, or launch multiple syntheses later."
        maxWidthClassName="max-w-md"
      >
        <form onSubmit={(event) => void handleSaveCollectionSubmit(event)} className="space-y-4">
          <div>
            <label
              htmlFor="collection-name-input"
              className="mb-1.5 block text-xs font-medium text-content-secondary"
            >
              Collection name
            </label>
            <input
              id="collection-name-input"
              type="text"
              value={collectionName}
              onChange={(event) => setCollectionName(event.target.value)}
              placeholder="e.g., React Performance"
              required
              autoFocus
              className="synthesis-input-clean h-10 w-full rounded-xl px-3 text-sm"
            />
          </div>
          <div>
            <label
              htmlFor="collection-description-input"
              className="mb-1.5 block text-xs font-medium text-content-secondary"
            >
              Description (optional)
            </label>
            <input
              id="collection-description-input"
              type="text"
              value={collectionDescription}
              onChange={(event) => setCollectionDescription(event.target.value)}
              placeholder="What question or theme unites these passages?"
              className="synthesis-input-clean h-10 w-full rounded-xl px-3 text-sm"
            />
          </div>
          <div className="flex items-center justify-end gap-2 pt-2">
            <Button
              type="button"
              variant="ghost"
              onClick={() => setCollectionModalOpen(false)}
            >
              Cancel
            </Button>
            <Button
              type="submit"
              loading={isSavingCollection}
              disabled={!collectionName.trim()}
              className="gap-1.5 rounded-full"
            >
              <FolderHeart className="h-4 w-4" aria-hidden="true" />
              Save ({selectedItems.length})
            </Button>
          </div>
        </form>
      </ModalDialog>
    </>
  );
}
