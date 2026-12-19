import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { motion } from "framer-motion";
import {
  AlertTriangle,
  Archive,
  ArrowLeft,
  BookOpen,
  Check,
  ExternalLink,
  Globe,
  ListTree,
  MoreHorizontal,
  Plus,
  RefreshCw,
  RotateCcw,
  Sparkles,
  Trash2
} from "lucide-react";
import { Link, useNavigate, useParams } from "react-router-dom";
import { useAppDispatch } from "../../app/hooks";
import { Button } from "../../components/ui/Button";
import { FloatingDropdown } from "../../components/ui/FloatingDropdown";
import { ModalDialog } from "../../motion/overlays";
import { MOTION_EASE, useReducedMotionPreference } from "../../motion/system";
import { pushToast } from "../../features/ui/uiSlice";
import { cn } from "../../utils/cn";
import { getErrorMessage } from "../../utils/errors";
import { ConceptDiscoveryPanel } from "../../features/synthesis/components/ConceptDiscoveryPanel";
import { PublishSynthesisDialog } from "../../features/synthesis/components/PublishSynthesisDialog";
import { SourceSelectionWorkspace } from "../../features/synthesis/components/SourceSelectionWorkspace";
import { SynthesisAIAssistant } from "../../features/synthesis/components/SynthesisAIAssistant";
import { SynthesisEditor } from "../../features/synthesis/components/SynthesisEditor";
import { SynthesisErrorBoundary } from "../../features/synthesis/components/SynthesisErrorBoundary";
import { SynthesisGenerationPanel } from "../../features/synthesis/components/SynthesisGenerationPanel";
import { SynthesisOutline } from "../../features/synthesis/components/SynthesisOutline";
import { SynthesisSideDrawer } from "../../features/synthesis/components/SynthesisSideDrawer";
import { SynthesisSourcePanel } from "../../features/synthesis/components/SynthesisSourcePanel";
import { SynthesisSpringTabs } from "../../features/synthesis/components/SynthesisSpringTabs";
import { useSynthesisAiSession } from "../../features/synthesis/hooks/useSynthesisAiSession";
import { useSynthesisAutosave } from "../../features/synthesis/hooks/useSynthesisAutosave";
import {
  useAnalyzeSynthesisSourcesMutation,
  useArchiveSynthesisMutation,
  useDeleteSynthesisMutation,
  useGenerateSynthesisDraftMutation,
  useRestoreSynthesisMutation,
  useSynthesisByIdQuery,
  useUpdateSynthesisSourcesMutation
} from "../../features/synthesis/synthesisApi";
import type {
  HydratedSourceItem,
  SourceSelectionInputItem,
  SynthesisEditorSelection,
  SynthesisSuggestedOutlineItem,
  SynthesisTone
} from "../../features/synthesis/synthesis.types";
import {
  createLocalId,
  ensureCitationForSourceItem,
  formatRelativeSavedTime,
  getConceptStats,
  getSourceItemKey,
  STATUS_LABELS
} from "../../features/synthesis/utils/synthesis.utils";

function useIsUltrawideWorkspace() {
  const [isUltrawide, setIsUltrawide] = useState(() =>
    typeof window !== "undefined" ? window.innerWidth >= 1440 : false
  );

  useEffect(() => {
    const mq = window.matchMedia("(min-width: 1440px)");
    const update = () => setIsUltrawide(mq.matches);
    update();
    mq.addEventListener("change", update);
    return () => mq.removeEventListener("change", update);
  }, []);

  return isUltrawide;
}

export function SynthesisWorkspacePage() {
  const { id = "" } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const dispatch = useAppDispatch();
  const reducedMotion = useReducedMotionPreference();
  const isUltrawide = useIsUltrawideWorkspace();

  const [leftTab, setLeftTab] = useState<"sources" | "concepts">("sources");
  const [rightTab, setRightTab] = useState<"ai" | "outline">("ai");
  // Docked visibility on >=1440px vs clean edge drawer on standard laptop/tablet/mobile
  const [leftOpen, setLeftOpen] = useState(() =>
    typeof window !== "undefined" ? window.innerWidth >= 1440 : false
  );
  const [rightOpen, setRightOpen] = useState(() =>
    typeof window !== "undefined" ? window.innerWidth >= 1440 : false
  );

  const [activeSectionId, setActiveSectionId] = useState<string | null>(null);
  const [activeSelection, setActiveSelection] = useState<SynthesisEditorSelection | null>(null);
  const [addSourcesOpen, setAddSourcesOpen] = useState(false);
  const [generateOpen, setGenerateOpen] = useState(false);
  const [publishOpen, setPublishOpen] = useState(false);
  const [deleteOpen, setDeleteOpen] = useState(false);
  const [generateError, setGenerateError] = useState<string | null>(null);
  const [analyzeError, setAnalyzeError] = useState<string | null>(null);
  const [actionsMenuOpen, setActionsMenuOpen] = useState(false);
  const actionsTriggerRef = useRef<HTMLButtonElement | null>(null);
  const [suggestedOutline, setSuggestedOutline] = useState<SynthesisSuggestedOutlineItem[]>([]);

  const aiSession = useSynthesisAiSession(id);

  const closeOverlayDrawers = useCallback(() => {
    if (!isUltrawide) {
      setLeftOpen(false);
      setRightOpen(false);
    }
  }, [isUltrawide]);

  const openAddSourcesModal = useCallback(() => {
    closeOverlayDrawers();
    setAddSourcesOpen(true);
  }, [closeOverlayDrawers]);

  const openGenerateModal = useCallback(() => {
    closeOverlayDrawers();
    setGenerateError(null);
    setGenerateOpen(true);
  }, [closeOverlayDrawers]);

  const openPublishModal = useCallback(() => {
    closeOverlayDrawers();
    setPublishOpen(true);
  }, [closeOverlayDrawers]);

  const openDeleteModal = useCallback(() => {
    closeOverlayDrawers();
    setDeleteOpen(true);
  }, [closeOverlayDrawers]);

  const {
    data,
    isLoading,
    isError,
    error,
    refetch
  } = useSynthesisByIdQuery(id, { skip: !id });

  const [updateSources, updateSourcesState] = useUpdateSynthesisSourcesMutation();
  const [analyzeSources, analyzeState] = useAnalyzeSynthesisSourcesMutation();
  const [generateDraft, generateState] = useGenerateSynthesisDraftMutation();
  const [archiveSynthesis] = useArchiveSynthesisMutation();
  const [restoreSynthesis] = useRestoreSynthesisMutation();
  const [deleteSynthesis, deleteState] = useDeleteSynthesisMutation();

  const autosave = useSynthesisAutosave(data?.synthesis, refetch);
  const draft = autosave.draft;
  const hydratedSources = data?.hydratedSources ?? [];
  const missingSourceCount = data?.missingSourceCount ?? 0;

  const alreadyAttachedKeys = useMemo(
    () =>
      new Set((draft?.sourceItems ?? []).map((item) => getSourceItemKey(item))),
    [draft?.sourceItems]
  );

  const activeSection = useMemo(() => {
    if (!draft?.sections.length) return undefined;
    return draft.sections.find((s) => s.id === activeSectionId) ?? draft.sections[0];
  }, [activeSectionId, draft?.sections]);

  const handleAnalyze = useCallback(
    async ({ focusTopic, preserveAccepted }: { focusTopic?: string; preserveAccepted: boolean }) => {
      if (!draft) return;
      setAnalyzeError(null);
      const flushed = await autosave.flushSave();
      if (!flushed) {
        setAnalyzeError("Could not save your latest edits before analyzing. Resolve the save issue or conflict first.");
        return;
      }
      try {
        const result = await analyzeSources({
          id: draft._id,
          focusTopic,
          preserveAccepted,
          expectedRevision: draft.revision >= 1 ? draft.revision : undefined
        }).unwrap();
        autosave.syncFromServerDoc(result.synthesis);
        setSuggestedOutline(result.suggestedOutline ?? []);
        dispatch(
          pushToast({
            title: "Concept map updated from attached sources",
            tone: "success"
          })
        );
      } catch (err) {
        const msg = getErrorMessage(err, "Concept analysis unavailable right now. Your draft is safe.");
        setAnalyzeError(msg);
        dispatch(pushToast({ title: msg, tone: "error" }));
      }
    },
    [analyzeSources, autosave, dispatch, draft]
  );

  const handleGenerate = useCallback(
    async (input: {
      tone: SynthesisTone;
      customHeadings: string[];
      includeReflectionPrompts: boolean;
      replaceExistingSections: boolean;
    }) => {
      if (!draft) return;
      setGenerateError(null);
      const flushed = await autosave.flushSave();
      if (!flushed) {
        setGenerateError("Could not save your latest edits before generating. Resolve the save issue or conflict first.");
        return;
      }
      try {
        const result = await generateDraft({
          id: draft._id,
          ...input,
          expectedRevision: draft.revision >= 1 ? draft.revision : undefined
        }).unwrap();
        autosave.syncFromServerDoc(result.synthesis);
        setGenerateOpen(false);
        const firstSectionId = result.synthesis.sections?.[0]?.id;
        if (firstSectionId) {
          setActiveSectionId(firstSectionId);
        }
        dispatch(
          pushToast({
            title: `Draft generated (${result.synthesis.sections?.length ?? 0} sections inserted into editor)`,
            tone: "success"
          })
        );
      } catch (err) {
        const msg = getErrorMessage(err, "Could not generate draft right now.");
        setGenerateError(msg);
        dispatch(
          pushToast({
            title: msg,
            tone: "error"
          })
        );
      }
    },
    [autosave, dispatch, draft, generateDraft]
  );

  const handleAttachSources = useCallback(
    async (items: SourceSelectionInputItem[]) => {
      if (!draft || items.length === 0) return;
      const flushed = await autosave.flushSave();
      if (!flushed) {
        dispatch(
          pushToast({
            title: "Save or resolve the version conflict before changing sources.",
            tone: "error"
          })
        );
        return;
      }
      try {
        const result = await updateSources({
          id: draft._id,
          body: {
            mode: "add",
            items,
            expectedRevision: draft.revision >= 1 ? draft.revision : undefined
          }
        }).unwrap();
        autosave.syncFromServerDoc(result.synthesis);
        setAddSourcesOpen(false);
        dispatch(
          pushToast({
            title: `Attached ${items.length} ${items.length === 1 ? "item" : "items"}`,
            tone: "success"
          })
        );
      } catch (err) {
        dispatch(
          pushToast({
            title: getErrorMessage(err, "Could not attach selected sources."),
            tone: "error"
          })
        );
      }
    },
    [autosave, dispatch, draft, updateSources]
  );

  const handleRemoveSource = useCallback(
    async (item: HydratedSourceItem) => {
      if (!draft) return;
      const flushed = await autosave.flushSave();
      if (!flushed) {
        dispatch(
          pushToast({
            title: "Save or resolve the version conflict before removing sources.",
            tone: "error"
          })
        );
        return;
      }
      try {
        const result = await updateSources({
          id: draft._id,
          body: {
            mode: "remove",
            items: [{ itemType: item.itemType, itemId: item.itemId, sourceId: item.sourceId }],
            expectedRevision: draft.revision >= 1 ? draft.revision : undefined
          }
        }).unwrap();
        autosave.syncFromServerDoc(result.synthesis);
      } catch (err) {
        dispatch(
          pushToast({
            title: getErrorMessage(err, "Could not remove source item."),
            tone: "error"
          })
        );
      }
    },
    [autosave, dispatch, draft, updateSources]
  );

  const handleCiteSourceInActiveSection = useCallback(
    (sourceItem: HydratedSourceItem) => {
      if (!draft) return;
      const targetId = activeSection?.id ?? draft.sections[0]?.id;
      if (!targetId) {
        const newSectionId = createLocalId("sec");
        autosave.updateDraft((prev) => {
          const { citations, citationId } = ensureCitationForSourceItem(prev.citations, sourceItem);
          return {
            ...prev,
            citations,
            sections: [
              ...prev.sections,
              {
                id: newSectionId,
                heading: sourceItem.article?.title || "Key Concept",
                content: "",
                contentOrigin: "user",
                citationIds: [citationId],
                position: prev.sections.length
              }
            ]
          };
        });
        setActiveSectionId(newSectionId);
        return;
      }

      autosave.updateDraft((prev) => {
        const { citations, citationId } = ensureCitationForSourceItem(prev.citations, sourceItem);
        return {
          ...prev,
          citations,
          sections: prev.sections.map((section) =>
            section.id === targetId && !section.citationIds.includes(citationId)
              ? { ...section, citationIds: [...section.citationIds, citationId] }
              : section
          )
        };
      });
      dispatch(pushToast({ title: "Source citation linked to section", tone: "info" }));
    },
    [activeSection?.id, autosave, dispatch, draft]
  );

  const handleJumpToSection = (sectionId: string) => {
    setActiveSectionId(sectionId);
    if (!isUltrawide) setRightOpen(false);
    requestAnimationFrame(() => {
      document.getElementById(`synthesis-section-${sectionId}`)?.scrollIntoView({
        behavior: "smooth",
        block: "center"
      });
    });
  };

  const handleJumpToReflection = () => {
    if (!isUltrawide) setRightOpen(false);
    requestAnimationFrame(() => {
      document.getElementById("synthesis-reflection")?.scrollIntoView({
        behavior: "smooth",
        block: "start"
      });
    });
  };

  if (isLoading) {
    return (
      <div className="synthesis-workspace app-fluid-page mx-auto w-full max-w-[46rem] space-y-8 pt-6">
        <div className="h-12 animate-pulse rounded-2xl bg-surface-subtle" />
        <div className="space-y-4">
          <div className="h-12 w-2/3 animate-pulse rounded-xl bg-surface-subtle" />
          <div className="h-6 w-1/2 animate-pulse rounded-lg bg-surface-subtle" />
        </div>
        <div className="h-64 animate-pulse rounded-2xl bg-surface-subtle" />
      </div>
    );
  }

  if (isError || !draft) {
    return (
      <div className="synthesis-workspace app-fluid-page mx-auto w-full max-w-xl py-16 text-center">
        <h1 className="font-editorial text-2xl font-semibold text-content-primary">
          Synthesis unavailable
        </h1>
        <p className="mt-2 text-sm text-content-muted">
          {getErrorMessage(error, "We could not open this Synthesis workspace.")}
        </p>
        <div className="mt-5 flex justify-center gap-2">
          <Button variant="secondary" onClick={() => navigate("/synthesis")}>
            Back to Synthesis
          </Button>
          <Button onClick={() => void refetch()}>Retry</Button>
        </div>
      </div>
    );
  }

  const readOnly = draft.status === "archived";
  const { visible: visibleConcepts } = getConceptStats(draft.concepts);

  const leftRailContent = (
    <div className="space-y-4">
      <SynthesisSpringTabs
        layoutId="synthesis-left-tabs"
        value={leftTab}
        onChange={setLeftTab}
        className="w-full"
        items={[
          { value: "sources", label: "Sources", badge: hydratedSources.length },
          { value: "concepts", label: "Concepts", badge: visibleConcepts.length }
        ]}
      />

      {leftTab === "sources" ? (
        <SynthesisSourcePanel
          hydratedSources={hydratedSources}
          missingSourceCount={missingSourceCount}
          activeSectionTitle={activeSection?.heading}
          readOnly={readOnly}
          onAddSourcesClick={openAddSourcesModal}
          onRemoveSource={(item) => void handleRemoveSource(item)}
          onCiteSource={handleCiteSourceInActiveSection}
        />
      ) : (
        <ConceptDiscoveryPanel
          concepts={draft.concepts}
          connections={draft.connections}
          contradictions={draft.contradictions}
          missingContext={draft.missingContext}
          suggestedOutline={suggestedOutline}
          hydratedSources={hydratedSources}
          isAnalyzing={analyzeState.isLoading}
          analyzeError={analyzeError}
          onDismissAnalyzeError={() => setAnalyzeError(null)}
          readOnly={readOnly}
          onAnalyze={handleAnalyze}
          onChangeConcepts={(next) =>
            autosave.updateDraft((prev) => ({ ...prev, concepts: next }))
          }
          onChangeConnections={(next) =>
            autosave.updateDraft((prev) => ({ ...prev, connections: next }))
          }
          onAddSectionFromOutline={(item) => {
            const newId = createLocalId("sec");
            autosave.updateDraft((prev) => ({
              ...prev,
              sections: [
                ...prev.sections,
                {
                  id: newId,
                  heading: item.heading,
                  content: "",
                  contentOrigin: "user",
                  citationIds: [],
                  position: prev.sections.length
                }
              ]
            }));
            handleJumpToSection(newId);
          }}
          onOpenGenerate={openGenerateModal}
        />
      )}
    </div>
  );

  const rightRailContent = (
    <div className="space-y-4">
      <SynthesisSpringTabs
        layoutId="synthesis-right-tabs"
        value={rightTab}
        onChange={setRightTab}
        className="w-full"
        items={[
          { value: "ai", label: "AI Assistant" },
          { value: "outline", label: "Outline", badge: draft.sections.length }
        ]}
      />

      {rightTab === "ai" ? (
        <SynthesisAIAssistant
          sections={draft.sections}
          sourcesCount={hydratedSources.length}
          activeSectionId={activeSection?.id}
          activeSelection={activeSelection}
          readOnly={readOnly}
          selectedAction={aiSession.selectedAction}
          onSelectAction={aiSession.setSelectedAction}
          secondarySectionId={aiSession.secondarySectionId}
          onSelectSecondarySection={aiSession.setSecondarySectionId}
          customPrompt={aiSession.customPrompt}
          onChangeCustomPrompt={aiSession.setCustomPrompt}
          history={aiSession.history}
          activeEntry={aiSession.activeEntry}
          onSelectHistoryEntry={aiSession.setActiveEntryId}
          onClearHistory={aiSession.clearHistory}
          errorState={aiSession.errorState}
          isLoading={aiSession.isLoading}
          onRunAssist={aiSession.runAssist}
          onRetryLast={aiSession.retryLast}
          onDismissActive={aiSession.dismissActive}
          onDismissError={aiSession.dismissError}
          onClearSelection={() => setActiveSelection(null)}
          onInsertIntoSection={(sectionId, text) => {
            autosave.updateDraft((prev) => ({
              ...prev,
              sections: prev.sections.map((section) =>
                section.id === sectionId
                  ? {
                      ...section,
                      contentOrigin:
                        section.contentOrigin === "user" ? "mixed" : section.contentOrigin,
                      content: section.content.trim()
                        ? `${section.content.trimEnd()}\n\n${text}`
                        : text
                    }
                  : section
              )
            }));
            dispatch(pushToast({ title: "Inserted suggestion into section", tone: "success" }));
          }}
          onReplaceSelection={(selection, replacementText) => {
            let replaced = false;
            autosave.updateDraft((prev) => ({
              ...prev,
              sections: prev.sections.map((section) => {
                if (section.id !== selection.sectionId) return section;
                const currentSlice = section.content.slice(selection.start, selection.end);
                if (currentSlice.trim() === selection.text.trim()) {
                  replaced = true;
                  return {
                    ...section,
                    contentOrigin:
                      section.contentOrigin === "user" ? "mixed" : section.contentOrigin,
                    content:
                      section.content.slice(0, selection.start) +
                      replacementText +
                      section.content.slice(selection.end)
                  };
                }
                // Fallback safely if text shifted: append instead of corrupting offsets
                return section;
              })
            }));
            if (replaced) {
              setActiveSelection(null);
              dispatch(pushToast({ title: "Replaced selected text", tone: "success" }));
            } else {
              dispatch(
                pushToast({
                  title: "Selection changed since you ran AI — use Append or New section instead.",
                  tone: "info"
                })
              );
            }
          }}
          onCreateSectionFromSuggestion={(heading, content) => {
            const newId = createLocalId("sec");
            autosave.updateDraft((prev) => ({
              ...prev,
              sections: [
                ...prev.sections,
                {
                  id: newId,
                  heading,
                  content,
                  contentOrigin: "mixed",
                  citationIds: [],
                  position: prev.sections.length
                }
              ]
            }));
            handleJumpToSection(newId);
            dispatch(pushToast({ title: "Created section from suggestion", tone: "success" }));
          }}
          onAddOpenQuestions={(questions) => {
            autosave.updateDraft((prev) => ({
              ...prev,
              openQuestions: Array.from(new Set([...prev.openQuestions, ...questions]))
            }));
            dispatch(pushToast({ title: "Added questions to Open Questions", tone: "success" }));
          }}
          onOpenGeneratePanel={openGenerateModal}
          onOpenConceptsPanel={() => {
            setLeftTab("concepts");
            setLeftOpen(true);
          }}
          onReloadFromServer={() => void autosave.reloadFromServer()}
        />
      ) : (
        <SynthesisOutline
          sections={draft.sections}
          concepts={draft.concepts}
          activeSectionId={activeSection?.id}
          hasReflection={Boolean(draft.reflection?.trim())}
          onJumpToSection={handleJumpToSection}
          onJumpToReflection={handleJumpToReflection}
        />
      )}
    </div>
  );

  return (
    <SynthesisErrorBoundary>
      <motion.div
        initial={reducedMotion ? false : { opacity: 0 }}
        animate={{ opacity: 1 }}
        transition={{ duration: reducedMotion ? 0 : 0.22, ease: MOTION_EASE.out }}
        className="synthesis-workspace mx-auto w-full max-w-[96rem] px-3 pb-2 sm:px-6"
      >
      {/* Floating Glass Workspace Command Bar */}
      <div className="sticky top-[4.25rem] z-20 mx-auto mb-6 max-w-[76rem]">
        <div className="synthesis-glass-bar flex flex-wrap items-center justify-between gap-3 rounded-2xl px-4 py-2.5 sm:px-5 sm:py-3">
          <div className="flex flex-wrap items-center gap-3 text-[13px] sm:text-sm">
            <Link
              to="/synthesis"
              className="inline-flex items-center gap-1.5 rounded-xl px-3 py-1.5 font-medium text-content-secondary transition-colors hover:bg-surface-hover hover:text-content-primary"
            >
              <ArrowLeft className="h-4 w-4" aria-hidden="true" />
              Synthesis
            </Link>

            <span className="h-4 w-px bg-[var(--border-subtle)]" aria-hidden="true" />

            <span className="synthesis-card rounded-full px-3 py-1 text-xs font-semibold text-content-secondary">
              {STATUS_LABELS[draft.status]}
            </span>

            {/* Tactile animated save state dot */}
            <span className="inline-flex items-center gap-1.5 text-xs text-content-muted sm:text-[13px]">
              {autosave.status === "saving" ? (
                <>
                  <span className="relative flex h-2 w-2" aria-hidden="true">
                    <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-[var(--accent-primary)] opacity-75" />
                    <span className="relative inline-flex h-2 w-2 rounded-full bg-[var(--accent-primary)]" />
                  </span>
                  Saving…
                </>
              ) : autosave.status === "saved" ? (
                <>
                  <Check className="h-3.5 w-3.5 text-emerald-400" aria-hidden="true" />
                  Saved {formatRelativeSavedTime(autosave.lastSavedAt)}
                </>
              ) : autosave.status === "dirty" ? (
                <>
                  <span className="h-1.5 w-1.5 rounded-full bg-amber-400" aria-hidden="true" />
                  Unsaved…
                </>
              ) : autosave.status === "error" ? (
                <button
                  type="button"
                  onClick={() => void autosave.flushSave()}
                  className="inline-flex items-center gap-1 font-medium text-red-400 hover:underline"
                >
                  <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />
                  Retry save
                </button>
              ) : autosave.status === "conflict" ? (
                <span className="font-medium text-amber-300">Conflict detected</span>
              ) : (
                <span>Updated {formatRelativeSavedTime(draft.updatedAt)}</span>
              )}
            </span>
          </div>

          {/* Right Workflow & Utility Toggles: Sources -> Develop -> Write/AI -> Outline */}
          <div className="flex flex-wrap items-center gap-1.5 sm:gap-2">
            <button
              type="button"
              onClick={() => {
                setLeftTab("sources");
                setLeftOpen((prev) => (prev && leftTab === "sources" ? false : true));
              }}
              aria-pressed={leftOpen && leftTab === "sources"}
              className={cn(
                "inline-flex min-h-9 items-center gap-1.5 rounded-xl px-3 py-2 text-[13px] font-medium transition-all focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--focus-ring)] sm:text-sm",
                leftOpen && leftTab === "sources"
                  ? "synthesis-card-selected text-content-accent"
                  : "synthesis-input-clean text-content-secondary hover:text-content-primary"
              )}
            >
              <BookOpen className="h-4 w-4" aria-hidden="true" />
              <span className="hidden sm:inline">Sources</span>
              <span className="tabular-nums opacity-85">({hydratedSources.length})</span>
            </button>

            <button
              type="button"
              onClick={() => {
                setLeftTab("concepts");
                setLeftOpen((prev) => (prev && leftTab === "concepts" ? false : true));
              }}
              aria-pressed={leftOpen && leftTab === "concepts"}
              className={cn(
                "hidden sm:inline-flex min-h-9 items-center gap-1.5 rounded-xl px-3 py-2 text-[13px] font-medium transition-all focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--focus-ring)] sm:text-sm",
                leftOpen && leftTab === "concepts"
                  ? "synthesis-card-selected text-content-accent"
                  : "synthesis-input-clean text-content-secondary hover:text-content-primary"
              )}
            >
              <span>Develop</span>
              {visibleConcepts.length > 0 ? (
                <span className="tabular-nums opacity-85">({visibleConcepts.length})</span>
              ) : null}
            </button>

            <button
              type="button"
              onClick={() => {
                setRightTab("ai");
                setRightOpen((prev) => (prev && rightTab === "ai" ? false : true));
              }}
              aria-pressed={rightOpen && rightTab === "ai"}
              className={cn(
                "inline-flex min-h-9 items-center gap-1.5 rounded-xl px-3 py-2 text-[13px] font-medium transition-all focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--focus-ring)] sm:text-sm",
                rightOpen && rightTab === "ai"
                  ? "synthesis-card-selected text-content-accent"
                  : "synthesis-input-clean text-content-secondary hover:text-content-primary"
              )}
            >
              <Sparkles className="h-4 w-4 text-content-accent" aria-hidden="true" />
              <span className="hidden sm:inline">Assistant</span>
              {aiSession.history.length > 0 ? (
                <span className="h-1.5 w-1.5 rounded-full bg-[var(--accent-primary)]" aria-hidden="true" />
              ) : null}
            </button>

            <button
              type="button"
              onClick={() => {
                setRightTab("outline");
                setRightOpen((prev) => (prev && rightTab === "outline" ? false : true));
              }}
              aria-pressed={rightOpen && rightTab === "outline"}
              className={cn(
                "hidden md:inline-flex min-h-9 items-center gap-1.5 rounded-xl px-3 py-2 text-[13px] font-medium transition-all focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--focus-ring)] sm:text-sm",
                rightOpen && rightTab === "outline"
                  ? "synthesis-card-selected text-content-accent"
                  : "synthesis-input-clean text-content-secondary hover:text-content-primary"
              )}
            >
              <ListTree className="h-4 w-4" aria-hidden="true" />
              <span>Outline</span>
            </button>

            {!readOnly ? (
              <Button
                type="button"
                size="sm"
                variant="secondary"
                onClick={openPublishModal}
                className="ml-0.5 min-h-9 gap-1.5 rounded-xl px-3.5 py-2 text-[13px] font-medium sm:text-sm"
              >
                <Globe className="h-4 w-4" aria-hidden="true" />
                {draft.status === "published" ? "Update Public" : "Publish"}
              </Button>
            ) : null}

            <Button
              ref={actionsTriggerRef}
              type="button"
              size="sm"
              variant="ghost"
              onClick={() => setActionsMenuOpen((prev) => !prev)}
              aria-expanded={actionsMenuOpen}
              aria-haspopup="menu"
              aria-label="Workspace actions"
              className="h-9 w-9 rounded-xl p-0"
            >
              <MoreHorizontal className="h-[18px] w-[18px]" aria-hidden="true" />
            </Button>

            <FloatingDropdown
              isOpen={actionsMenuOpen}
              onClose={() => setActionsMenuOpen(false)}
              triggerRef={actionsTriggerRef}
              align="right"
              minWidth="min-w-[12.5rem]"
            >
              <div className="p-1 text-xs">
                {!readOnly ? (
                  <>
                    <button
                      type="button"
                      onClick={() => {
                        setActionsMenuOpen(false);
                        openAddSourcesModal();
                      }}
                      className="flex w-full items-center gap-2 rounded-lg px-2.5 py-2 text-left text-content-primary hover:bg-surface-hover"
                    >
                      <Plus className="h-3.5 w-3.5" aria-hidden="true" />
                      Add or manage sources
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setActionsMenuOpen(false);
                        openGenerateModal();
                      }}
                      className="flex w-full items-center gap-2 rounded-lg px-2.5 py-2 text-left text-content-primary hover:bg-surface-hover"
                    >
                      <Sparkles className="h-3.5 w-3.5 text-content-accent" aria-hidden="true" />
                      Generate AI draft
                    </button>
                  </>
                ) : null}
                {draft.status === "published" ? (
                  <Link
                    to={`/synthesis/public/${draft._id}`}
                    onClick={() => setActionsMenuOpen(false)}
                    className="flex w-full items-center gap-2 rounded-lg px-2.5 py-2 text-content-primary hover:bg-surface-hover"
                  >
                    <ExternalLink className="h-3.5 w-3.5" aria-hidden="true" />
                    Open public page
                  </Link>
                ) : null}
                {draft.status !== "archived" ? (
                  <button
                    type="button"
                    onClick={() => {
                      setActionsMenuOpen(false);
                      void archiveSynthesis(draft._id)
                        .unwrap()
                        .then(() =>
                          dispatch(pushToast({ title: "Synthesis archived", tone: "info" }))
                        )
                        .catch((err) =>
                          dispatch(
                            pushToast({
                              title: getErrorMessage(err, "Could not archive."),
                              tone: "error"
                            })
                          )
                        );
                    }}
                    className="flex w-full items-center gap-2 rounded-lg px-2.5 py-2 text-left text-content-secondary hover:bg-surface-hover"
                  >
                    <Archive className="h-3.5 w-3.5" aria-hidden="true" />
                    Archive Synthesis
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={() => {
                      setActionsMenuOpen(false);
                      void restoreSynthesis(draft._id)
                        .unwrap()
                        .then(() =>
                          dispatch(pushToast({ title: "Restored to drafts", tone: "success" }))
                        )
                        .catch((err) =>
                          dispatch(
                            pushToast({
                              title: getErrorMessage(err, "Could not restore."),
                              tone: "error"
                            })
                          )
                        );
                    }}
                    className="flex w-full items-center gap-2 rounded-lg px-2.5 py-2 text-left text-content-accent hover:bg-surface-hover"
                  >
                    <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
                    Restore to drafts
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => {
                    setActionsMenuOpen(false);
                    openDeleteModal();
                  }}
                  className="flex w-full items-center gap-2 rounded-lg px-2.5 py-2 text-left text-red-400 hover:bg-red-500/10"
                >
                  <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                  Delete Synthesis
                </button>
              </div>
            </FloatingDropdown>
          </div>
        </div>
      </div>

      {/* Recovery / Conflict / Archived Banners */}
      <div className="mx-auto mb-6 max-w-[46rem] space-y-3">
        {readOnly ? (
          <div className="synthesis-card flex flex-wrap items-center justify-between gap-3 rounded-2xl px-4 py-3 text-xs">
            <p className="text-content-secondary">
              This Synthesis is archived and read-only. Restore it to drafts to resume editing.
            </p>
            <Button
              size="sm"
              variant="secondary"
              onClick={() => void restoreSynthesis(draft._id)}
              className="gap-1.5 rounded-full"
            >
              <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
              Restore to Drafts
            </Button>
          </div>
        ) : null}

        {autosave.status === "conflict" ? (
          <div
            role="alert"
            className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-amber-500/50 bg-amber-500/10 px-4 py-3 text-xs"
          >
            <div className="flex items-start gap-2 text-amber-200">
              <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
              <div>
                <p className="font-semibold">
                  Newer changes exist on the server
                  {autosave.conflictInfo?.currentRevision
                    ? ` (rev ${autosave.conflictInfo.currentRevision})`
                    : ""}
                </p>
                <p className="text-[11px] text-amber-200/85">
                  Your local edits are safely backed up in this browser. Reloading discards local edits; overwriting replaces the newer server version.
                </p>
              </div>
            </div>
            <div className="flex items-center gap-2">
              <Button
                size="sm"
                variant="secondary"
                onClick={() => void autosave.reloadFromServer()}
              >
                Reload from server
              </Button>
              <Button size="sm" onClick={() => void autosave.forceOverwriteSave()}>
                Overwrite server version
              </Button>
            </div>
          </div>
        ) : null}

        {autosave.pendingBackup ? (
          <div className="synthesis-ai-callout flex flex-wrap items-center justify-between gap-3 rounded-2xl px-4 py-3 text-xs">
            <div>
              <p className="font-semibold text-content-primary">Unsaved local draft backup found</p>
              <p className="text-[11px] text-content-muted">
                Saved locally {formatRelativeSavedTime(autosave.pendingBackup.savedAt)}. Restore edits?
              </p>
            </div>
            <div className="flex items-center gap-2">
              <Button size="sm" variant="ghost" onClick={autosave.dismissLocalBackup}>
                Discard
              </Button>
              <Button size="sm" onClick={autosave.restoreLocalBackup}>
                Restore Backup
              </Button>
            </div>
          </div>
        ) : null}
      </div>

      {/* Responsive Workspace Grid: Docked multi-column on >=1440px, sleek edge drawers on 768px-1439px */}
      <div
        className={cn(
          "mx-auto grid gap-8",
          isUltrawide && leftOpen && rightOpen
            ? "grid-cols-[18.5rem_minmax(0,1fr)_20.5rem]"
            : isUltrawide && leftOpen
              ? "grid-cols-[18.5rem_minmax(0,1fr)]"
              : isUltrawide && rightOpen
                ? "grid-cols-[minmax(0,1fr)_20.5rem]"
                : "grid-cols-1"
        )}
      >
        {isUltrawide && leftOpen ? (
          <aside className="min-w-0">
            <div className="synthesis-rail-shell sidebar-scroll sticky top-[8.25rem] max-h-[calc(100vh-9.5rem)] overflow-y-auto rounded-2xl p-4">
              {leftRailContent}
            </div>
          </aside>
        ) : null}

        <main className="min-w-0">
          <SynthesisEditor
            draft={draft}
            hydratedSources={hydratedSources}
            activeSectionId={activeSection?.id ?? null}
            activeSelection={activeSelection}
            readOnly={readOnly}
            onSelectActiveSection={setActiveSectionId}
            onSelectionChange={setActiveSelection}
            onAskAiAboutSelection={(selection) => {
              setActiveSelection(selection);
              setActiveSectionId(selection.sectionId);
              aiSession.setSelectedAction("improve-clarity");
              setRightTab("ai");
              setRightOpen(true);
            }}
            onChangeDraft={autosave.updateDraft}
          />
        </main>

        {isUltrawide && rightOpen ? (
          <aside className="min-w-0">
            <div className="synthesis-rail-shell sidebar-scroll sticky top-[8.25rem] max-h-[calc(100vh-9.5rem)] overflow-y-auto rounded-2xl p-4">
              {rightRailContent}
            </div>
          </aside>
        ) : null}
      </div>

      {/* Compact Slide-Over Side Drawers on <=1439px desktop/tablet, Bottom Sheet only on phones (<768px) */}
      {!isUltrawide ? (
        <>
          <SynthesisSideDrawer
            isOpen={leftOpen}
            onClose={() => setLeftOpen(false)}
            side="left"
            title="Sources & Concepts"
            subtitle={`${hydratedSources.length} attached · ${visibleConcepts.length} concepts`}
          >
            {leftRailContent}
          </SynthesisSideDrawer>

          <SynthesisSideDrawer
            isOpen={rightOpen}
            onClose={() => setRightOpen(false)}
            side="right"
            title="AI Assistant & Outline"
            subtitle="Grounded exclusively in attached material"
          >
            {rightRailContent}
          </SynthesisSideDrawer>
        </>
      ) : null}

      {/* Attach Additional Sources Modal */}
      <ModalDialog
        open={addSourcesOpen}
        onClose={() => setAddSourcesOpen(false)}
        eyebrow="Expand Synthesis Material"
        title="Add highlights or notes"
        description="Select additional material to bring into this Synthesis."
        maxWidthClassName="max-w-3xl"
      >
        <SourceSelectionWorkspace
          mode="attach"
          alreadyAttachedKeys={alreadyAttachedKeys}
          onCancel={() => setAddSourcesOpen(false)}
          onAttachItems={handleAttachSources}
          isAttaching={updateSourcesState.isLoading}
        />
      </ModalDialog>

      {/* AI Draft Builder Modal */}
      <SynthesisGenerationPanel
        open={generateOpen}
        onClose={() => setGenerateOpen(false)}
        hasExistingSections={draft.sections.length > 0}
        sourcesCount={hydratedSources.length}
        suggestedOutline={suggestedOutline}
        isGenerating={generateState.isLoading}
        errorMessage={generateError}
        onGenerate={handleGenerate}
      />

      {/* Preview & Publish Modal */}
      <PublishSynthesisDialog
        open={publishOpen}
        onClose={() => setPublishOpen(false)}
        synthesis={draft}
        onFlushBeforePreview={autosave.flushSave}
        onPublished={() => navigate("/synthesis")}
      />

      {/* Delete Confirmation Modal */}
      <ModalDialog
        open={deleteOpen}
        onClose={() => setDeleteOpen(false)}
        eyebrow="Confirm Deletion"
        title="Delete this Synthesis?"
        description="This deletes your Synthesis document. Your highlights, notes, and source articles stay intact."
        maxWidthClassName="max-w-sm"
      >
        <div className="flex justify-end gap-2 pt-2">
          <Button variant="ghost" onClick={() => setDeleteOpen(false)}>
            Cancel
          </Button>
          <Button
            variant="danger"
            loading={deleteState.isLoading}
            onClick={() => {
              void deleteSynthesis(draft._id)
                .unwrap()
                .then(() => {
                  dispatch(pushToast({ title: "Synthesis deleted", tone: "info" }));
                  navigate("/synthesis", { replace: true });
                })
                .catch((err) =>
                  dispatch(
                    pushToast({
                      title: getErrorMessage(err, "Could not delete Synthesis."),
                      tone: "error"
                    })
                  )
                );
            }}
          >
            Delete
          </Button>
        </div>
      </ModalDialog>
    </motion.div>
    </SynthesisErrorBoundary>
  );
}

export default SynthesisWorkspacePage;
