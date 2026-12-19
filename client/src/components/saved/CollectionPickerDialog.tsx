import { FormEvent, useState } from "react";
import { motion } from "framer-motion";
import { Bookmark, Check, FolderPlus, Lock, Unlock } from "lucide-react";
import { useAppDispatch, useAppSelector } from "../../app/hooks";
import { useCollectionsQuery, useCreateCollectionMutation } from "../../features/collections/collectionsApi";
import { pushToast } from "../../features/ui/uiSlice";
import { ModalDialog } from "../../motion/overlays";
import { MOTION_SPRING, useReducedMotionPreference } from "../../motion/system";
import type { Collection } from "../../types/models";
import { cn } from "../../utils/cn";
import { getErrorMessage } from "../../utils/errors";
import { Button } from "../ui/Button";

interface CollectionPickerDialogProps {
  open: boolean;
  onClose: () => void;
  title: string;
  description: string;
  rootOptionLabel?: string;
  currentCollectionId?: string | null;
  submitting?: boolean;
  onSelectCollection: (collection: Collection | null) => Promise<void> | void;
}

export function CollectionPickerDialog({
  open,
  onClose,
  title,
  description,
  rootOptionLabel = "Library",
  currentCollectionId,
  submitting = false,
  onSelectCollection
}: CollectionPickerDialogProps) {
  const dispatch = useAppDispatch();
  const user = useAppSelector((state) => state.auth.user);
  const reducedMotion = useReducedMotionPreference();
  const [newCollection, setNewCollection] = useState("");
  const [isPublic, setIsPublic] = useState(false);

  const {
    data: collections = [],
    isLoading: collectionsLoading,
    isError: collectionsError,
    refetch: refetchCollections
  } = useCollectionsQuery({ limit: 50 }, { skip: !open || !user });

  const [createCollection, createState] = useCreateCollectionMutation();

  const createAndSelect = async (event: FormEvent) => {
    event.preventDefault();
    if (!newCollection.trim() || createState.isLoading || submitting) return;

    try {
      const created = await createCollection({ name: newCollection.trim(), isPublic }).unwrap();
      dispatch(pushToast({ title: "Collection created", tone: "success" }));
      await onSelectCollection(created);
      setNewCollection("");
      setIsPublic(false);
    } catch (error) {
      dispatch(pushToast({ title: getErrorMessage(error, "Could not create collection."), tone: "error" }));
    }
  };

  return (
    <ModalDialog
      open={open}
      onClose={onClose}
      eyebrow="Organize vault"
      title={title}
      description={description}
      maxWidthClassName="max-w-md"
    >
      <div className="sidebar-scroll grid max-h-60 gap-2 overflow-y-auto pr-0.5">
        <button
          type="button"
          disabled={submitting}
          onClick={() => void onSelectCollection(null)}
          className={cn(
            "glass-card glass-card-interactive flex min-h-12 items-center justify-between rounded-xl px-3.5 py-2 text-left text-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--focus-ring)] disabled:opacity-60",
            !currentCollectionId && "border-accent/60 bg-accent-subtle/50"
          )}
        >
          <span className="font-medium text-content-primary">{rootOptionLabel}</span>
          {!currentCollectionId ? (
            <span className="inline-flex items-center gap-1 rounded-full bg-accent-subtle px-2 py-0.5 text-xs font-medium text-content-accent">
              <Check className="h-3.5 w-3.5" aria-hidden="true" />
              Current
            </span>
          ) : (
            <Bookmark className="h-4 w-4 text-content-muted" aria-hidden="true" />
          )}
        </button>

        {collectionsLoading ? (
          <div className="space-y-2 py-1">
            {[0, 1].map((item) => (
              <div key={item} className="h-12 animate-pulse rounded-xl bg-surface-subtle/70" />
            ))}
          </div>
        ) : collectionsError ? (
          <div className="glass-card flex items-center justify-between rounded-xl px-3.5 py-2.5 text-xs text-content-muted">
            <span>Could not load collections.</span>
            <button
              type="button"
              onClick={() => void refetchCollections()}
              className="font-medium text-content-accent hover:underline"
            >
              Retry
            </button>
          </div>
        ) : (
          collections.map((collection) => {
            const isCurrent = currentCollectionId === collection._id;
            return (
              <button
                type="button"
                key={collection._id}
                disabled={submitting}
                onClick={() => void onSelectCollection(collection)}
                className={cn(
                  "glass-card glass-card-interactive flex min-h-12 items-center justify-between rounded-xl px-3.5 py-2 text-left text-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--focus-ring)] disabled:opacity-60",
                  isCurrent && "border-accent/60 bg-accent-subtle/50"
                )}
              >
                <span className="min-w-0 pr-2">
                  <span className="block truncate font-medium text-content-primary">{collection.name}</span>
                  <span className="text-xs text-content-muted tabular-nums">{collection.itemsCount} saved items</span>
                </span>
                {isCurrent ? (
                  <span className="inline-flex shrink-0 items-center gap-1 rounded-full bg-accent-subtle px-2 py-0.5 text-xs font-medium text-content-accent">
                    <Check className="h-3.5 w-3.5" aria-hidden="true" />
                    Current
                  </span>
                ) : collection.isPublic ? (
                  <Unlock className="h-4 w-4 shrink-0 text-content-muted" aria-hidden="true" />
                ) : (
                  <Lock className="h-4 w-4 shrink-0 text-content-muted" aria-hidden="true" />
                )}
              </button>
            );
          })
        )}
      </div>

      <form onSubmit={createAndSelect} className="glass-card mt-4 space-y-3 rounded-xl p-3.5">
        <input
          aria-label="New collection name"
          value={newCollection}
          onChange={(event) => setNewCollection(event.target.value)}
          placeholder="Create new collection"
          className="glass-field h-10 w-full rounded-lg px-3 text-sm text-content-primary outline-none placeholder:text-content-muted"
        />
        <div className="flex items-center justify-between gap-2">
          <button
            type="button"
            role="switch"
            aria-checked={isPublic}
            onClick={() => setIsPublic((current) => !current)}
            className="inline-flex items-center gap-2.5 text-xs font-medium text-content-secondary"
          >
            <span
              className={cn(
                "relative inline-flex h-5 w-9 shrink-0 items-center rounded-full border transition-colors duration-150",
                isPublic ? "border-accent bg-accent" : "border-subtle bg-surface-subtle"
              )}
            >
              <motion.span
                layout
                transition={reducedMotion ? { duration: 0 } : MOTION_SPRING.indicator}
                className={cn(
                  "block h-3.5 w-3.5 rounded-full bg-white shadow-sm",
                  isPublic ? "ml-4" : "ml-0.5"
                )}
              />
            </span>
            <span>Public collection</span>
          </button>
        </div>
        <Button
          type="submit"
          className="w-full"
          variant="secondary"
          loading={createState.isLoading}
          disabled={!newCollection.trim() || submitting}
        >
          <FolderPlus className="h-4 w-4" aria-hidden="true" />
          Create and move
        </Button>
      </form>
    </ModalDialog>
  );
}
