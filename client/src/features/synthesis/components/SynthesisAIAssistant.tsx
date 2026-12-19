import { useEffect, useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import {
  AlertCircle,
  BookOpen,
  Check,
  Clock,
  Copy,
  GitCompareArrows,
  HelpCircle,
  History,
  Lightbulb,
  Plus,
  RefreshCw,
  Repeat2,
  Replace,
  ShieldAlert,
  Sparkles,
  Wand2,
  X
} from "lucide-react";
import { ReaderMarkdown } from "../../../components/article/ReaderMarkdown";
import { Button } from "../../../components/ui/Button";
import { MOTION_EASE, useReducedMotionPreference } from "../../../motion/system";
import { cn } from "../../../utils/cn";
import type {
  SynthesisAssistAction,
  SynthesisEditorSelection,
  SynthesisSection
} from "../synthesis.types";
import type {
  SynthesisAiErrorState,
  SynthesisAiSessionEntry
} from "../hooks/useSynthesisAiSession";
import {
  SYNTHESIS_ASSIST_OPTIONS,
  formatRelativeSavedTime
} from "../utils/synthesis.utils";
import { AutoGrowTextarea } from "./AutoGrowTextarea";

const ACTION_ICONS: Record<SynthesisAssistAction, typeof Sparkles> = {
  "explain-concept": BookOpen,
  "connect-sections": GitCompareArrows,
  "find-repetition": Repeat2,
  "improve-clarity": Wand2,
  "suggest-example": Lightbulb,
  "check-unsupported": ShieldAlert,
  "suggest-questions": HelpCircle
};

const DEVELOP_ACTIONS: SynthesisAssistAction[] = [
  "suggest-questions",
  "find-repetition",
  "check-unsupported"
];

const REVISE_ACTIONS: SynthesisAssistAction[] = [
  "explain-concept",
  "improve-clarity",
  "connect-sections",
  "suggest-example"
];

const HONEST_PROGRESS_STAGES = [
  "Preparing attached sources and section context…",
  "Working with your sources…",
  "Still waiting for the AI response…",
  "Taking longer than usual — you can keep writing safely…"
];

interface SynthesisAIAssistantProps {
  sections: SynthesisSection[];
  sourcesCount: number;
  activeSectionId?: string | null;
  activeSelection?: SynthesisEditorSelection | null;
  readOnly?: boolean;
  // Lifted session state so switching tabs/closing drawers never loses AI responses
  selectedAction: SynthesisAssistAction;
  onSelectAction: (action: SynthesisAssistAction) => void;
  secondarySectionId: string;
  onSelectSecondarySection: (sectionId: string) => void;
  customPrompt: string;
  onChangeCustomPrompt: (value: string) => void;
  history: SynthesisAiSessionEntry[];
  activeEntry: SynthesisAiSessionEntry | null;
  onSelectHistoryEntry: (entryId: string) => void;
  onClearHistory: () => void;
  errorState: SynthesisAiErrorState | null;
  isLoading: boolean;
  onRunAssist: (params: {
    action: SynthesisAssistAction;
    sectionId?: string;
    sectionHeading?: string;
    secondarySectionId?: string;
    selection?: SynthesisEditorSelection | null;
    customPrompt?: string;
  }) => Promise<SynthesisAiSessionEntry | null>;
  onRetryLast: () => Promise<SynthesisAiSessionEntry | null>;
  onDismissActive: () => void;
  onDismissError: () => void;
  onClearSelection?: () => void;
  onInsertIntoSection: (sectionId: string, textToAppend: string) => void;
  onReplaceSelection?: (selection: SynthesisEditorSelection, replacementText: string) => void;
  onCreateSectionFromSuggestion: (heading: string, content: string) => void;
  onAddOpenQuestions: (questions: string[]) => void;
  onOpenGeneratePanel: () => void;
  onOpenConceptsPanel?: () => void;
  onReloadFromServer?: () => void;
}

export function SynthesisAIAssistant({
  sections,
  sourcesCount,
  activeSectionId,
  activeSelection,
  readOnly = false,
  selectedAction,
  onSelectAction,
  secondarySectionId,
  onSelectSecondarySection,
  customPrompt,
  onChangeCustomPrompt,
  history,
  activeEntry,
  onSelectHistoryEntry,
  onClearHistory,
  errorState,
  isLoading,
  onRunAssist,
  onRetryLast,
  onDismissActive,
  onDismissError,
  onClearSelection,
  onInsertIntoSection,
  onReplaceSelection,
  onCreateSectionFromSuggestion,
  onAddOpenQuestions,
  onOpenGeneratePanel,
  onOpenConceptsPanel,
  onReloadFromServer
}: SynthesisAIAssistantProps) {
  const reducedMotion = useReducedMotionPreference();
  const [mode, setMode] = useState<"develop" | "revise">(() =>
    DEVELOP_ACTIONS.includes(selectedAction) ? "develop" : "revise"
  );
  const [historyOpen, setHistoryOpen] = useState(false);
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [progressStageIndex, setProgressStageIndex] = useState(0);

  // Sync mode when action changes externally (e.g. from editor "Ask AI about selection")
  useEffect(() => {
    if (DEVELOP_ACTIONS.includes(selectedAction)) {
      setMode("develop");
    } else {
      setMode("revise");
    }
  }, [selectedAction]);

  // Honest elapsed-phase indicator tied to request wait time (never claims internal reasoning)
  useEffect(() => {
    if (!isLoading) {
      setProgressStageIndex(0);
      return;
    }
    const timers = [
      window.setTimeout(() => setProgressStageIndex(1), 1600),
      window.setTimeout(() => setProgressStageIndex(2), 9000),
      window.setTimeout(() => setProgressStageIndex(3), 22000)
    ];
    return () => timers.forEach((id) => window.clearTimeout(id));
  }, [isLoading]);

  const targetSection =
    sections.find((s) => s.id === (activeSelection?.sectionId || activeSectionId)) ?? sections[0];
  const targetSectionId = targetSection?.id ?? "";

  const activeConfig =
    SYNTHESIS_ASSIST_OPTIONS.find((item) => item.action === selectedAction) ??
    SYNTHESIS_ASSIST_OPTIONS[0];

  const visibleActions = mode === "develop" ? DEVELOP_ACTIONS : REVISE_ACTIONS;

  const canRun =
    !readOnly &&
    !isLoading &&
    !(activeConfig.requiresSection && !targetSectionId && sections.length > 0) &&
    !(activeConfig.requiresSecondSection && !secondarySectionId);

  const handleSubmit = async (event?: React.FormEvent) => {
    event?.preventDefault();
    if (!canRun) return;
    await onRunAssist({
      action: selectedAction,
      sectionId: targetSectionId || undefined,
      sectionHeading: targetSection?.heading || undefined,
      secondarySectionId:
        activeConfig.requiresSecondSection && secondarySectionId ? secondarySectionId : undefined,
      selection: activeSelection ?? null,
      customPrompt: customPrompt.trim() || undefined
    });
  };

  const handleCopy = async (id: string, text: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedId(id);
      window.setTimeout(() => setCopiedId((prev) => (prev === id ? null : prev)), 1800);
    } catch {
      // Clipboard API unavailable
    }
  };

  const activeEntryMatchesSelection = Boolean(
    activeEntry &&
      activeSelection &&
      onReplaceSelection &&
      activeEntry.sectionId === activeSelection.sectionId &&
      activeSelection.text.length > 0
  );

  return (
    <div className="space-y-4 text-xs">
      {/* Mode Switch: Develop vs Revise */}
      <div
        role="tablist"
        aria-label="AI workflow mode"
        className="synthesis-input-clean grid grid-cols-2 gap-1 rounded-xl p-1"
      >
        <button
          type="button"
          role="tab"
          aria-selected={mode === "develop"}
          onClick={() => {
            setMode("develop");
            if (!DEVELOP_ACTIONS.includes(selectedAction)) {
              onSelectAction(DEVELOP_ACTIONS[0]);
            }
          }}
          className={cn(
            "rounded-lg px-2.5 py-1.5 text-[11.5px] font-semibold transition-all focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--focus-ring)]",
            mode === "develop"
              ? "synthesis-card-selected text-content-accent"
              : "text-content-muted hover:text-content-primary"
          )}
        >
          Develop
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={mode === "revise"}
          onClick={() => {
            setMode("revise");
            if (!REVISE_ACTIONS.includes(selectedAction)) {
              onSelectAction(REVISE_ACTIONS[0]);
            }
          }}
          className={cn(
            "rounded-lg px-2.5 py-1.5 text-[11.5px] font-semibold transition-all focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--focus-ring)]",
            mode === "revise"
              ? "synthesis-card-selected text-content-accent"
              : "text-content-muted hover:text-content-primary"
          )}
        >
          Revise
        </button>
      </div>

      {/* Develop quick workflows */}
      {mode === "develop" ? (
        <div className="synthesis-ai-callout rounded-2xl p-3 space-y-2.5">
          <div className="space-y-0.5">
            <p className="inline-flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-[0.12em] text-content-accent">
              <Wand2 className="h-3.5 w-3.5" aria-hidden="true" />
              Structure from sources
            </p>
            <p className="text-[11px] leading-snug text-content-secondary">
              {sourcesCount > 0
                ? `Use your ${sourcesCount} attached ${sourcesCount === 1 ? "item" : "items"} to discover themes or draft an editable outline.`
                : "Attach highlights or notes first to unlock source-grounded drafting."}
            </p>
          </div>
          <div className="flex flex-wrap gap-1.5">
            <Button
              type="button"
              size="sm"
              disabled={readOnly || sourcesCount === 0}
              onClick={onOpenGeneratePanel}
              className="flex-1 justify-center gap-1.5 rounded-xl text-[11.5px]"
            >
              <Sparkles className="h-3.5 w-3.5" aria-hidden="true" />
              Draft outline
            </Button>
            {onOpenConceptsPanel ? (
              <Button
                type="button"
                size="sm"
                variant="secondary"
                disabled={readOnly || sourcesCount === 0}
                onClick={onOpenConceptsPanel}
                className="gap-1.5 rounded-xl text-[11.5px]"
              >
                Concepts
              </Button>
            ) : null}
          </div>
        </div>
      ) : null}

      {/* Task Action Selector */}
      <form onSubmit={(event) => void handleSubmit(event)} className="space-y-3">
        <div className="space-y-1.5">
          <p className="text-[10.5px] font-semibold uppercase tracking-[0.12em] text-content-muted">
            {mode === "develop" ? "Explore gaps & quality" : "Assist current section"}
          </p>

          <div className="space-y-1" role="radiogroup" aria-label="AI task">
            {visibleActions.map((actionKey) => {
              const opt = SYNTHESIS_ASSIST_OPTIONS.find((item) => item.action === actionKey);
              if (!opt) return null;
              const Icon = ACTION_ICONS[opt.action];
              const isSelected = selectedAction === opt.action;
              return (
                <button
                  key={opt.action}
                  type="button"
                  role="radio"
                  aria-checked={isSelected}
                  disabled={readOnly}
                  onClick={() => onSelectAction(opt.action)}
                  className={cn(
                    "flex w-full items-start gap-2.5 rounded-xl px-2.5 py-2 text-left transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--focus-ring)] disabled:opacity-50",
                    isSelected
                      ? "synthesis-card-selected text-content-primary"
                      : "synthesis-card text-content-secondary hover:text-content-primary"
                  )}
                >
                  <Icon
                    className={cn(
                      "mt-0.5 h-3.5 w-3.5 shrink-0",
                      isSelected ? "text-content-accent" : "text-content-muted"
                    )}
                    aria-hidden="true"
                  />
                  <span className="min-w-0 flex-1">
                    <span className="block text-[11.5px] font-semibold leading-tight">
                      {opt.label}
                    </span>
                    <span className="mt-0.5 block text-[10.5px] leading-snug text-content-muted">
                      {opt.description}
                    </span>
                  </span>
                </button>
              );
            })}
          </div>
        </div>

        {/* Context Preview Strip — always tells the user what AI will see */}
        <div className="synthesis-card rounded-xl p-2.5 space-y-1.5 text-[11px]">
          <div className="flex flex-wrap items-center justify-between gap-1 text-content-muted">
            <span className="font-medium text-content-secondary">Context sent to AI</span>
            <span className="tabular-nums">
              {sourcesCount} {sourcesCount === 1 ? "source" : "sources"}
            </span>
          </div>

          {activeConfig.requiresSection && targetSection ? (
            <p className="truncate text-content-secondary">
              Section:{" "}
              <span className="font-medium text-content-primary">
                {targetSection.heading || "Untitled section"}
              </span>
            </p>
          ) : null}

          {activeSelection ? (
            <div className="flex items-start justify-between gap-2 rounded-lg border border-[var(--border-accent)]/35 bg-[var(--accent-primary)]/10 px-2 py-1.5">
              <p className="min-w-0 flex-1 line-clamp-2 text-[10.5px] text-content-primary">
                Selection: “{activeSelection.text}”
              </p>
              {onClearSelection ? (
                <button
                  type="button"
                  onClick={onClearSelection}
                  aria-label="Clear selected text"
                  className="shrink-0 text-content-muted hover:text-content-primary"
                >
                  <X className="h-3 w-3" aria-hidden="true" />
                </button>
              ) : null}
            </div>
          ) : null}

          {sections.length > 1 && activeConfig.requiresSecondSection ? (
            <div className="space-y-1 pt-1">
              <label htmlFor="synthesis-secondary-section" className="text-[10.5px] text-content-muted">
                Connect with section
              </label>
              <select
                id="synthesis-secondary-section"
                value={secondarySectionId}
                disabled={readOnly}
                onChange={(event) => onSelectSecondarySection(event.target.value)}
                className="synthesis-input-clean h-8 w-full rounded-lg px-2 text-[11px]"
              >
                <option value="">Choose second section…</option>
                {sections
                  .filter((section) => section.id !== targetSectionId)
                  .map((section, idx) => (
                    <option key={section.id} value={section.id}>
                      {String(idx + 1).padStart(2, "0")} · {section.heading || "Untitled"}
                    </option>
                  ))}
              </select>
            </div>
          ) : null}
        </div>

        {/* Optional Prompt & Run Button */}
        <div className="synthesis-input-clean rounded-xl p-2.5">
          <label htmlFor="synthesis-ai-custom-prompt" className="sr-only">
            Ask a specific question or angle
          </label>
          <AutoGrowTextarea
            id="synthesis-ai-custom-prompt"
            value={customPrompt}
            disabled={readOnly}
            minRows={2}
            onChange={(event) => onChangeCustomPrompt(event.target.value)}
            onKeyDown={(event) => {
              if ((event.metaKey || event.ctrlKey) && event.key === "Enter") {
                event.preventDefault();
                void handleSubmit();
              }
            }}
            placeholder="Optional question or angle… (Ctrl+Enter to run)"
            className="text-xs leading-relaxed"
          />
          <div className="mt-2 flex items-center justify-between gap-2 border-t border-subtle pt-2">
            <span className="truncate text-[10px] text-content-muted">
              Never overwrites your draft
            </span>
            <Button
              type="submit"
              size="sm"
              loading={isLoading}
              disabled={!canRun}
              className="h-7 shrink-0 gap-1.5 rounded-lg px-3 text-[11px]"
            >
              <Sparkles className="h-3 w-3" aria-hidden="true" />
              {isLoading ? "Running…" : "Run"}
            </Button>
          </div>
        </div>
      </form>

      {/* Truthful Progress Indicator */}
      <AnimatePresence>
        {isLoading ? (
          <motion.div
            role="status"
            aria-live="polite"
            initial={reducedMotion ? { opacity: 0 } : { opacity: 0, y: 4 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0 }}
            className="synthesis-card space-y-2 rounded-xl p-3"
          >
            <div className="flex items-center gap-2 text-[11.5px] font-medium text-content-primary">
              <span className="relative flex h-2 w-2 shrink-0" aria-hidden="true">
                <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-[var(--accent-primary)] opacity-75" />
                <span className="relative inline-flex h-2 w-2 rounded-full bg-[var(--accent-primary)]" />
              </span>
              <span>{HONEST_PROGRESS_STAGES[progressStageIndex]}</span>
            </div>
            <div className="h-1 w-full overflow-hidden rounded-full bg-surface-subtle">
              <div
                className={cn(
                  "h-full w-2/5 rounded-full bg-[var(--accent-primary)]",
                  !reducedMotion && "animate-pulse"
                )}
              />
            </div>
            <p className="text-[10.5px] text-content-muted">
              Your previous suggestions stay visible below until the new response returns.
            </p>
          </motion.div>
        ) : null}
      </AnimatePresence>

      {/* Actionable Error Banner */}
      <AnimatePresence>
        {errorState ? (
          <motion.div
            role="alert"
            initial={reducedMotion ? { opacity: 0 } : { opacity: 0, y: 4 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0 }}
            className="space-y-2 rounded-xl border border-red-500/40 bg-red-500/10 p-3 text-[11px] text-red-100"
          >
            <div className="flex items-start gap-2">
              <AlertCircle className="mt-0.5 h-3.5 w-3.5 shrink-0 text-red-300" aria-hidden="true" />
              <div className="min-w-0 flex-1 space-y-1">
                <p className="font-medium leading-snug">{errorState.message}</p>
                {errorState.requestId ? (
                  <p className="font-mono text-[10px] text-red-200/75">
                    Ref: {errorState.requestId}
                  </p>
                ) : null}
              </div>
              <button
                type="button"
                onClick={onDismissError}
                aria-label="Dismiss error"
                className="text-red-200 hover:text-white"
              >
                <X className="h-3.5 w-3.5" aria-hidden="true" />
              </button>
            </div>
            <div className="flex flex-wrap gap-1.5 pl-5">
              {errorState.isConflict && onReloadFromServer ? (
                <Button
                  type="button"
                  size="sm"
                  variant="secondary"
                  onClick={onReloadFromServer}
                  className="h-6 rounded-lg px-2.5 text-[10.5px]"
                >
                  Reload latest
                </Button>
              ) : null}
              <Button
                type="button"
                size="sm"
                variant="secondary"
                disabled={isLoading}
                onClick={() => void onRetryLast()}
                className="h-6 gap-1 rounded-lg px-2.5 text-[10.5px]"
              >
                <RefreshCw className="h-3 w-3" aria-hidden="true" />
                Try again
              </Button>
            </div>
          </motion.div>
        ) : null}
      </AnimatePresence>

      {/* Active Result Card (visually distinct AI surface + Markdown) */}
      <AnimatePresence mode="wait">
        {activeEntry ? (
          <motion.div
            key={activeEntry.id}
            initial={reducedMotion ? { opacity: 0 } : { opacity: 0, y: 6 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0 }}
            transition={{ duration: reducedMotion ? 0.08 : 0.18, ease: MOTION_EASE.out }}
            className="synthesis-ai-callout space-y-3 rounded-2xl p-3.5"
          >
            <div className="flex items-start justify-between gap-2">
              <div className="min-w-0">
                <span className="inline-flex items-center gap-1.5 text-[11px] font-semibold text-content-accent">
                  <Sparkles className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                  <span className="truncate">{activeEntry.actionLabel}</span>
                </span>
                <p className="mt-0.5 text-[10px] text-content-muted">
                  AI suggestion · not yet applied · {formatRelativeSavedTime(activeEntry.createdAt)}
                </p>
              </div>
              <div className="flex shrink-0 items-center gap-1">
                <button
                  type="button"
                  onClick={() => void handleCopy(activeEntry.id, activeEntry.response.suggestion)}
                  aria-label="Copy suggestion"
                  className="grid h-6 w-6 place-items-center rounded-lg text-content-muted hover:bg-surface-hover hover:text-content-primary"
                >
                  {copiedId === activeEntry.id ? (
                    <Check className="h-3.5 w-3.5 text-emerald-400" aria-hidden="true" />
                  ) : (
                    <Copy className="h-3.5 w-3.5" aria-hidden="true" />
                  )}
                </button>
                <button
                  type="button"
                  onClick={onDismissActive}
                  aria-label="Dismiss suggestion"
                  className="grid h-6 w-6 place-items-center rounded-lg text-content-muted hover:bg-surface-hover hover:text-content-primary"
                >
                  <X className="h-3.5 w-3.5" aria-hidden="true" />
                </button>
              </div>
            </div>

            {activeEntry.selectedText ? (
              <div className="rounded-lg border border-subtle bg-surface-subtle/70 px-2.5 py-1.5 text-[10.5px] text-content-muted">
                For selection: “{activeEntry.selectedText.slice(0, 120)}
                {activeEntry.selectedText.length > 120 ? "…" : ""}”
              </div>
            ) : null}

            <div className="reading-prose text-[12.5px] leading-relaxed text-content-primary">
              <ReaderMarkdown content={activeEntry.response.suggestion} />
            </div>

            {(Array.isArray(activeEntry.response.notes)
              ? activeEntry.response.notes.length > 0
              : Boolean(activeEntry.response.notes?.trim())) ? (
              <div className="space-y-1 border-t border-subtle pt-2">
                <p className="text-[10.5px] font-semibold uppercase tracking-[0.08em] text-content-muted">
                  Source grounding & gaps
                </p>
                {Array.isArray(activeEntry.response.notes) ? (
                  <ul className="list-disc space-y-1 pl-4 text-[11px] text-content-secondary">
                    {activeEntry.response.notes.map((note, idx) => (
                      <li key={idx}>{note}</li>
                    ))}
                  </ul>
                ) : (
                  <p className="text-[11px] leading-relaxed text-content-secondary">
                    {activeEntry.response.notes}
                  </p>
                )}
              </div>
            ) : null}

            {activeEntry.response.referencedSources.length > 0 ? (
              <div className="flex flex-wrap gap-1 pt-0.5">
                {activeEntry.response.referencedSources.map((src, idx) => (
                  <span
                    key={`${src.itemId}-${idx}`}
                    className="synthesis-card rounded-full px-2 py-0.5 text-[10px] text-content-secondary"
                  >
                    {src.itemType === "note" ? "Note · " : "Highlight · "}
                    {src.articleTitle || "Source"}
                  </span>
                ))}
              </div>
            ) : null}

            {activeEntry.response.followUpQuestions.length > 0 ? (
              <div className="space-y-1.5 border-t border-subtle pt-2">
                <div className="flex items-center justify-between gap-2">
                  <p className="flex items-center gap-1 text-[11px] font-medium text-content-secondary">
                    <HelpCircle className="h-3 w-3 text-content-accent" aria-hidden="true" />
                    Follow-up questions
                  </p>
                  {!readOnly ? (
                    <button
                      type="button"
                      onClick={() => onAddOpenQuestions(activeEntry.response.followUpQuestions)}
                      className="text-[10.5px] font-medium text-content-accent hover:underline"
                    >
                      + Open Questions
                    </button>
                  ) : null}
                </div>
                <ul className="list-disc space-y-1 pl-4 text-[11px] text-content-muted">
                  {activeEntry.response.followUpQuestions.map((q, idx) => (
                    <li key={idx}>{q}</li>
                  ))}
                </ul>
              </div>
            ) : null}

            {!readOnly ? (
              <div className="flex flex-wrap gap-1.5 border-t border-subtle pt-2.5">
                {activeEntryMatchesSelection && activeSelection ? (
                  <Button
                    type="button"
                    size="sm"
                    onClick={() =>
                      onReplaceSelection!(activeSelection, activeEntry.response.suggestion)
                    }
                    className="h-7 gap-1 rounded-lg px-2.5 text-[11px]"
                  >
                    <Replace className="h-3 w-3" aria-hidden="true" />
                    Replace selection
                  </Button>
                ) : null}
                {targetSectionId ? (
                  <Button
                    type="button"
                    size="sm"
                    variant={activeEntryMatchesSelection ? "secondary" : "primary"}
                    onClick={() =>
                      onInsertIntoSection(targetSectionId, activeEntry.response.suggestion)
                    }
                    className="h-7 gap-1 rounded-lg px-2.5 text-[11px]"
                  >
                    <Check className="h-3 w-3" aria-hidden="true" />
                    Append
                  </Button>
                ) : null}
                <Button
                  type="button"
                  size="sm"
                  variant="secondary"
                  onClick={() =>
                    onCreateSectionFromSuggestion(
                      activeEntry.actionLabel,
                      activeEntry.response.suggestion
                    )
                  }
                  className="h-7 gap-1 rounded-lg px-2.5 text-[11px]"
                >
                  <Plus className="h-3 w-3" aria-hidden="true" />
                  New section
                </Button>
                <Button
                  type="button"
                  size="sm"
                  variant="ghost"
                  disabled={isLoading}
                  onClick={() => void onRetryLast()}
                  className="h-7 gap-1 rounded-lg px-2 text-[11px]"
                >
                  <RefreshCw className="h-3 w-3" aria-hidden="true" />
                  Retry
                </Button>
              </div>
            ) : null}
          </motion.div>
        ) : !isLoading && !errorState ? (
          <div className="synthesis-card rounded-xl p-3 text-center text-[11px] leading-relaxed text-content-muted">
            Choose a task above and click <span className="font-medium text-content-secondary">Run</span>.
            Results appear here and stay preserved during this session.
          </div>
        ) : null}
      </AnimatePresence>

      {/* Session History */}
      {history.length > 1 ? (
        <div className="border-t border-subtle pt-3">
          <div className="flex items-center justify-between gap-2">
            <button
              type="button"
              onClick={() => setHistoryOpen((prev) => !prev)}
              aria-expanded={historyOpen}
              className="inline-flex items-center gap-1.5 text-[11px] font-medium text-content-secondary hover:text-content-primary"
            >
              <History className="h-3.5 w-3.5 text-content-accent" aria-hidden="true" />
              Session history ({history.length})
            </button>
            {historyOpen ? (
              <button
                type="button"
                onClick={onClearHistory}
                className="text-[10.5px] text-content-muted hover:text-content-primary"
              >
                Clear
              </button>
            ) : null}
          </div>

          {historyOpen ? (
            <div className="mt-2 space-y-1">
              {history.map((entry) => {
                const isCurrent = activeEntry?.id === entry.id;
                return (
                  <button
                    key={entry.id}
                    type="button"
                    onClick={() => onSelectHistoryEntry(entry.id)}
                    className={cn(
                      "flex w-full items-center justify-between gap-2 rounded-lg px-2.5 py-1.5 text-left text-[11px] transition-colors",
                      isCurrent
                        ? "synthesis-card-selected text-content-accent"
                        : "text-content-secondary hover:bg-surface-hover"
                    )}
                  >
                    <span className="min-w-0 flex-1 truncate font-medium">
                      {entry.actionLabel}
                      {entry.sectionHeading ? ` · ${entry.sectionHeading}` : ""}
                    </span>
                    <span className="inline-flex shrink-0 items-center gap-1 text-[10px] text-content-muted">
                      <Clock className="h-2.5 w-2.5" aria-hidden="true" />
                      {formatRelativeSavedTime(entry.createdAt)}
                    </span>
                  </button>
                );
              })}
            </div>
          ) : null}
        </div>
      ) : null}
    </div>
  );
}
