import { useEffect, useRef, useState } from "react";
import { Bookmark } from "lucide-react";
import { useLocation } from "react-router-dom";
import { useSaveContentMutation } from "../../features/saved/savedApi";
import { matchesResumedContentAction } from "../../features/auth/authIntent";
import { pushToast } from "../../features/ui/uiSlice";
import { useAppDispatch, useAppSelector } from "../../app/hooks";
import type { ContentType } from "../../types/models";
import { getErrorMessage } from "../../utils/errors";
import { cn } from "../../utils/cn";
import { Button } from "../ui/Button";
import { AuthPrompt } from "../auth/AuthPrompt";
import { CollectionPickerDialog } from "./CollectionPickerDialog";

interface SaveToCollectionButtonProps {
  contentType: ContentType;
  contentId: string;
  initialSaved?: boolean;
  compact?: boolean;
  quiet?: boolean;
  className?: string;
}

export const SaveToCollectionButton = ({
  contentType,
  contentId,
  initialSaved,
  compact,
  quiet,
  className
}: SaveToCollectionButtonProps) => {
  const dispatch = useAppDispatch();
  const user = useAppSelector((state) => state.auth.user);
  const location = useLocation();
  const triggerRef = useRef<HTMLButtonElement | null>(null);
  const resumedSaveRef = useRef(false);
  const [open, setOpen] = useState(false);
  const [authOpen, setAuthOpen] = useState(false);
  const [saved, setSaved] = useState(Boolean(initialSaved));
  const [justSaved, setJustSaved] = useState(false);
  const [saveContent, saveState] = useSaveContentMutation();

  useEffect(() => {
    if (typeof initialSaved === "boolean") {
      setSaved(initialSaved);
    }
  }, [initialSaved, user?._id]);

  useEffect(() => {
    if (!justSaved) return;
    const timer = window.setTimeout(() => setJustSaved(false), 180);
    return () => window.clearTimeout(timer);
  }, [justSaved]);

  const closeDialog = () => {
    setOpen(false);
  };

  const save = async (collection?: string | null) => {
    if (saveState.isLoading) return;
    try {
      await saveContent({ contentType, contentId, collection }).unwrap();
      setSaved(true);
      setJustSaved(true);
      dispatch(pushToast({ title: "Saved to Library", tone: "success" }));
      setOpen(false);
    } catch (error) {
      dispatch(
        pushToast({
          title: getErrorMessage(error, "Sign in to save this item to your library."),
          tone: "error"
        })
      );
    }
  };

  useEffect(() => {
    if (!user || resumedSaveRef.current) return;
    if (!matchesResumedContentAction(location.state, "save", contentType, contentId)) return;
    const resumeKey = `upwrite.resumedSave.${contentType}.${contentId}.${window.location.pathname}${window.location.search}`;
    if (sessionStorage.getItem(resumeKey)) return;
    resumedSaveRef.current = true;
    sessionStorage.setItem(resumeKey, "true");
    void save();
  }, [contentId, contentType, location.state, user]);

  const label = saved ? "In Library" : "Save";

  return (
    <>
      <Button
        ref={triggerRef}
        variant="ghost"
        size={compact ? "icon" : "sm"}
        disabled={saveState.isLoading}
        onClick={(event) => {
          event.stopPropagation();
          if (user) {
            setOpen(true);
          } else {
            setAuthOpen(true);
          }
        }}
        aria-label={saved ? "Saved in Library (change collection)" : "Save to Library"}
        aria-pressed={saved}
        title={saved ? "Saved in Library" : "Save to Library"}
        className={cn(
          quiet && "h-8 px-2 text-xs text-content-muted transition-[background-color,color,transform] duration-150 hover:text-content-primary active:scale-95",
          saved && "text-content-accent",
          className
        )}
      >
        <Bookmark
          className={cn(
            quiet ? "h-3.5 w-3.5" : "h-4 w-4",
            "transition-transform duration-150",
            saved && "fill-current",
            justSaved && "scale-110"
          )}
        />
        {compact ? null : <span>{label}</span>}
      </Button>

      <CollectionPickerDialog
        open={open}
        onClose={closeDialog}
        title="Save to Library"
        description="Choose a knowledge collection or keep it in your main Library."
        submitting={saveState.isLoading}
        onSelectCollection={(selected) => save(selected?._id ?? null)}
      />

      <AuthPrompt
        open={authOpen}
        message={
          contentType === "post"
            ? "Sign in to save this learning log to your library."
            : "Sign in to save this article to your library."
        }
        action="save"
        contentType={contentType}
        contentId={contentId}
        onClose={() => setAuthOpen(false)}
      />
    </>
  );
};
