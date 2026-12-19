import { FileText, PenLine } from "lucide-react";
import { cn } from "../../../utils/cn";
import type { SynthesisConcept, SynthesisSection } from "../synthesis.types";
import { getConceptStats } from "../utils/synthesis.utils";

interface SynthesisOutlineProps {
  sections: SynthesisSection[];
  concepts: SynthesisConcept[];
  activeSectionId?: string | null;
  hasReflection: boolean;
  onJumpToSection: (sectionId: string) => void;
  onJumpToReflection: () => void;
}

export function SynthesisOutline({
  sections,
  concepts,
  activeSectionId,
  hasReflection,
  onJumpToSection,
  onJumpToReflection
}: SynthesisOutlineProps) {
  const { visible: visibleConcepts } = getConceptStats(concepts);

  return (
    <div className="space-y-5 text-xs">
      <div className="space-y-2.5">
        <p className="text-[11px] font-semibold uppercase tracking-[0.14em] text-content-muted">
          Document Structure
        </p>

        {sections.length === 0 ? (
          <p className="synthesis-card rounded-xl p-3.5 text-content-muted">
            Add sections or generate a draft to build your interactive outline.
          </p>
        ) : (
          <nav aria-label="Document sections" className="relative space-y-1 pl-2">
            <div
              aria-hidden="true"
              className="absolute left-[13px] top-3 bottom-3 w-px bg-[var(--border-subtle)]"
            />
            {sections.map((section, idx) => {
              const isActive = activeSectionId === section.id;
              return (
                <button
                  key={section.id}
                  type="button"
                  onClick={() => onJumpToSection(section.id)}
                  className={cn(
                    "relative flex w-full items-center justify-between gap-2 rounded-xl px-2.5 py-2 text-left transition-all focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--focus-ring)]",
                    isActive
                      ? "synthesis-card-selected font-medium text-content-accent"
                      : "text-content-secondary hover:bg-surface-hover hover:text-content-primary"
                  )}
                >
                  <span className="flex min-w-0 items-center gap-2.5">
                    <span
                      className={cn(
                        "relative z-10 h-2 w-2 shrink-0 rounded-full border transition-colors",
                        isActive
                          ? "border-accent bg-[var(--accent-primary)]"
                          : "border-strong bg-surface"
                      )}
                    />
                    <span className="font-mono text-[10px] text-content-muted">
                      {String(idx + 1).padStart(2, "0")}
                    </span>
                    <span className="truncate">{section.heading || "Untitled section"}</span>
                  </span>
                  {section.citationIds.length > 0 ? (
                    <span className="shrink-0 rounded-full bg-accent-subtle px-1.5 py-0.5 text-[10px] text-content-accent tabular-nums">
                      {section.citationIds.length}
                    </span>
                  ) : null}
                </button>
              );
            })}

            <button
              type="button"
              onClick={onJumpToReflection}
              className="relative flex w-full items-center justify-between gap-2 rounded-xl px-2.5 py-2 text-left text-content-secondary transition-colors hover:bg-surface-hover hover:text-content-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--focus-ring)]"
            >
              <span className="flex items-center gap-2.5">
                <PenLine className="relative z-10 h-3 w-3 text-content-accent" aria-hidden="true" />
                <span>Personal Reflection</span>
              </span>
              {hasReflection ? (
                <span className="h-1.5 w-1.5 rounded-full bg-[var(--accent-primary)]" />
              ) : null}
            </button>
          </nav>
        )}
      </div>

      {visibleConcepts.length > 0 ? (
        <div className="space-y-2 border-t border-subtle pt-4">
          <p className="flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-[0.14em] text-content-muted">
            <FileText className="h-3.5 w-3.5 text-content-accent" aria-hidden="true" />
            Active Concepts ({visibleConcepts.length})
          </p>
          <div className="flex flex-wrap gap-1.5">
            {visibleConcepts.map((concept) => (
              <span
                key={concept.id}
                className="synthesis-card rounded-full px-2.5 py-0.5 text-[11px] text-content-secondary"
              >
                {concept.name}
              </span>
            ))}
          </div>
        </div>
      ) : null}
    </div>
  );
}
