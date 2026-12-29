import { X } from "lucide-react";
import { useEffect, useId, useRef, useState } from "react";
import type { OutboundEmailItem } from "../../features/admin/communicationsApi";
import { SupportComposer } from "./SupportComposer";
import { StudioIconButton } from "./StudioUi";

interface SupportComposerModalProps {
  open: boolean;
  initialDraft?: OutboundEmailItem | null;
  onClose: () => void;
}

export function SupportComposerModal({ open, initialDraft, onClose }: SupportComposerModalProps) {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const titleId = useId();
  const dirtyNoticeId = useId();
  const [isDirty, setIsDirty] = useState(false);
  const [confirmClose, setConfirmClose] = useState(false);

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;
    if (open && !dialog.open) {
      setConfirmClose(false);
      dialog.showModal();
    } else if (!open && dialog.open) {
      dialog.close();
    }
  }, [open]);

  const requestClose = () => {
    if (isDirty) {
      setConfirmClose(true);
      return;
    }
    onClose();
  };

  return (
    <dialog
      ref={dialogRef}
      className="studio-dialog"
      aria-labelledby={titleId}
      closedby={isDirty ? "none" : "closerequest"}
      onCancel={(event) => {
        if (isDirty) {
          event.preventDefault();
          setConfirmClose(true);
        }
      }}
      onClose={() => {
        setConfirmClose(false);
        onClose();
      }}
    >
      <div className="studio-dialog-header">
        <h1 id={titleId}>{initialDraft ? "Edit draft" : "New email"}</h1>
        <StudioIconButton icon={X} label="Close composer" onClick={requestClose} />
      </div>

      <div
        id={dirtyNoticeId}
        className="studio-dialog-dirty-bar"
        style={{ visibility: confirmClose ? "visible" : "hidden" }}
        aria-live="polite"
      >
        <span>You have unsaved changes.</span>
        <div className="studio-dialog-dirty-actions">
          <button
            type="button"
            className="studio-button studio-button-danger"
            aria-describedby={dirtyNoticeId}
            onClick={() => {
              setIsDirty(false);
              setConfirmClose(false);
              onClose();
            }}
          >
            Discard changes
          </button>
          <button type="button" className="studio-button" onClick={() => setConfirmClose(false)}>
            Keep editing
          </button>
        </div>
      </div>

      <div className="studio-dialog-body">
        {open && (
          <SupportComposer
            key={initialDraft?._id ?? "new-compose"}
            mode="compose"
            initialDraft={initialDraft}
            onDirtyChange={setIsDirty}
            onSent={() => {
              setIsDirty(false);
              onClose();
            }}
            onDiscarded={() => {
              setIsDirty(false);
              onClose();
            }}
            onCancel={requestClose}
          />
        )}
      </div>
    </dialog>
  );
}
