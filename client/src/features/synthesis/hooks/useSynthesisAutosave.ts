import { useCallback, useEffect, useRef, useState } from "react";
import { getErrorMessage } from "../../../utils/errors";
import { useUpdateSynthesisDocumentMutation } from "../synthesisApi";
import type { SynthesisDocument, UpdateSynthesisDocumentInput } from "../synthesis.types";
import {
  clearLocalSynthesisBackup,
  extractRevisionConflict,
  loadLocalSynthesisBackup,
  saveLocalSynthesisBackup,
  type RevisionConflictInfo,
  type SynthesisLocalBackup
} from "../utils/synthesis.utils";

export type AutosaveStatus = "idle" | "dirty" | "saving" | "saved" | "error" | "conflict";

const AUTOSAVE_DELAY_MS = 1100;

const pickEditableFields = (doc: SynthesisDocument) => ({
  title: doc.title,
  description: doc.description ?? "",
  concepts: doc.concepts,
  connections: doc.connections,
  sections: doc.sections,
  citations: doc.citations,
  takeaways: doc.takeaways,
  openQuestions: doc.openQuestions,
  contradictions: doc.contradictions,
  missingContext: doc.missingContext,
  tags: doc.tags,
  reflection: doc.reflection ?? "",
  reflectionPublic: Boolean(doc.reflectionPublic),
  reflectionAnswers: doc.reflectionAnswers
});

export function useSynthesisAutosave(
  serverDoc: SynthesisDocument | undefined,
  onSyncServer?: () => Promise<unknown>
) {
  const [draft, setDraft] = useState<SynthesisDocument | null>(serverDoc ?? null);
  const [status, setStatus] = useState<AutosaveStatus>("idle");
  const [lastSavedAt, setLastSavedAt] = useState<string | undefined>(serverDoc?.updatedAt);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [conflictInfo, setConflictInfo] = useState<RevisionConflictInfo | null>(null);
  const [pendingBackup, setPendingBackup] = useState<SynthesisLocalBackup | null>(null);

  const [updateSynthesis] = useUpdateSynthesisDocumentMutation();

  const initializedIdRef = useRef<string | null>(null);
  const serverRevisionRef = useRef<number>(serverDoc?.revision ?? 0);
  const editSeqRef = useRef(0);
  const savedEditSeqRef = useRef(0);
  const draftRef = useRef<SynthesisDocument | null>(draft);
  draftRef.current = draft;
  const statusRef = useRef<AutosaveStatus>(status);
  statusRef.current = status;

  const timerRef = useRef<number | null>(null);
  const inFlightRef = useRef(false);
  const inFlightPromiseRef = useRef<Promise<boolean> | null>(null);

  // Sync incoming server document cleanly without clobbering unsaved local typing.
  useEffect(() => {
    if (!serverDoc) return;

    const isDifferentDoc = initializedIdRef.current !== serverDoc._id;
    const hasUnsavedLocal = editSeqRef.current > savedEditSeqRef.current;

    if (isDifferentDoc) {
      initializedIdRef.current = serverDoc._id;
      serverRevisionRef.current = serverDoc.revision;
      editSeqRef.current = 0;
      savedEditSeqRef.current = 0;
      setDraft(serverDoc);
      setStatus("idle");
      setErrorMessage(null);
      setConflictInfo(null);
      setLastSavedAt(serverDoc.updatedAt);

      const backup = loadLocalSynthesisBackup(serverDoc._id);
      if (backup && backup.baseRevision >= serverDoc.revision) {
        setPendingBackup(backup);
      } else {
        setPendingBackup(null);
      }
      return;
    }

    // Never let a stale/older server revision overwrite newer local or AI-synced state.
    if (serverDoc.revision < serverRevisionRef.current) {
      return;
    }

    // Server doc updated via AI/Source mutation or status change while no conflicting unsaved keystrokes exist.
    if (!hasUnsavedLocal && !inFlightRef.current) {
      if (
        serverDoc.revision === serverRevisionRef.current &&
        draftRef.current?.updatedAt &&
        serverDoc.updatedAt === draftRef.current.updatedAt
      ) {
        return;
      }
      serverRevisionRef.current = serverDoc.revision;
      setDraft(serverDoc);
      setLastSavedAt(serverDoc.updatedAt);
    } else if (serverDoc.sourceItems !== draftRef.current?.sourceItems) {
      // Preserve local editor text while refreshing authoritative sourceItems/status/revision when appropriate.
      setDraft((prev) =>
        prev
          ? {
              ...prev,
              status: serverDoc.status,
              visibility: serverDoc.visibility,
              publishedAt: serverDoc.publishedAt,
              sourceItems: serverDoc.sourceItems
            }
          : serverDoc
      );
      serverRevisionRef.current = serverDoc.revision;
    }
  }, [serverDoc]);

  const clearScheduledTimer = () => {
    if (timerRef.current !== null) {
      window.clearTimeout(timerRef.current);
      timerRef.current = null;
    }
  };

  const performSave = useCallback(
    async (options?: { forceOverwrite?: boolean }): Promise<boolean> => {
      const current = draftRef.current;
      if (!current || current.status === "archived") return true;
      if (inFlightRef.current && inFlightPromiseRef.current) {
        return inFlightPromiseRef.current;
      }

      clearScheduledTimer();
      inFlightRef.current = true;
      const runSave = (async (): Promise<boolean> => {
        const sentSeq = editSeqRef.current;
        setStatus("saving");
        setErrorMessage(null);

        const payload: UpdateSynthesisDocumentInput = {
          ...pickEditableFields(current),
          ...(options?.forceOverwrite ? {} : { expectedRevision: serverRevisionRef.current })
        };

        try {
          const updated = await updateSynthesis({
            id: current._id,
            body: payload
          }).unwrap();

          serverRevisionRef.current = updated.revision;
          savedEditSeqRef.current = Math.max(savedEditSeqRef.current, sentSeq);
          setConflictInfo(null);
          setLastSavedAt(updated.updatedAt);

          if (editSeqRef.current === sentSeq) {
            setStatus("saved");
            clearLocalSynthesisBackup(current._id);
            setPendingBackup(null);
            setDraft((prev) =>
              prev
                ? {
                    ...prev,
                    revision: updated.revision,
                    updatedAt: updated.updatedAt,
                    status: updated.status,
                    visibility: updated.visibility,
                    citations: updated.citations
                  }
                : updated
            );
          } else {
            // User kept editing while save was in flight: keep dirty and flush remaining delta.
            setStatus("dirty");
            timerRef.current = window.setTimeout(() => {
              void performSave();
            }, AUTOSAVE_DELAY_MS);
          }
          return true;
        } catch (err) {
          const conflict = extractRevisionConflict(err);
          if (conflict.isConflict) {
            setConflictInfo(conflict);
            setStatus("conflict");
            setErrorMessage(conflict.message ?? "Version conflict detected.");
            saveLocalSynthesisBackup({
              synthesisId: current._id,
              baseRevision: serverRevisionRef.current,
              savedAt: new Date().toISOString(),
              payload: pickEditableFields(current)
            });
          } else {
            setStatus("error");
            setErrorMessage(getErrorMessage(err, "Autosave failed. Local backup preserved."));
            saveLocalSynthesisBackup({
              synthesisId: current._id,
              baseRevision: serverRevisionRef.current,
              savedAt: new Date().toISOString(),
              payload: pickEditableFields(current)
            });
          }
          return false;
        } finally {
          inFlightRef.current = false;
          inFlightPromiseRef.current = null;
        }
      })();

      inFlightPromiseRef.current = runSave;
      return runSave;
    },
    [updateSynthesis]
  );

  const updateDraft = useCallback(
    (updater: (prev: SynthesisDocument) => SynthesisDocument) => {
      setDraft((prev) => {
        if (!prev || prev.status === "archived") return prev;
        const next = updater(prev);
        draftRef.current = next;
        editSeqRef.current += 1;

        saveLocalSynthesisBackup({
          synthesisId: next._id,
          baseRevision: serverRevisionRef.current,
          savedAt: new Date().toISOString(),
          payload: pickEditableFields(next)
        });

        return next;
      });

      setStatus((prev) => (prev === "conflict" ? "conflict" : "dirty"));
      setErrorMessage(null);
      clearScheduledTimer();

      if (statusRef.current !== "conflict") {
        timerRef.current = window.setTimeout(() => {
          void performSave();
        }, AUTOSAVE_DELAY_MS);
      }
    },
    [performSave]
  );

  const flushSave = useCallback(async () => {
    clearScheduledTimer();
    if (inFlightPromiseRef.current) {
      await inFlightPromiseRef.current;
    }
    if (statusRef.current === "conflict") {
      return false;
    }
    if (editSeqRef.current <= savedEditSeqRef.current && statusRef.current !== "error") {
      return true;
    }
    return performSave();
  }, [performSave]);

  const forceOverwriteSave = useCallback(async () => {
    return performSave({ forceOverwrite: true });
  }, [performSave]);

  const reloadFromServer = useCallback(async () => {
    clearScheduledTimer();
    if (draftRef.current) {
      clearLocalSynthesisBackup(draftRef.current._id);
    }
    editSeqRef.current = 0;
    savedEditSeqRef.current = 0;
    setConflictInfo(null);
    setPendingBackup(null);
    setErrorMessage(null);
    let refreshedDoc: SynthesisDocument | undefined;
    if (onSyncServer) {
      const result = (await onSyncServer()) as
        | { data?: { synthesis?: SynthesisDocument } }
        | undefined;
      refreshedDoc = result?.data?.synthesis;
    }
    const targetDoc = refreshedDoc ?? serverDoc;
    if (targetDoc) {
      serverRevisionRef.current = targetDoc.revision;
      draftRef.current = targetDoc;
      setDraft(targetDoc);
      setLastSavedAt(targetDoc.updatedAt);
    }
    setStatus("idle");
  }, [onSyncServer, serverDoc]);

  /** Applies an authoritative backend update (e.g. AI draft/analyze or attach/remove sources) immediately. */
  const syncFromServerDoc = useCallback((freshDoc: SynthesisDocument) => {
    clearScheduledTimer();
    initializedIdRef.current = freshDoc._id;
    serverRevisionRef.current = freshDoc.revision;
    editSeqRef.current = 0;
    savedEditSeqRef.current = 0;
    draftRef.current = freshDoc;
    setDraft(freshDoc);
    clearLocalSynthesisBackup(freshDoc._id);
    setPendingBackup(null);
    setConflictInfo(null);
    setErrorMessage(null);
    setLastSavedAt(freshDoc.updatedAt);
    setStatus("saved");
  }, []);

  const restoreLocalBackup = useCallback(() => {
    if (!pendingBackup || !draftRef.current) return;
    updateDraft((prev) => ({
      ...prev,
      ...pendingBackup.payload
    }));
    setPendingBackup(null);
  }, [pendingBackup, updateDraft]);

  const dismissLocalBackup = useCallback(() => {
    if (draftRef.current) {
      clearLocalSynthesisBackup(draftRef.current._id);
    }
    setPendingBackup(null);
  }, []);

  // Warn before closing tab if local edits have not finished saving.
  useEffect(() => {
    const isUnsaved =
      editSeqRef.current > savedEditSeqRef.current ||
      status === "dirty" ||
      status === "saving" ||
      status === "error" ||
      status === "conflict";

    if (!isUnsaved) return;

    const handleBeforeUnload = (event: BeforeUnloadEvent) => {
      event.preventDefault();
      event.returnValue = "";
    };

    window.addEventListener("beforeunload", handleBeforeUnload);
    return () => window.removeEventListener("beforeunload", handleBeforeUnload);
  }, [status]);

  useEffect(() => () => clearScheduledTimer(), []);

  return {
    draft,
    status,
    lastSavedAt,
    errorMessage,
    conflictInfo,
    pendingBackup,
    updateDraft,
    flushSave,
    forceOverwriteSave,
    reloadFromServer,
    syncFromServerDoc,
    restoreLocalBackup,
    dismissLocalBackup,
    currentRevision: serverRevisionRef.current
  };
}
