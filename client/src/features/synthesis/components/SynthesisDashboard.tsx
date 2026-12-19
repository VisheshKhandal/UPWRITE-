import { useState } from "react";
import { motion } from "framer-motion";
import {
  ArrowRight,
  BookMarked,
  FilePlus2,
  FolderOpen,
  Highlighter,
  Layers,
  NotebookPen,
  Pencil,
  Plus,
  Sparkles,
  Trash2
} from "lucide-react";
import { Link, useNavigate } from "react-router-dom";
import { useAppDispatch } from "../../../app/hooks";
import { EmptyState } from "../../../components/common/EmptyState";
import { Button } from "../../../components/ui/Button";
import { ModalDialog } from "../../../motion/overlays";
import { MOTION_EASE, useReducedMotionPreference } from "../../../motion/system";
import { pushToast } from "../../../features/ui/uiSlice";
import { getErrorMessage } from "../../../utils/errors";
import {
  useArchiveSynthesisMutation,
  useCreateSynthesisMutation,
  useDeleteSynthesisCollectionMutation,
  useDeleteSynthesisMutation,
  useRestoreSynthesisMutation,
  useSynthesisDashboardQuery,
  useUpdateSynthesisCollectionMutation
} from "../synthesisApi";
import type {
  SynthesisCollectionSummary,
  SynthesisStatus,
  SynthesisSummaryItem
} from "../synthesis.types";
import { formatRelativeSavedTime } from "../utils/synthesis.utils";
import { SynthesisCard } from "./SynthesisCard";
import { SynthesisSpringTabs } from "./SynthesisSpringTabs";

export function SynthesisDashboard() {
  const navigate = useNavigate();
  const dispatch = useAppDispatch();
  const reducedMotion = useReducedMotionPreference();

  const [statusFilter, setStatusFilter] = useState<"all" | SynthesisStatus>("all");
  const [page, setPage] = useState(1);

  const [renamingCollection, setRenamingCollection] =
    useState<SynthesisCollectionSummary | null>(null);
  const [renameValue, setRenameValue] = useState("");
  const [deletingTarget, setDeletingTarget] = useState<SynthesisSummaryItem | null>(null);

  const {
    data: dashboard,
    isLoading,
    isError,
    error,
    refetch
  } = useSynthesisDashboardQuery({
    status: statusFilter === "all" ? undefined : statusFilter,
    page,
    limit: 12
  });

  const [createSynthesis, createState] = useCreateSynthesisMutation();
  const [archiveSynthesis] = useArchiveSynthesisMutation();
  const [restoreSynthesis] = useRestoreSynthesisMutation();
  const [deleteSynthesis, deleteState] = useDeleteSynthesisMutation();
  const [updateCollection, updateCollectionState] = useUpdateSynthesisCollectionMutation();
  const [deleteCollection] = useDeleteSynthesisCollectionMutation();

  const summary = dashboard?.summary;
  const continueWorking = dashboard?.continueWorking ?? [];
  const items = dashboard?.items ?? [];
  const collections = dashboard?.collections ?? [];
  const recentSources = dashboard?.recentSources ?? [];
  const totalPages =
    typeof dashboard?.meta?.pages === "number" && dashboard.meta.pages > 0
      ? dashboard.meta.pages
      : 1;

  const handleStartFromCollection = async (collection: SynthesisCollectionSummary) => {
    try {
      const result = await createSynthesis({
        title: collection.name,
        description: collection.description,
        collectionId: collection._id
      }).unwrap();
      dispatch(
        pushToast({
          title: `Started Synthesis from “${collection.name}”`,
          tone: "success"
        })
      );
      navigate(`/synthesis/${result.synthesis._id}`);
    } catch (err) {
      dispatch(
        pushToast({
          title: getErrorMessage(err, "Could not start Synthesis from collection."),
          tone: "error"
        })
      );
    }
  };

  const handleArchive = async (id: string) => {
    try {
      await archiveSynthesis(id).unwrap();
      dispatch(pushToast({ title: "Synthesis archived", tone: "info" }));
    } catch (err) {
      dispatch(
        pushToast({ title: getErrorMessage(err, "Could not archive Synthesis."), tone: "error" })
      );
    }
  };

  const handleRestore = async (id: string) => {
    try {
      await restoreSynthesis(id).unwrap();
      dispatch(pushToast({ title: "Synthesis restored to drafts", tone: "success" }));
    } catch (err) {
      dispatch(
        pushToast({ title: getErrorMessage(err, "Could not restore Synthesis."), tone: "error" })
      );
    }
  };

  const confirmDelete = async () => {
    if (!deletingTarget) return;
    try {
      await deleteSynthesis(deletingTarget._id).unwrap();
      dispatch(pushToast({ title: "Synthesis deleted", tone: "info" }));
      setDeletingTarget(null);
    } catch (err) {
      dispatch(
        pushToast({ title: getErrorMessage(err, "Could not delete Synthesis."), tone: "error" })
      );
    }
  };

  const handleRenameSubmit = async (event: React.FormEvent) => {
    event.preventDefault();
    if (!renamingCollection || !renameValue.trim()) return;
    try {
      await updateCollection({
        id: renamingCollection._id,
        name: renameValue.trim()
      }).unwrap();
      dispatch(pushToast({ title: "Collection renamed", tone: "success" }));
      setRenamingCollection(null);
      setRenameValue("");
    } catch (err) {
      dispatch(
        pushToast({ title: getErrorMessage(err, "Could not rename collection."), tone: "error" })
      );
    }
  };

  const handleDeleteCollection = async (collection: SynthesisCollectionSummary) => {
    try {
      await deleteCollection(collection._id).unwrap();
      dispatch(pushToast({ title: `Removed “${collection.name}”`, tone: "info" }));
    } catch (err) {
      dispatch(
        pushToast({ title: getErrorMessage(err, "Could not delete collection."), tone: "error" })
      );
    }
  };

  if (isLoading) {
    return (
      <div className="space-y-8 pt-2">
        <div className="h-40 animate-pulse rounded-2xl bg-surface-subtle" />
        <div className="grid gap-4 md:grid-cols-2">
          {[0, 1, 2, 3].map((idx) => (
            <div key={idx} className="h-44 animate-pulse rounded-2xl bg-surface-subtle" />
          ))}
        </div>
      </div>
    );
  }

  if (isError) {
    return (
      <div className="synthesis-card rounded-2xl p-8 text-center">
        <h2 className="font-editorial text-xl font-semibold text-content-primary">
          Unable to open Synthesis workspace
        </h2>
        <p className="mt-2 text-sm text-content-muted">
          {getErrorMessage(error, "Something went wrong loading your documents.")}
        </p>
        <Button variant="secondary" className="mt-4 rounded-full" onClick={() => void refetch()}>
          Retry
        </Button>
      </div>
    );
  }

  const latestDraft = continueWorking[0];

  return (
    <motion.div
      initial={reducedMotion ? false : { opacity: 0, y: 8 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: reducedMotion ? 0 : 0.24, ease: MOTION_EASE.out }}
      className="space-y-11 pb-16 pt-2"
    >
      {/* Editorial Hero & Quick Actions */}
      <header className="border-b border-subtle pb-8">
        <div className="flex flex-col justify-between gap-6 lg:flex-row lg:items-end">
          <div className="max-w-2xl space-y-3">
            <p className="inline-flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-[0.16em] text-content-accent">
              <Sparkles className="h-3.5 w-3.5" aria-hidden="true" />
              Synthesis Knowledge Studio
            </p>
            <h1 className="font-editorial text-3xl font-semibold leading-[1.12] tracking-tight text-content-primary sm:text-[2.6rem]">
              Turn what you collect into what you understand.
            </h1>
            <p className="text-[15px] leading-relaxed text-content-secondary">
              Bring highlights and private notes from multiple readings into one calm studio—organize
              concepts, explore tensions, and compose traceable knowledge.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            {latestDraft ? (
              <Button
                variant="secondary"
                onClick={() => navigate(`/synthesis/${latestDraft._id}`)}
                className="gap-1.5 rounded-full px-4"
              >
                Continue Draft
                <ArrowRight className="h-4 w-4" aria-hidden="true" />
              </Button>
            ) : null}

            <Button
              onClick={() => navigate("/synthesis/new")}
              className="gap-1.5 rounded-full px-5"
            >
              <Plus className="h-4 w-4" aria-hidden="true" />
              Create New Synthesis
            </Button>
          </div>
        </div>

        {/* Restrained Metrics & Entry Strip */}
        <div className="mt-7 flex flex-wrap items-center justify-between gap-4 border-t border-subtle pt-4 text-xs text-content-muted">
          <div className="flex flex-wrap items-center gap-x-5 gap-y-1.5 tabular-nums">
            <span>
              <strong className="font-semibold text-content-primary">
                {summary?.totalDocuments ?? 0}
              </strong>{" "}
              syntheses ({summary?.draftCount ?? 0} drafts)
            </span>
            <span>
              <strong className="font-semibold text-content-primary">
                {summary?.totalSourcesUsed ?? 0}
              </strong>{" "}
              connected sources
            </span>
            <span>
              <strong className="font-semibold text-content-primary">
                {summary?.availableHighlightsCount ?? 0}
              </strong>{" "}
              highlights ·{" "}
              <strong className="font-semibold text-content-primary">
                {summary?.availableNotesCount ?? 0}
              </strong>{" "}
              notes available
            </span>
          </div>

          <div className="flex flex-wrap items-center gap-4">
            <Link
              to="/synthesis/new?method=highlights"
              className="inline-flex items-center gap-1.5 font-medium text-content-secondary transition-colors hover:text-content-accent"
            >
              <Highlighter className="h-3.5 w-3.5 text-content-accent" aria-hidden="true" />
              Select Highlights
            </Link>
            <Link
              to="/synthesis/new?type=note&method=highlights"
              className="inline-flex items-center gap-1.5 font-medium text-content-secondary transition-colors hover:text-content-accent"
            >
              <NotebookPen className="h-3.5 w-3.5 text-content-accent" aria-hidden="true" />
              Browse Notes
            </Link>
            <Link
              to="/library?tab=highlights"
              className="inline-flex items-center gap-1.5 font-medium text-content-muted transition-colors hover:text-content-primary"
            >
              Highlights Library
            </Link>
          </div>
        </div>
      </header>

      {/* Continue Working */}
      {continueWorking.length > 0 ? (
        <section aria-labelledby="continue-working-heading" className="space-y-4">
          <div className="flex items-center justify-between">
            <h2
              id="continue-working-heading"
              className="text-[11px] font-semibold uppercase tracking-[0.16em] text-content-muted"
            >
              Continue Working
            </h2>
            <span className="text-xs text-content-muted">Recent drafts in progress</span>
          </div>

          <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
            {continueWorking.slice(0, 3).map((draft, idx) => (
              <SynthesisCard
                key={draft._id}
                synthesis={draft}
                index={idx}
                compact
                onArchive={handleArchive}
                onDelete={setDeletingTarget}
              />
            ))}
          </div>
        </section>
      ) : null}

      {/* Saved Collections & Recently Used Sources */}
      {collections.length > 0 || recentSources.length > 0 ? (
        <section className="grid gap-8 border-y border-subtle py-8 lg:grid-cols-2">
          <div className="space-y-3.5">
            <div className="flex items-center justify-between">
              <h2 className="flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-[0.16em] text-content-muted">
                <FolderOpen className="h-3.5 w-3.5 text-content-accent" aria-hidden="true" />
                Source Collections
              </h2>
              <Link
                to="/synthesis/new"
                className="text-xs font-medium text-content-accent hover:underline"
              >
                + New collection
              </Link>
            </div>

            {collections.length === 0 ? (
              <p className="synthesis-card rounded-2xl p-4 text-xs text-content-muted">
                Group highlights and notes while selecting sources to save reusable topic collections here.
              </p>
            ) : (
              <div className="synthesis-card divide-y divide-[var(--border-subtle)] rounded-2xl">
                {collections.map((collection) => (
                  <div
                    key={collection._id}
                    className="flex flex-wrap items-center justify-between gap-3 px-4 py-3.5"
                  >
                    <div className="min-w-0 flex-1">
                      <Link
                        to={`/synthesis/new?collection=${collection._id}`}
                        className="truncate text-sm font-medium text-content-primary hover:text-content-accent"
                      >
                        {collection.name}
                      </Link>
                      <p className="mt-0.5 text-xs text-content-muted tabular-nums">
                        {collection.itemsCount} items · {collection.uniqueSourcesCount}{" "}
                        {collection.uniqueSourcesCount === 1 ? "source" : "sources"} ·{" "}
                        {formatRelativeSavedTime(collection.updatedAt)}
                      </p>
                    </div>

                    <div className="flex items-center gap-1.5">
                      <Button
                        type="button"
                        size="sm"
                        variant="secondary"
                        loading={createState.isLoading}
                        onClick={() => void handleStartFromCollection(collection)}
                        className="h-7 rounded-full px-3 text-xs"
                      >
                        Synthesize
                      </Button>
                      <button
                        type="button"
                        aria-label={`Rename ${collection.name}`}
                        onClick={() => {
                          setRenamingCollection(collection);
                          setRenameValue(collection.name);
                        }}
                        className="grid h-7 w-7 place-items-center rounded-lg text-content-muted hover:bg-surface-hover hover:text-content-primary"
                      >
                        <Pencil className="h-3.5 w-3.5" aria-hidden="true" />
                      </button>
                      <button
                        type="button"
                        aria-label={`Delete ${collection.name}`}
                        onClick={() => void handleDeleteCollection(collection)}
                        className="grid h-7 w-7 place-items-center rounded-lg text-content-muted hover:bg-red-500/10 hover:text-red-400"
                      >
                        <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>

          <div className="space-y-3.5">
            <div className="flex items-center justify-between">
              <h2 className="flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-[0.16em] text-content-muted">
                <BookMarked className="h-3.5 w-3.5 text-content-accent" aria-hidden="true" />
                Recently Used Sources
              </h2>
              <Link
                to="/synthesis/new?method=sources"
                className="text-xs font-medium text-content-accent hover:underline"
              >
                Browse all sources
              </Link>
            </div>

            {recentSources.length === 0 ? (
              <p className="synthesis-card rounded-2xl p-4 text-xs text-content-muted">
                Articles whose highlights and notes you connect into a Synthesis will appear here for quick reuse.
              </p>
            ) : (
              <div className="synthesis-card divide-y divide-[var(--border-subtle)] rounded-2xl">
                {recentSources.slice(0, 5).map((source) => {
                  const id = source._id ?? source.sourceId ?? "";
                  return (
                    <div
                      key={id || source.title}
                      className="flex items-center justify-between gap-3 px-4 py-3.5"
                    >
                      <div className="min-w-0 flex-1">
                        <p className="truncate text-sm font-medium text-content-primary">
                          {source.title}
                        </p>
                        <p className="mt-0.5 text-xs text-content-muted">
                          {source.author?.name ? `${source.author.name} · ` : ""}
                          {(source.tags ?? []).slice(0, 2).join(", ") || "Article source"}
                        </p>
                      </div>
                      {id ? (
                        <Button
                          size="sm"
                          variant="ghost"
                          onClick={() => navigate(`/synthesis/new?source=${id}`)}
                          className="shrink-0 rounded-full text-xs"
                        >
                          Use source
                        </Button>
                      ) : null}
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </section>
      ) : null}

      {/* My Syntheses */}
      <section aria-labelledby="my-syntheses-heading" className="space-y-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <Layers className="h-4 w-4 text-content-accent" aria-hidden="true" />
            <h2
              id="my-syntheses-heading"
              className="font-editorial text-xl font-semibold tracking-tight text-content-primary"
            >
              My Syntheses
            </h2>
          </div>

          <SynthesisSpringTabs<"all" | SynthesisStatus>
            layoutId="synthesis-dashboard-status"
            value={statusFilter}
            onChange={(value) => {
              setStatusFilter(value);
              setPage(1);
            }}
            items={[
              { value: "all", label: "All", badge: summary?.totalDocuments ?? 0 },
              { value: "draft", label: "Drafts", badge: summary?.draftCount ?? 0 },
              { value: "published", label: "Published", badge: summary?.publishedCount ?? 0 },
              { value: "archived", label: "Archived", badge: summary?.archivedCount ?? 0 }
            ]}
          />
        </div>

        {items.length === 0 ? (
          <EmptyState
            title={
              statusFilter === "all"
                ? "Create your first Synthesis"
                : `No ${statusFilter} syntheses yet`
            }
            description="Bring together highlights and private notes from multiple articles to surface patterns, write structured explanations, and reflect on what changed in your thinking."
            action={
              <Button onClick={() => navigate("/synthesis/new")} className="gap-1.5 rounded-full">
                <FilePlus2 className="h-4 w-4" aria-hidden="true" />
                Start With Highlights & Sources
              </Button>
            }
          />
        ) : (
          <div className="grid gap-4 md:grid-cols-2">
            {items.map((item, idx) => (
              <SynthesisCard
                key={item._id}
                synthesis={item}
                index={idx}
                onArchive={handleArchive}
                onRestore={handleRestore}
                onDelete={setDeletingTarget}
              />
            ))}
          </div>
        )}

        {totalPages > 1 ? (
          <div className="flex items-center justify-between pt-2 text-xs text-content-muted">
            <span>
              Page {page} of {totalPages}
            </span>
            <div className="flex items-center gap-2">
              <Button
                variant="secondary"
                size="sm"
                className="rounded-full"
                disabled={page <= 1}
                onClick={() => setPage((p) => Math.max(1, p - 1))}
              >
                Previous
              </Button>
              <Button
                variant="secondary"
                size="sm"
                className="rounded-full"
                disabled={page >= totalPages}
                onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
              >
                Next
              </Button>
            </div>
          </div>
        ) : null}
      </section>

      <ModalDialog
        open={Boolean(renamingCollection)}
        onClose={() => setRenamingCollection(null)}
        eyebrow="Source Collection"
        title="Rename collection"
        maxWidthClassName="max-w-sm"
      >
        <form onSubmit={(event) => void handleRenameSubmit(event)} className="space-y-4">
          <input
            type="text"
            value={renameValue}
            onChange={(event) => setRenameValue(event.target.value)}
            placeholder="Collection name"
            autoFocus
            required
            className="synthesis-input-clean h-10 w-full rounded-xl px-3 text-sm"
          />
          <div className="flex justify-end gap-2">
            <Button type="button" variant="ghost" onClick={() => setRenamingCollection(null)}>
              Cancel
            </Button>
            <Button
              type="submit"
              loading={updateCollectionState.isLoading}
              disabled={!renameValue.trim()}
            >
              Save
            </Button>
          </div>
        </form>
      </ModalDialog>

      <ModalDialog
        open={Boolean(deletingTarget)}
        onClose={() => setDeletingTarget(null)}
        eyebrow="Confirm Deletion"
        title="Delete Synthesis?"
        description={
          deletingTarget
            ? `“${deletingTarget.title || "Untitled Synthesis"}” will be removed. Your original highlights, private notes, and articles remain untouched.`
            : undefined
        }
        maxWidthClassName="max-w-sm"
      >
        <div className="flex justify-end gap-2 pt-2">
          <Button variant="ghost" onClick={() => setDeletingTarget(null)}>
            Cancel
          </Button>
          <Button
            variant="danger"
            loading={deleteState.isLoading}
            onClick={() => void confirmDelete()}
          >
            Delete Synthesis
          </Button>
        </div>
      </ModalDialog>
    </motion.div>
  );
}
