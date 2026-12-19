import { useCallback, useState } from "react";
import { getErrorMessage } from "../../../utils/errors";
import { useAssistSynthesisSectionMutation } from "../synthesisApi";
import type {
  SynthesisAssistAction,
  SynthesisAssistResponse,
  SynthesisEditorSelection
} from "../synthesis.types";
import { SYNTHESIS_ASSIST_OPTIONS, extractRevisionConflict } from "../utils/synthesis.utils";

export interface SynthesisAiSessionEntry {
  id: string;
  action: SynthesisAssistAction;
  actionLabel: string;
  sectionId?: string;
  sectionHeading?: string;
  selectedText?: string;
  customPrompt?: string;
  createdAt: string;
  response: SynthesisAssistResponse;
}

export interface SynthesisAiErrorState {
  message: string;
  requestId?: string;
  isConflict?: boolean;
  isQuota?: boolean;
  isTimeout?: boolean;
}

const MAX_HISTORY_ENTRIES = 12;

export const extractAiErrorState = (error: unknown, fallbackMessage: string): SynthesisAiErrorState => {
  const errObj = error as {
    status?: number | string;
    data?: {
      message?: string;
      details?: { code?: string; requestId?: string };
    };
  };
  const conflict = extractRevisionConflict(error);
  const status = errObj?.status;
  const code = errObj?.data?.details?.code;
  const requestId = errObj?.data?.details?.requestId;

  return {
    message: getErrorMessage(error, fallbackMessage),
    requestId,
    isConflict: conflict.isConflict,
    isQuota: status === 429 || code === "AI_USER_QUOTA_EXCEEDED" || code === "AI_PRIMARY_RATE_LIMITED",
    isTimeout: status === 504 || status === "TIMEOUT_ERROR"
  };
};

export function useSynthesisAiSession(synthesisId: string) {
  const [selectedAction, setSelectedAction] = useState<SynthesisAssistAction>("explain-concept");
  const [secondarySectionId, setSecondarySectionId] = useState("");
  const [customPrompt, setCustomPrompt] = useState("");
  const [history, setHistory] = useState<SynthesisAiSessionEntry[]>([]);
  const [activeEntryId, setActiveEntryId] = useState<string | null>(null);
  const [errorState, setErrorState] = useState<SynthesisAiErrorState | null>(null);
  const [lastRequest, setLastRequest] = useState<{
    action: SynthesisAssistAction;
    sectionId?: string;
    sectionHeading?: string;
    secondarySectionId?: string;
    selection?: SynthesisEditorSelection | null;
    customPrompt?: string;
  } | null>(null);

  const [assistSection, { isLoading }] = useAssistSynthesisSectionMutation();

  const activeEntry = history.find((entry) => entry.id === activeEntryId) ?? history[0] ?? null;

  const runAssist = useCallback(
    async (params: {
      action: SynthesisAssistAction;
      sectionId?: string;
      sectionHeading?: string;
      secondarySectionId?: string;
      selection?: SynthesisEditorSelection | null;
      customPrompt?: string;
    }) => {
      if (!synthesisId || isLoading) return null;
      setErrorState(null);
      setLastRequest(params);

      const actionMeta =
        SYNTHESIS_ASSIST_OPTIONS.find((item) => item.action === params.action) ??
        SYNTHESIS_ASSIST_OPTIONS[0];

      try {
        const result = await assistSection({
          id: synthesisId,
          action: params.action,
          sectionId: params.sectionId || undefined,
          secondarySectionId:
            actionMeta.requiresSecondSection && params.secondarySectionId
              ? params.secondarySectionId
              : undefined,
          selectedText: params.selection?.text?.trim() || undefined,
          customPrompt: params.customPrompt?.trim() || undefined
        }).unwrap();

        const entry: SynthesisAiSessionEntry = {
          id: result.requestId || `ai_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`,
          action: params.action,
          actionLabel: actionMeta.label,
          sectionId: params.sectionId || undefined,
          sectionHeading: params.sectionHeading || undefined,
          selectedText: params.selection?.text?.trim() || undefined,
          customPrompt: params.customPrompt?.trim() || undefined,
          createdAt: new Date().toISOString(),
          response: result
        };

        setHistory((prev) => [entry, ...prev].slice(0, MAX_HISTORY_ENTRIES));
        setActiveEntryId(entry.id);
        return entry;
      } catch (err) {
        setErrorState(
          extractAiErrorState(
            err,
            "AI assistant could not finish right now. Your draft is safe — please try again."
          )
        );
        return null;
      }
    },
    [assistSection, isLoading, synthesisId]
  );

  const retryLast = useCallback(async () => {
    if (!lastRequest) return null;
    return runAssist(lastRequest);
  }, [lastRequest, runAssist]);

  const dismissActive = useCallback(() => {
    setActiveEntryId(null);
    if (history.length > 0 && (!activeEntryId || activeEntryId === history[0].id)) {
      setHistory((prev) => prev.slice(1));
    } else if (activeEntryId) {
      setHistory((prev) => prev.filter((item) => item.id !== activeEntryId));
    }
  }, [activeEntryId, history]);

  const dismissError = useCallback(() => setErrorState(null), []);

  const clearHistory = useCallback(() => {
    setHistory([]);
    setActiveEntryId(null);
  }, []);

  return {
    selectedAction,
    setSelectedAction,
    secondarySectionId,
    setSecondarySectionId,
    customPrompt,
    setCustomPrompt,
    history,
    activeEntry,
    setActiveEntryId,
    errorState,
    isLoading,
    runAssist,
    retryLast,
    dismissActive,
    dismissError,
    clearHistory
  };
}
