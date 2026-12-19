import { useMemo } from "react";
import { useSearchParams } from "react-router-dom";
import { SourceSelectionWorkspace } from "../../features/synthesis/components/SourceSelectionWorkspace";
import { SynthesisDashboard } from "../../features/synthesis/components/SynthesisDashboard";
import { SynthesisErrorBoundary } from "../../features/synthesis/components/SynthesisErrorBoundary";
import type { SynthesisSourceItemType } from "../../features/synthesis/synthesis.types";

interface SynthesisPageProps {
  mode?: "dashboard" | "new";
}

export function SynthesisPage({ mode = "dashboard" }: SynthesisPageProps) {
  const [searchParams] = useSearchParams();

  const initialSelection = useMemo(() => {
    const methodParam = searchParams.get("method");
    const typeParam = searchParams.get("type");
    const highlightsRaw = searchParams.get("highlights") ?? "";
    const notesRaw = searchParams.get("notes") ?? "";

    return {
      initialMethod:
        methodParam === "highlights" ? ("highlights" as const) : ("sources" as const),
      initialTopic: searchParams.get("topic") ?? "",
      initialSourceId: searchParams.get("source") ?? "",
      initialItemType:
        typeParam === "highlight" || typeParam === "note"
          ? (typeParam as SynthesisSourceItemType)
          : undefined,
      initialHighlightIds: highlightsRaw
        .split(",")
        .map((id) => id.trim())
        .filter(Boolean),
      initialNoteIds: notesRaw
        .split(",")
        .map((id) => id.trim())
        .filter(Boolean),
      initialCollectionId: searchParams.get("collection") ?? ""
    };
  }, [searchParams]);

  return (
    <SynthesisErrorBoundary>
      <div className="synthesis-workspace app-fluid-page mx-auto w-full px-1 sm:px-2">
        {mode === "new" ? (
          <SourceSelectionWorkspace
            mode="create"
            initialMethod={initialSelection.initialMethod}
            initialTopic={initialSelection.initialTopic}
            initialSourceId={initialSelection.initialSourceId}
            initialItemType={initialSelection.initialItemType}
            initialHighlightIds={initialSelection.initialHighlightIds}
            initialNoteIds={initialSelection.initialNoteIds}
            initialCollectionId={initialSelection.initialCollectionId}
          />
        ) : (
          <SynthesisDashboard />
        )}
      </div>
    </SynthesisErrorBoundary>
  );
}

export default SynthesisPage;
