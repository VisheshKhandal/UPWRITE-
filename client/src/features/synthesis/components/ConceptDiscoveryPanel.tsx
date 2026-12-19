import { useEffect, useState } from "react";
import { AlertCircle, Check, GitBranch, Lightbulb, Plus, RefreshCw, Sparkles, X } from "lucide-react";
import { Button } from "../../../components/ui/Button";
import type {
  HydratedSourceItem,
  SynthesisConcept,
  SynthesisConnection,
  SynthesisSuggestedOutlineItem
} from "../synthesis.types";
import {
  CONNECTION_RELATIONSHIP_LABELS,
  createLocalId,
  getConceptStats
} from "../utils/synthesis.utils";
import { ConceptGroup } from "./ConceptGroup";

interface ConceptDiscoveryPanelProps {
  concepts: SynthesisConcept[];
  connections: SynthesisConnection[];
  contradictions: string[];
  missingContext: string[];
  suggestedOutline?: SynthesisSuggestedOutlineItem[];
  hydratedSources: HydratedSourceItem[];
  isAnalyzing: boolean;
  analyzeError?: string | null;
  onDismissAnalyzeError?: () => void;
  readOnly?: boolean;
  onAnalyze: (input: { focusTopic?: string; preserveAccepted: boolean }) => Promise<void>;
  onChangeConcepts: (concepts: SynthesisConcept[]) => void;
  onChangeConnections: (connections: SynthesisConnection[]) => void;
  onAddSectionFromOutline?: (item: SynthesisSuggestedOutlineItem) => void;
  onOpenGenerate?: () => void;
}

export function ConceptDiscoveryPanel({
  concepts,
  connections,
  contradictions,
  missingContext,
  suggestedOutline = [],
  hydratedSources,
  isAnalyzing,
  analyzeError,
  onDismissAnalyzeError,
  readOnly = false,
  onAnalyze,
  onChangeConcepts,
  onChangeConnections,
  onAddSectionFromOutline,
  onOpenGenerate
}: ConceptDiscoveryPanelProps) {
  const [focusTopic, setFocusTopic] = useState("");
  const [newConceptName, setNewConceptName] = useState("");
  const [addingConcept, setAddingConcept] = useState(false);
  const [analyzeStage, setAnalyzeStage] = useState(0);

  useEffect(() => {
    if (!isAnalyzing) {
      setAnalyzeStage(0);
      return;
    }
    const timers = [
      window.setTimeout(() => setAnalyzeStage(1), 1600),
      window.setTimeout(() => setAnalyzeStage(2), 9000)
    ];
    return () => timers.forEach((id) => window.clearTimeout(id));
  }, [isAnalyzing]);

  const ANALYZE_STAGES = [
    "Preparing attached sources…",
    "Working with your sources to map concepts and tensions…",
    "Still waiting for the AI response…"
  ];

  const { visible: visibleConcepts, suggested: suggestedCount } = getConceptStats(concepts);
  const hasSources = hydratedSources.length > 0;

  const updateConcept = (id: string, fn: (c: SynthesisConcept) => SynthesisConcept) => {
    onChangeConcepts(concepts.map((c) => (c.id === id ? fn(c) : c)));
  };

  const handleAcceptAllSuggested = () => {
    onChangeConcepts(
      concepts.map((c) => (c.status === "suggested" ? { ...c, status: "accepted" } : c))
    );
  };

  const handleCreateConcept = (event: React.FormEvent) => {
    event.preventDefault();
    if (!newConceptName.trim()) return;
    const created: SynthesisConcept = {
      id: createLocalId("concept"),
      name: newConceptName.trim(),
      sourceItemIds: [],
      status: "accepted",
      origin: "user",
      position: concepts.length
    };
    onChangeConcepts([...concepts, created]);
    setNewConceptName("");
    setAddingConcept(false);
  };

  const handleMoveItem = (fromConceptId: string, toConceptId: string, itemId: string) => {
    onChangeConcepts(
      concepts.map((c) => {
        if (c.id === fromConceptId) {
          return { ...c, sourceItemIds: c.sourceItemIds.filter((id) => id !== itemId) };
        }
        if (c.id === toConceptId && !c.sourceItemIds.includes(itemId)) {
          return { ...c, sourceItemIds: [...c.sourceItemIds, itemId] };
        }
        return c;
      })
    );
  };

  const handleMerge = (sourceConceptId: string, targetConceptId: string) => {
    const source = concepts.find((c) => c.id === sourceConceptId);
    if (!source) return;
    onChangeConcepts(
      concepts
        .filter((c) => c.id !== sourceConceptId)
        .map((c) => {
          if (c.id !== targetConceptId) return c;
          const mergedIds = Array.from(new Set([...c.sourceItemIds, ...source.sourceItemIds]));
          return { ...c, sourceItemIds: mergedIds };
        })
    );
    onChangeConnections(
      connections.filter(
        (conn) =>
          conn.fromConceptId !== sourceConceptId && conn.toConceptId !== sourceConceptId
      )
    );
  };

  const handleSplit = (conceptId: string) => {
    const source = concepts.find((c) => c.id === conceptId);
    if (!source || source.sourceItemIds.length < 2) return;
    const mid = Math.ceil(source.sourceItemIds.length / 2);
    const firstHalf = source.sourceItemIds.slice(0, mid);
    const secondHalf = source.sourceItemIds.slice(mid);

    const secondConcept: SynthesisConcept = {
      id: createLocalId("concept"),
      name: `${source.name} (Part 2)`,
      sourceItemIds: secondHalf,
      status: "accepted",
      origin: "user",
      position: concepts.length
    };

    const next: SynthesisConcept[] = [];
    for (const item of concepts) {
      if (item.id === conceptId) {
        next.push({ ...item, sourceItemIds: firstHalf });
        next.push(secondConcept);
      } else {
        next.push(item);
      }
    }
    onChangeConcepts(next);
  };

  const getConceptName = (id: string) =>
    concepts.find((c) => c.id === id)?.name ?? "Concept";

  const visibleConnections = connections.filter(
    (conn) =>
      conn.status !== "rejected" &&
      visibleConcepts.some((c) => c.id === conn.fromConceptId) &&
      visibleConcepts.some((c) => c.id === conn.toConceptId)
  );

  return (
    <div className="space-y-4 text-xs">
      {/* AI Discovery Control */}
      <div className="synthesis-ai-callout rounded-2xl p-3.5 space-y-2.5">
        <div className="flex items-center justify-between gap-2">
          <span className="inline-flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-[0.12em] text-content-accent">
            <Sparkles className="h-3.5 w-3.5" aria-hidden="true" />
            Discover Concepts
          </span>
          {suggestedCount > 0 && !readOnly ? (
            <button
              type="button"
              onClick={handleAcceptAllSuggested}
              className="text-[11px] font-medium text-content-accent hover:underline"
            >
              Accept all ({suggestedCount})
            </button>
          ) : null}
        </div>

        <input
          type="text"
          value={focusTopic}
          disabled={readOnly || !hasSources}
          onChange={(event) => setFocusTopic(event.target.value)}
          placeholder="Focus lens (optional, e.g. trade-offs)"
          className="synthesis-input-clean h-8 w-full rounded-lg px-2.5 text-xs"
        />

        <div className="flex gap-2">
          <Button
            type="button"
            size="sm"
            loading={isAnalyzing}
            disabled={readOnly || !hasSources}
            onClick={() =>
              void onAnalyze({
                focusTopic: focusTopic.trim() || undefined,
                preserveAccepted: true
              })
            }
            className="flex-1 gap-1.5 rounded-xl text-xs"
          >
            <Sparkles className="h-3.5 w-3.5" aria-hidden="true" />
            {concepts.length > 0 ? "Re-analyze" : "Analyze Sources"}
          </Button>
          {!readOnly ? (
            <Button
              type="button"
              size="sm"
              variant="secondary"
              onClick={() => setAddingConcept((prev) => !prev)}
              className="shrink-0 gap-1 rounded-xl text-xs"
            >
              <Plus className="h-3.5 w-3.5" aria-hidden="true" />
              Group
            </Button>
          ) : null}
        </div>

        {!hasSources ? (
          <p className="text-[11px] text-content-muted">
            Attach highlights or notes first to unlock AI concept grouping.
          </p>
        ) : null}

        {isAnalyzing ? (
          <div
            role="status"
            aria-live="polite"
            className="flex items-center gap-2 rounded-lg bg-surface-subtle/70 px-2.5 py-2 text-[11px] text-content-secondary"
          >
            <span className="relative flex h-2 w-2 shrink-0" aria-hidden="true">
              <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-[var(--accent-primary)] opacity-75" />
              <span className="relative inline-flex h-2 w-2 rounded-full bg-[var(--accent-primary)]" />
            </span>
            <span>{ANALYZE_STAGES[analyzeStage]}</span>
          </div>
        ) : null}

        {analyzeError ? (
          <div
            role="alert"
            className="space-y-2 rounded-xl border border-red-500/40 bg-red-500/10 p-2.5 text-[11px] text-red-100"
          >
            <div className="flex items-start gap-1.5">
              <AlertCircle className="mt-0.5 h-3.5 w-3.5 shrink-0 text-red-300" aria-hidden="true" />
              <p className="min-w-0 flex-1 leading-snug">{analyzeError}</p>
              {onDismissAnalyzeError ? (
                <button
                  type="button"
                  onClick={onDismissAnalyzeError}
                  aria-label="Dismiss analysis error"
                  className="text-red-200 hover:text-white"
                >
                  <X className="h-3.5 w-3.5" aria-hidden="true" />
                </button>
              ) : null}
            </div>
            <div className="pl-5">
              <Button
                type="button"
                size="sm"
                variant="secondary"
                disabled={isAnalyzing || !hasSources}
                onClick={() =>
                  void onAnalyze({
                    focusTopic: focusTopic.trim() || undefined,
                    preserveAccepted: true
                  })
                }
                className="h-6 gap-1 rounded-lg px-2.5 text-[10.5px]"
              >
                <RefreshCw className="h-3 w-3" aria-hidden="true" />
                Try again
              </Button>
            </div>
          </div>
        ) : null}
      </div>

      {addingConcept && !readOnly ? (
        <form
          onSubmit={handleCreateConcept}
          className="synthesis-card flex gap-1.5 rounded-xl p-2"
        >
          <input
            type="text"
            value={newConceptName}
            onChange={(event) => setNewConceptName(event.target.value)}
            placeholder="New concept name…"
            className="synthesis-input-clean h-8 flex-1 rounded-lg px-2.5 text-xs"
            autoFocus
          />
          <Button type="submit" size="sm" disabled={!newConceptName.trim()} className="rounded-lg">
            Add
          </Button>
        </form>
      ) : null}

      {/* Concept Groups */}
      {visibleConcepts.length === 0 ? (
        <p className="synthesis-card rounded-2xl p-4 text-center leading-relaxed text-content-muted">
          No concepts organized yet. Analyze attached sources or add your own groups.
        </p>
      ) : (
        <div className="space-y-2.5">
          {visibleConcepts.map((concept) => (
            <ConceptGroup
              key={concept.id}
              concept={concept}
              otherConcepts={visibleConcepts.filter((c) => c.id !== concept.id)}
              hydratedSources={hydratedSources}
              readOnly={readOnly}
              onAccept={(id) => updateConcept(id, (c) => ({ ...c, status: "accepted" }))}
              onReject={(id) => updateConcept(id, (c) => ({ ...c, status: "rejected" }))}
              onRename={(id, name, description) =>
                updateConcept(id, (c) => ({
                  ...c,
                  name,
                  description,
                  status: c.status === "suggested" ? "accepted" : c.status
                }))
              }
              onToggleSourceItem={(conceptId, itemId) =>
                updateConcept(conceptId, (c) => ({
                  ...c,
                  sourceItemIds: c.sourceItemIds.includes(itemId)
                    ? c.sourceItemIds.filter((id) => id !== itemId)
                    : [...c.sourceItemIds, itemId]
                }))
              }
              onMoveItemToConcept={handleMoveItem}
              onMergeInto={handleMerge}
              onSplit={handleSplit}
              onDelete={(id) => onChangeConcepts(concepts.filter((c) => c.id !== id))}
            />
          ))}
        </div>
      )}

      {/* Concept Connections */}
      {visibleConnections.length > 0 ? (
        <div className="space-y-2 border-t border-subtle pt-3">
          <p className="flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-[0.14em] text-content-muted">
            <GitBranch className="h-3.5 w-3.5 text-content-accent" aria-hidden="true" />
            Connections ({visibleConnections.length})
          </p>
          <div className="space-y-2">
            {visibleConnections.map((conn) => (
              <div
                key={conn.id}
                className="synthesis-card rounded-xl p-2.5 space-y-1"
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="font-medium text-content-primary">
                    {getConceptName(conn.fromConceptId)}{" "}
                    <span className="text-content-accent">
                      · {CONNECTION_RELATIONSHIP_LABELS[conn.relationship]} ·
                    </span>{" "}
                    {getConceptName(conn.toConceptId)}
                  </span>
                  {conn.status === "suggested" && !readOnly ? (
                    <div className="flex items-center gap-1">
                      <button
                        type="button"
                        onClick={() =>
                          onChangeConnections(
                            connections.map((c) =>
                              c.id === conn.id ? { ...c, status: "accepted" } : c
                            )
                          )
                        }
                        aria-label="Accept connection"
                        className="text-content-accent hover:text-content-primary"
                      >
                        <Check className="h-3.5 w-3.5" aria-hidden="true" />
                      </button>
                      <button
                        type="button"
                        onClick={() =>
                          onChangeConnections(
                            connections.map((c) =>
                              c.id === conn.id ? { ...c, status: "rejected" } : c
                            )
                          )
                        }
                        aria-label="Dismiss connection"
                        className="text-content-muted hover:text-red-400"
                      >
                        <X className="h-3.5 w-3.5" aria-hidden="true" />
                      </button>
                    </div>
                  ) : null}
                </div>
                {conn.explanation ? (
                  <p className="text-[11px] leading-snug text-content-secondary">
                    {conn.explanation}
                  </p>
                ) : null}
              </div>
            ))}
          </div>
        </div>
      ) : null}

      {/* Contradictions & Missing Context */}
      {contradictions.length > 0 ? (
        <div className="rounded-xl border border-amber-500/35 bg-amber-500/10 p-3 space-y-1.5">
          <p className="flex items-center gap-1.5 font-semibold text-amber-300">
            <AlertCircle className="h-3.5 w-3.5" aria-hidden="true" />
            Tensions & Contradictions
          </p>
          <ul className="list-disc space-y-1 pl-4 text-[11px] text-content-secondary">
            {contradictions.map((item, idx) => (
              <li key={idx}>{item}</li>
            ))}
          </ul>
        </div>
      ) : null}

      {missingContext.length > 0 ? (
        <div className="synthesis-card rounded-xl p-3 space-y-1.5">
          <p className="flex items-center gap-1.5 font-semibold text-content-primary">
            <Lightbulb className="h-3.5 w-3.5 text-content-accent" aria-hidden="true" />
            Missing Context
          </p>
          <ul className="list-disc space-y-1 pl-4 text-[11px] text-content-secondary">
            {missingContext.map((item, idx) => (
              <li key={idx}>{item}</li>
            ))}
          </ul>
        </div>
      ) : null}

      {/* Suggested Outline from Latest Analysis */}
      {suggestedOutline.length > 0 ? (
        <div className="synthesis-ai-callout rounded-2xl p-3.5 space-y-2.5">
          <div className="flex items-center justify-between gap-2">
            <span className="font-semibold text-content-primary">Suggested Structure</span>
            {onOpenGenerate && !readOnly ? (
              <button
                type="button"
                onClick={onOpenGenerate}
                className="text-[11px] font-medium text-content-accent hover:underline"
              >
                Generate Draft
              </button>
            ) : null}
          </div>
          <div className="space-y-1.5">
            {suggestedOutline.map((item, idx) => (
              <div
                key={`${item.heading}-${idx}`}
                className="synthesis-card flex items-start justify-between gap-2 rounded-xl p-2.5"
              >
                <div className="min-w-0">
                  <p className="font-medium text-content-primary">{item.heading}</p>
                  <p className="text-[11px] text-content-muted">{item.purpose}</p>
                </div>
                {onAddSectionFromOutline && !readOnly ? (
                  <button
                    type="button"
                    onClick={() => onAddSectionFromOutline(item)}
                    className="synthesis-input-clean shrink-0 rounded-full px-2.5 py-0.5 text-[10.5px] font-medium text-content-secondary hover:border-accent hover:text-content-accent"
                  >
                    + Add
                  </button>
                ) : null}
              </div>
            ))}
          </div>
        </div>
      ) : null}
    </div>
  );
}
