import { useEffect, useState } from "react";
import { AlertTriangle, Plus, Sparkles, X } from "lucide-react";
import { Button } from "../../../components/ui/Button";
import { ModalDialog } from "../../../motion/overlays";
import { cn } from "../../../utils/cn";
import type { SynthesisSuggestedOutlineItem, SynthesisTone } from "../synthesis.types";
import { SYNTHESIS_TONE_OPTIONS } from "../utils/synthesis.utils";

const DEFAULT_HEADINGS = [
  "Overview",
  "Core Concepts",
  "How Ideas Connect",
  "Practical Implications",
  "Open Questions"
];

interface SynthesisGenerationPanelProps {
  open: boolean;
  onClose: () => void;
  hasExistingSections: boolean;
  sourcesCount: number;
  suggestedOutline?: SynthesisSuggestedOutlineItem[];
  isGenerating: boolean;
  errorMessage?: string | null;
  onGenerate: (input: {
    tone: SynthesisTone;
    customHeadings: string[];
    includeReflectionPrompts: boolean;
    replaceExistingSections: boolean;
  }) => Promise<void>;
}

export function SynthesisGenerationPanel({
  open,
  onClose,
  hasExistingSections,
  sourcesCount,
  suggestedOutline = [],
  isGenerating,
  errorMessage,
  onGenerate
}: SynthesisGenerationPanelProps) {
  const [tone, setTone] = useState<SynthesisTone>("analytical");
  const [headings, setHeadings] = useState<string[]>(DEFAULT_HEADINGS);
  const [newHeading, setNewHeading] = useState("");
  const [includeReflectionPrompts, setIncludeReflectionPrompts] = useState(true);
  const [replaceExistingSections, setReplaceExistingSections] = useState(false);
  const [progressStage, setProgressStage] = useState(0);

  useEffect(() => {
    if (!isGenerating) {
      setProgressStage(0);
      return;
    }
    const timers = [
      window.setTimeout(() => setProgressStage(1), 1800),
      window.setTimeout(() => setProgressStage(2), 11000)
    ];
    return () => timers.forEach((id) => window.clearTimeout(id));
  }, [isGenerating]);

  const PROGRESS_LABELS = [
    `Preparing ${sourcesCount} attached items…`,
    "Working with your sources to draft structured sections…",
    "Still waiting for the AI response…"
  ];

  useEffect(() => {
    if (!open) return;
    if (suggestedOutline.length > 0) {
      setHeadings(suggestedOutline.map((item) => item.heading));
    } else {
      setHeadings(DEFAULT_HEADINGS);
    }
    setReplaceExistingSections(false);
  }, [open, suggestedOutline]);

  const handleAddHeading = () => {
    const trimmed = newHeading.trim();
    if (!trimmed || headings.length >= 12) return;
    setHeadings((prev) => [...prev, trimmed]);
    setNewHeading("");
  };

  const handleSubmit = async (event: React.FormEvent) => {
    event.preventDefault();
    const cleanHeadings = headings.map((h) => h.trim()).filter(Boolean);
    await onGenerate({
      tone,
      customHeadings: cleanHeadings.length > 0 ? cleanHeadings : DEFAULT_HEADINGS,
      includeReflectionPrompts,
      replaceExistingSections
    });
  };

  return (
    <ModalDialog
      open={open}
      onClose={onClose}
      eyebrow="AI-Assisted Synthesis Draft"
      title="Generate structured draft"
      description="Organize your attached highlights and notes into editable sections with source citations—never overwriting your voice."
      maxWidthClassName="max-w-lg"
    >
      <form onSubmit={(event) => void handleSubmit(event)} className="space-y-5 text-xs">
        <div>
          <p className="mb-2 font-medium text-content-primary">Synthesis style</p>
          <div className="grid gap-2.5 sm:grid-cols-3">
            {SYNTHESIS_TONE_OPTIONS.map((option) => (
              <button
                key={option.value}
                type="button"
                onClick={() => setTone(option.value)}
                aria-pressed={tone === option.value}
                className={cn(
                  "rounded-2xl p-3 text-left transition-all focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--focus-ring)]",
                  tone === option.value
                    ? "synthesis-card-selected text-content-primary"
                    : "synthesis-card synthesis-card-interactive text-content-secondary"
                )}
              >
                <p className="font-semibold text-content-primary">{option.label}</p>
                <p className="mt-1 text-[11px] leading-snug text-content-muted">
                  {option.description}
                </p>
              </button>
            ))}
          </div>
        </div>

        <div className="space-y-2">
          <div className="flex items-center justify-between">
            <label htmlFor="custom-heading-input" className="font-medium text-content-primary">
              Section headings ({headings.length})
            </label>
            {suggestedOutline.length > 0 ? (
              <span className="text-[11px] font-medium text-content-accent">
                Using analyzed outline
              </span>
            ) : null}
          </div>

          <div className="flex flex-wrap gap-1.5">
            {headings.map((heading, idx) => (
              <span
                key={`${heading}-${idx}`}
                className="synthesis-card inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-content-primary"
              >
                <span className="text-content-accent tabular-nums">{idx + 1}.</span>
                <span>{heading}</span>
                {headings.length > 1 ? (
                  <button
                    type="button"
                    aria-label={`Remove ${heading}`}
                    onClick={() => setHeadings((prev) => prev.filter((_, i) => i !== idx))}
                    className="ml-0.5 text-content-muted hover:text-content-primary"
                  >
                    <X className="h-3 w-3" aria-hidden="true" />
                  </button>
                ) : null}
              </span>
            ))}
          </div>

          <div className="flex gap-2 pt-1">
            <input
              id="custom-heading-input"
              type="text"
              value={newHeading}
              onChange={(event) => setNewHeading(event.target.value)}
              onKeyDown={(event) => {
                if (event.key === "Enter") {
                  event.preventDefault();
                  handleAddHeading();
                }
              }}
              placeholder="Add custom section heading…"
              className="synthesis-input-clean h-9 flex-1 rounded-xl px-3 text-xs"
            />
            <Button
              type="button"
              size="sm"
              variant="secondary"
              disabled={!newHeading.trim()}
              onClick={handleAddHeading}
              className="gap-1 rounded-xl"
            >
              <Plus className="h-3.5 w-3.5" aria-hidden="true" />
              Add
            </Button>
          </div>
        </div>

        <label className="synthesis-card flex cursor-pointer items-start gap-3 rounded-2xl p-3.5">
          <input
            type="checkbox"
            checked={includeReflectionPrompts}
            onChange={(event) => setIncludeReflectionPrompts(event.target.checked)}
            className="mt-0.5 rounded border-strong accent-[var(--accent-primary)]"
          />
          <span>
            <span className="block font-medium text-content-primary">
              Suggest personal reflection questions
            </span>
            <span className="mt-0.5 block text-[11px] text-content-muted">
              Adds tailored questions referencing gaps or claims in your selected material.
            </span>
          </span>
        </label>

        {hasExistingSections ? (
          <div className="rounded-2xl border border-amber-500/35 bg-amber-500/10 p-3.5 space-y-2">
            <p className="flex items-center gap-1.5 font-medium text-amber-300">
              <AlertTriangle className="h-3.5 w-3.5" aria-hidden="true" />
              You already have sections in this workspace
            </p>
            <div className="grid gap-1.5 text-[11px]">
              <label className="flex cursor-pointer items-center gap-2 text-content-primary">
                <input
                  type="radio"
                  name="replaceMode"
                  checked={!replaceExistingSections}
                  onChange={() => setReplaceExistingSections(false)}
                />
                Keep existing sections and append generated sections
              </label>
              <label className="flex cursor-pointer items-center gap-2 text-content-secondary">
                <input
                  type="radio"
                  name="replaceMode"
                  checked={replaceExistingSections}
                  onChange={() => setReplaceExistingSections(true)}
                />
                Replace existing draft sections with fresh structure
              </label>
            </div>
          </div>
        ) : null}

        {errorMessage ? (
          <div
            role="alert"
            className="flex items-start gap-2 rounded-2xl border border-red-500/40 bg-red-500/10 p-3.5 text-xs text-red-200"
          >
            <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-red-300" aria-hidden="true" />
            <p className="leading-relaxed">{errorMessage}</p>
          </div>
        ) : null}

        <div className="flex items-center justify-between gap-3 border-t border-subtle pt-4">
          <span className="text-[11px] text-content-muted" role={isGenerating ? "status" : undefined}>
            {isGenerating
              ? PROGRESS_LABELS[progressStage]
              : `Using ${sourcesCount} attached items as context`}
          </span>

          <div className="flex items-center gap-2">
            <Button type="button" variant="ghost" onClick={onClose} disabled={isGenerating}>
              Cancel
            </Button>
            <Button
              type="submit"
              loading={isGenerating}
              disabled={sourcesCount === 0}
              className="gap-1.5 rounded-full"
            >
              <Sparkles className="h-3.5 w-3.5" aria-hidden="true" />
              {isGenerating ? "Generating…" : errorMessage ? "Try again" : "Generate Draft"}
            </Button>
          </div>
        </div>
      </form>
    </ModalDialog>
  );
}
