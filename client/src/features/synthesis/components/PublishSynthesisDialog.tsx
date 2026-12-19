import { useEffect, useState } from "react";
import {
  AlertTriangle,
  CheckCircle2,
  ExternalLink,
  Eye,
  Globe,
  Lock,
  Plus,
  ShieldCheck,
  X
} from "lucide-react";
import { Link } from "react-router-dom";
import { useAppDispatch } from "../../../app/hooks";
import { Button } from "../../../components/ui/Button";
import { pushToast } from "../../../features/ui/uiSlice";
import { ModalDialog } from "../../../motion/overlays";
import { getErrorMessage } from "../../../utils/errors";
import {
  usePublishSynthesisMutation,
  useSynthesisPreviewQuery,
  useUnpublishSynthesisMutation
} from "../synthesisApi";
import type { SynthesisDocument } from "../synthesis.types";
import { SynthesisPreview } from "./SynthesisPreview";
import { SynthesisSpringTabs } from "./SynthesisSpringTabs";

interface PublishSynthesisDialogProps {
  open: boolean;
  onClose: () => void;
  synthesis: SynthesisDocument;
  onFlushBeforePreview: () => Promise<boolean>;
  onPublished?: () => void;
}

export function PublishSynthesisDialog({
  open,
  onClose,
  synthesis,
  onFlushBeforePreview,
  onPublished
}: PublishSynthesisDialogProps) {
  const dispatch = useAppDispatch();
  const [viewTab, setViewTab] = useState<"checklist" | "preview">("checklist");
  const [tags, setTags] = useState<string[]>(synthesis.tags ?? []);
  const [tagInput, setTagInput] = useState("");
  const [includeReflection, setIncludeReflection] = useState(Boolean(synthesis.reflectionPublic));
  const [flushed, setFlushed] = useState(false);
  const [actionError, setActionError] = useState<string | null>(null);

  useEffect(() => {
    if (!open) {
      setFlushed(false);
      setActionError(null);
      return;
    }
    setActionError(null);
    setTags(synthesis.tags ?? []);
    setIncludeReflection(Boolean(synthesis.reflectionPublic));
    void onFlushBeforePreview().finally(() => {
      setFlushed(true);
    });
  }, [open, onFlushBeforePreview, synthesis.reflectionPublic, synthesis.tags]);

  const {
    data: previewData,
    isLoading: previewLoading,
    isError: previewError,
    refetch: refetchPreview
  } = useSynthesisPreviewQuery(synthesis._id, {
    skip: !open || !flushed
  });

  const [publishSynthesis, publishState] = usePublishSynthesisMutation();
  const [unpublishSynthesis, unpublishState] = useUnpublishSynthesisMutation();

  const readiness = previewData?.readiness;
  const previewDocument = previewData?.previewDocument;

  const handleAddTag = () => {
    const cleaned = tagInput.trim().toLowerCase().replace(/^#/, "");
    if (!cleaned || tags.includes(cleaned) || tags.length >= 10) {
      setTagInput("");
      return;
    }
    setTags((prev) => [...prev, cleaned]);
    setTagInput("");
  };

  const handlePublish = async () => {
    setActionError(null);
    try {
      await publishSynthesis({
        id: synthesis._id,
        tags,
        includeReflection
      }).unwrap();
      dispatch(
        pushToast({
          title: "Synthesis published! Now visible in Synthesis, Today, and Read.",
          tone: "success"
        })
      );
      onClose();
      onPublished?.();
    } catch (err) {
      const msg = getErrorMessage(err, "Could not publish Synthesis.");
      setActionError(msg);
      dispatch(
        pushToast({
          title: msg,
          tone: "error"
        })
      );
    }
  };

  const handleUnpublish = async () => {
    setActionError(null);
    try {
      await unpublishSynthesis(synthesis._id).unwrap();
      dispatch(pushToast({ title: "Synthesis returned to private drafts", tone: "info" }));
      onClose();
    } catch (err) {
      const msg = getErrorMessage(err, "Could not unpublish Synthesis.");
      setActionError(msg);
      dispatch(
        pushToast({
          title: msg,
          tone: "error"
        })
      );
    }
  };

  return (
    <ModalDialog
      open={open}
      onClose={onClose}
      eyebrow="Publication Review"
      title={synthesis.status === "published" ? "Update public Synthesis" : "Review & Publish"}
      description="Private study notes are stripped automatically unless you explicitly choose to share your reflection."
      maxWidthClassName="max-w-3xl"
    >
      <div className="space-y-5 text-xs">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-subtle pb-3">
          <SynthesisSpringTabs<"checklist" | "preview">
            layoutId="publish-review-tabs"
            value={viewTab}
            onChange={setViewTab}
            items={[
              {
                value: "checklist",
                label: (
                  <span className="inline-flex items-center gap-1.5">
                    <ShieldCheck className="h-3.5 w-3.5" aria-hidden="true" />
                    Readiness & Settings
                  </span>
                )
              },
              {
                value: "preview",
                label: (
                  <span className="inline-flex items-center gap-1.5">
                    <Eye className="h-3.5 w-3.5" aria-hidden="true" />
                    Public Preview
                  </span>
                )
              }
            ]}
          />

          {synthesis.status === "published" ? (
            <Link
              to={`/synthesis/public/${synthesis._id}`}
              className="inline-flex items-center gap-1 font-medium text-content-accent hover:underline"
            >
              Open live page
              <ExternalLink className="h-3.5 w-3.5" aria-hidden="true" />
            </Link>
          ) : null}
        </div>

        {!flushed || previewLoading ? (
          <div className="h-48 animate-pulse rounded-2xl bg-surface-subtle" />
        ) : previewError ? (
          <div className="rounded-2xl border border-red-500/40 bg-red-500/10 p-5 text-center space-y-2.5">
            <p className="font-medium text-red-200">Unable to verify preview checks right now.</p>
            <Button
              size="sm"
              variant="secondary"
              onClick={() => void refetchPreview()}
              className="rounded-full"
            >
              Retry check
            </Button>
          </div>
        ) : viewTab === "preview" && previewDocument ? (
          <div className="synthesis-card sidebar-scroll max-h-[58vh] overflow-y-auto rounded-2xl p-6">
            <SynthesisPreview document={previewDocument} compactHeader />
          </div>
        ) : (
          <div className="space-y-4">
            {readiness ? (
              <div className="synthesis-card rounded-2xl p-4 space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="inline-flex items-center gap-1.5 font-semibold text-content-primary">
                    {readiness.readyToPublish ? (
                      <>
                        <CheckCircle2 className="h-4 w-4 text-emerald-400" aria-hidden="true" />
                        Ready for publication
                      </>
                    ) : (
                      <>
                        <AlertTriangle className="h-4 w-4 text-amber-400" aria-hidden="true" />
                        Action needed before publishing
                      </>
                    )}
                  </span>
                  <span className="text-[11px] text-content-muted tabular-nums">
                    {readiness.sectionCount} sections · {readiness.verifiedCitationCount}/
                    {readiness.citationCount} citations verified
                  </span>
                </div>

                {readiness.blockers.length > 0 ? (
                  <ul className="space-y-1 text-red-300">
                    {readiness.blockers.map((msg, idx) => (
                      <li key={idx} className="flex items-start gap-1.5">
                        <span aria-hidden="true">•</span>
                        <span>{msg}</span>
                      </li>
                    ))}
                  </ul>
                ) : null}

                {readiness.warnings.length > 0 ? (
                  <ul className="space-y-1 text-amber-200/90">
                    {readiness.warnings.map((msg, idx) => (
                      <li key={idx} className="flex items-start gap-1.5">
                        <span aria-hidden="true">!</span>
                        <span>{msg}</span>
                      </li>
                    ))}
                  </ul>
                ) : null}
              </div>
            ) : null}

            <label className="synthesis-card flex cursor-pointer items-start gap-3 rounded-2xl p-4">
              <input
                type="checkbox"
                checked={includeReflection}
                onChange={(event) => setIncludeReflection(event.target.checked)}
                className="mt-0.5 rounded border-strong accent-[var(--accent-primary)]"
              />
              <div className="space-y-0.5">
                <p className="flex items-center gap-1.5 font-medium text-content-primary">
                  {includeReflection ? (
                    <Globe className="h-3.5 w-3.5 text-content-accent" aria-hidden="true" />
                  ) : (
                    <Lock className="h-3.5 w-3.5 text-content-muted" aria-hidden="true" />
                  )}
                  Include Personal Reflection publicly
                </p>
                <p className="text-[11px] text-content-muted">
                  Individual private notes and unapproved prompts remain strictly private regardless of this setting.
                </p>
              </div>
            </label>

            <div className="space-y-2">
              <label htmlFor="publish-tags-input" className="block font-medium text-content-primary">
                Topic tags ({tags.length}/10)
              </label>
              <div className="flex flex-wrap gap-1.5">
                {tags.map((tag) => (
                  <span
                    key={tag}
                    className="synthesis-card inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-content-secondary"
                  >
                    #{tag}
                    <button
                      type="button"
                      onClick={() => setTags((prev) => prev.filter((item) => item !== tag))}
                      aria-label={`Remove tag ${tag}`}
                      className="text-content-muted hover:text-content-primary"
                    >
                      <X className="h-3 w-3" aria-hidden="true" />
                    </button>
                  </span>
                ))}
              </div>
              {tags.length < 10 ? (
                <div className="flex gap-2">
                  <input
                    id="publish-tags-input"
                    type="text"
                    value={tagInput}
                    onChange={(event) => setTagInput(event.target.value)}
                    onKeyDown={(event) => {
                      if (event.key === "Enter" || event.key === ",") {
                        event.preventDefault();
                        handleAddTag();
                      }
                    }}
                    placeholder="Add tag…"
                    className="synthesis-input-clean h-9 flex-1 rounded-xl px-3 text-xs"
                  />
                  <Button
                    type="button"
                    size="sm"
                    variant="secondary"
                    disabled={!tagInput.trim()}
                    onClick={handleAddTag}
                    className="gap-1 rounded-xl"
                  >
                    <Plus className="h-3.5 w-3.5" aria-hidden="true" />
                    Add
                  </Button>
                </div>
              ) : null}
            </div>
          </div>
        )}

        {actionError ? (
          <div
            role="alert"
            className="flex items-start gap-2 rounded-2xl border border-red-500/40 bg-red-500/10 p-3 text-xs text-red-200"
          >
            <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
            <p>{actionError}</p>
          </div>
        ) : null}

        <div className="flex flex-wrap items-center justify-between gap-3 border-t border-subtle pt-4">
          <div>
            {synthesis.status === "published" ? (
              <Button
                type="button"
                variant="ghost"
                size="sm"
                loading={unpublishState.isLoading}
                onClick={() => void handleUnpublish()}
              >
                Move back to Private Drafts
              </Button>
            ) : null}
          </div>

          <div className="flex items-center gap-2">
            <Button type="button" variant="ghost" onClick={onClose}>
              Close
            </Button>
            <Button
              type="button"
              loading={publishState.isLoading}
              disabled={!readiness?.readyToPublish || !flushed}
              onClick={() => void handlePublish()}
              className="gap-1.5 rounded-full"
            >
              <Globe className="h-3.5 w-3.5" aria-hidden="true" />
              {synthesis.status === "published" ? "Update Publication" : "Publish Synthesis"}
            </Button>
          </div>
        </div>
      </div>
    </ModalDialog>
  );
}
