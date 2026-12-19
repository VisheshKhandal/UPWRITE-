import { useEffect, useMemo, useRef, useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import { Calendar, Check, FileText, Filter, Layers, Search, SlidersHorizontal, Sparkles } from "lucide-react";
import { useNavigate } from "react-router-dom";
import { useAppDispatch } from "../../../app/hooks";
import { EmptyState } from "../../../components/common/EmptyState";
import { Button } from "../../../components/ui/Button";
import { pushToast } from "../../../features/ui/uiSlice";
import { MOTION_EASE, useReducedMotionPreference } from "../../../motion/system";
import { cn } from "../../../utils/cn";
import { getErrorMessage } from "../../../utils/errors";
import {
  useCreateSynthesisCollectionMutation,
  useCreateSynthesisMutation,
  useSynthesisCollectionDetailQuery,
  useSynthesisSourcesQuery
} from "../synthesisApi";
import type {
  HydratedSourceItem,
  SourceSelectionInputItem,
  SynthesisSourceItemType
} from "../synthesis.types";
import { useSynthesisSelection } from "../hooks/useSynthesisSelection";
import {
  getSourceItemKey,
  groupSourcesByArticle
} from "../utils/synthesis.utils";
import { SelectedHighlightItem } from "./SelectedHighlightItem";
import { SourceGroup } from "./SourceGroup";
import { SourceSelectionTray } from "./SourceSelectionTray";
import { SynthesisSpringTabs } from "./SynthesisSpringTabs";

interface SourceSelectionWorkspaceProps {
  mode?: "create" | "attach";
  initialMethod?: "highlights" | "sources";
  initialTopic?: string;
  initialSourceId?: string;
  initialItemType?: SynthesisSourceItemType;
  initialHighlightIds?: string[];
  initialNoteIds?: string[];
  initialCollectionId?: string;
  alreadyAttachedKeys?: Set<string>;
  onCancel?: () => void;
  onAttachItems?: (items: SourceSelectionInputItem[]) => Promise<void>;
  isAttaching?: boolean;
}

export function SourceSelectionWorkspace({
  mode = "create",
  initialMethod = "sources",
  initialTopic = "",
  initialSourceId = "",
  initialItemType,
  initialHighlightIds = [],
  initialNoteIds = [],
  initialCollectionId = "",
  alreadyAttachedKeys,
  onCancel,
  onAttachItems,
  isAttaching = false
}: SourceSelectionWorkspaceProps) {
  const navigate = useNavigate();
  const dispatch = useAppDispatch();
  const reducedMotion = useReducedMotionPreference();

  const [startMethod, setStartMethod] = useState<"highlights" | "sources">(initialMethod);
  const [searchInput, setSearchInput] = useState("");
  const [debouncedSearch, setDebouncedSearch] = useState("");
  const [topic, setTopic] = useState(initialTopic);
  const [sourceId, setSourceId] = useState(initialSourceId);
  const [itemType, setItemType] = useState<SynthesisSourceItemType | "all">(
    initialItemType ?? "all"
  );
  const [fromDate, setFromDate] = useState("");
  const [toDate, setToDate] = useState("");
  const [showDateFilters, setShowDateFilters] = useState(false);
  const [page, setPage] = useState(1);
  const [draftTitle, setDraftTitle] = useState("");

  useEffect(() => {
    const timer = window.setTimeout(() => {
      setDebouncedSearch(searchInput.trim());
      setPage(1);
    }, 280);
    return () => window.clearTimeout(timer);
  }, [searchInput]);

  const queryParams = useMemo(
    () => ({
      search: debouncedSearch || undefined,
      topic: topic || undefined,
      sourceId: sourceId || undefined,
      itemType: itemType === "all" ? undefined : itemType,
      from: fromDate || undefined,
      to: toDate || undefined,
      page,
      limit: 30
    }),
    [debouncedSearch, fromDate, itemType, page, sourceId, toDate, topic]
  );

  const {
    data: sourcesData,
    isLoading,
    isFetching,
    isError,
    error,
    refetch
  } = useSynthesisSourcesQuery(queryParams);

  const { data: collectionDetail } = useSynthesisCollectionDetailQuery(initialCollectionId, {
    skip: !initialCollectionId
  });

  const [createSynthesis, createState] = useCreateSynthesisMutation();
  const [createCollection, createCollectionState] = useCreateSynthesisCollectionMutation();

  const selection = useSynthesisSelection();
  const seededRef = useRef(false);

  useEffect(() => {
    if (seededRef.current) return;

    if (initialCollectionId && collectionDetail?.hydratedSources?.length) {
      seededRef.current = true;
      const available = collectionDetail.hydratedSources.filter((item) => item.available);
      selection.replaceSelection(available);
      if (!draftTitle && collectionDetail.collection?.name) {
        setDraftTitle(collectionDetail.collection.name);
      }
      return;
    }

    if (
      (initialHighlightIds.length > 0 || initialNoteIds.length > 0) &&
      sourcesData?.items?.length
    ) {
      const highlightSet = new Set(initialHighlightIds);
      const noteSet = new Set(initialNoteIds);
      const matching = sourcesData.items.filter(
        (item) =>
          (item.itemType === "highlight" && highlightSet.has(item.itemId)) ||
          (item.itemType === "note" && noteSet.has(item.itemId))
      );
      if (matching.length > 0) {
        seededRef.current = true;
        selection.addItems(matching);
      }
    }
  }, [
    collectionDetail,
    draftTitle,
    initialCollectionId,
    initialHighlightIds,
    initialNoteIds,
    selection,
    sourcesData
  ]);

  const rawItems = sourcesData?.items ?? [];
  const filteredItems = useMemo(() => {
    if (!alreadyAttachedKeys || alreadyAttachedKeys.size === 0) return rawItems;
    return rawItems.filter((item) => !alreadyAttachedKeys.has(getSourceItemKey(item)));
  }, [alreadyAttachedKeys, rawItems]);

  const groupedByArticle = useMemo(() => groupSourcesByArticle(filteredItems), [filteredItems]);

  const availableArticles = sourcesData?.availableArticles ?? [];
  const availableTopics = sourcesData?.availableTopics ?? [];
  const meta = sourcesData?.meta;
  const totalPages =
    typeof meta?.pages === "number" && meta.pages > 0 ? meta.pages : 1;

  const hasActiveFilters = Boolean(
    debouncedSearch || topic || sourceId || itemType !== "all" || fromDate || toDate
  );

  const resetFilters = () => {
    setSearchInput("");
    setDebouncedSearch("");
    setTopic("");
    setSourceId("");
    setItemType("all");
    setFromDate("");
    setToDate("");
    setPage(1);
  };

  const handlePrimaryAction = async () => {
    const inputs = selection.toSelectionInputs();

    if (mode === "attach") {
      if (!onAttachItems || inputs.length === 0) return;
      await onAttachItems(inputs);
      return;
    }

    try {
      const result = await createSynthesis({
        title: draftTitle.trim() || undefined,
        collectionId:
          initialCollectionId && collectionDetail?.collection
            ? initialCollectionId
            : undefined,
        sourceItems: inputs
      }).unwrap();

      dispatch(
        pushToast({
          title:
            inputs.length > 0
              ? `Created Synthesis with ${inputs.length} ${inputs.length === 1 ? "item" : "items"}`
              : "Created empty Synthesis workspace",
          tone: "success"
        })
      );
      navigate(`/synthesis/${result.synthesis._id}`);
    } catch (err) {
      dispatch(
        pushToast({
          title: getErrorMessage(err, "Could not create Synthesis draft."),
          tone: "error"
        })
      );
    }
  };

  const handleSaveCollection = async ({
    name,
    description
  }: {
    name: string;
    description?: string;
  }) => {
    const inputs = selection.toSelectionInputs();
    if (inputs.length === 0) return;
    try {
      await createCollection({
        name,
        description,
        items: inputs
      }).unwrap();
      dispatch(
        pushToast({
          title: `Saved source collection “${name}”`,
          tone: "success"
        })
      );
    } catch (err) {
      dispatch(
        pushToast({
          title: getErrorMessage(err, "Could not save source collection."),
          tone: "error"
        })
      );
    }
  };

  const selectGroup = (items: HydratedSourceItem[]) => selection.addItems(items);
  const deselectGroup = (items: HydratedSourceItem[]) =>
    selection.removeItems(items.map((i) => ({ itemType: i.itemType, itemId: i.itemId })));

  return (
    <motion.div
      initial={reducedMotion ? false : { opacity: 0, y: 6 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: reducedMotion ? 0 : 0.2, ease: MOTION_EASE.out }}
      className={cn(
        mode === "create"
          ? "grid gap-8 pb-24 lg:grid-cols-[minmax(0,1fr)_20.5rem] lg:pb-8"
          : "space-y-5"
      )}
    >
      <div className="min-w-0 space-y-5">
        {mode === "create" ? (
          <div className="border-b border-subtle pb-6">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <p className="text-[11px] font-semibold uppercase tracking-[0.16em] text-content-accent">
                  Collect Source Material
                </p>
                <h1 className="mt-1 font-editorial text-2xl font-semibold tracking-tight text-content-primary sm:text-3xl">
                  Gather highlights and private notes
                </h1>
              </div>

              <Button
                variant="ghost"
                size="sm"
                className="rounded-full"
                onClick={() => (onCancel ? onCancel() : navigate("/synthesis"))}
              >
                Back to Synthesis
              </Button>
            </div>

            <div className="mt-4">
              <SynthesisSpringTabs<"sources" | "highlights">
                layoutId="source-start-method"
                value={startMethod}
                onChange={setStartMethod}
                items={[
                  {
                    value: "sources",
                    label: (
                      <span className="inline-flex items-center gap-1.5">
                        <FileText className="h-3.5 w-3.5" aria-hidden="true" />
                        Start With Sources
                      </span>
                    )
                  },
                  {
                    value: "highlights",
                    label: (
                      <span className="inline-flex items-center gap-1.5">
                        <Sparkles className="h-3.5 w-3.5" aria-hidden="true" />
                        Start With Highlights & Notes
                      </span>
                    )
                  }
                ]}
              />
            </div>
          </div>
        ) : null}

        {/* Compact Filter Toolbar */}
        <div className="space-y-3">
          <div className="flex flex-wrap items-center gap-2.5">
            <div className="relative min-w-[14rem] flex-1">
              <Search
                className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-content-muted"
                aria-hidden="true"
              />
              <input
                type="text"
                value={searchInput}
                onChange={(event) => setSearchInput(event.target.value)}
                placeholder="Search highlights, notes, or article titles…"
                aria-label="Search highlights and notes"
                className="synthesis-input-clean h-10 w-full rounded-xl pl-9 pr-3 text-sm"
              />
            </div>

            <SynthesisSpringTabs<"all" | SynthesisSourceItemType>
              layoutId="source-item-type"
              value={itemType}
              onChange={(value) => {
                setItemType(value);
                setPage(1);
              }}
              items={[
                { value: "all", label: "All" },
                { value: "highlight", label: "Highlights" },
                { value: "note", label: "Notes" }
              ]}
            />

            <Button
              type="button"
              variant="secondary"
              size="sm"
              onClick={() => setShowDateFilters((prev) => !prev)}
              aria-expanded={showDateFilters}
              className="gap-1.5 rounded-xl"
            >
              <SlidersHorizontal className="h-3.5 w-3.5" aria-hidden="true" />
              Filters
            </Button>
          </div>

          <AnimatePresence initial={false}>
            {showDateFilters ? (
              <motion.div
                initial={reducedMotion ? { opacity: 0 } : { opacity: 0, height: 0 }}
                animate={{ opacity: 1, height: "auto" }}
                exit={reducedMotion ? { opacity: 0 } : { opacity: 0, height: 0 }}
                transition={{ duration: reducedMotion ? 0.08 : 0.18, ease: MOTION_EASE.out }}
                className="overflow-hidden"
              >
                <div className="synthesis-card grid gap-3 rounded-2xl p-3.5 sm:grid-cols-3">
                  <div>
                    <label
                      htmlFor="synthesis-filter-source"
                      className="mb-1 flex items-center gap-1 text-[11px] font-medium text-content-muted"
                    >
                      <Filter className="h-3 w-3" aria-hidden="true" />
                      Article source
                    </label>
                    <select
                      id="synthesis-filter-source"
                      value={sourceId}
                      onChange={(event) => {
                        setSourceId(event.target.value);
                        setPage(1);
                      }}
                      className="synthesis-input-clean h-9 w-full rounded-lg px-2.5 text-xs"
                    >
                      <option value="">All articles ({availableArticles.length})</option>
                      {availableArticles.map((article) => (
                        <option key={article._id} value={article._id}>
                          {article.title}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div>
                    <label
                      htmlFor="synthesis-filter-from"
                      className="mb-1 flex items-center gap-1 text-[11px] font-medium text-content-muted"
                    >
                      <Calendar className="h-3 w-3" aria-hidden="true" />
                      From date
                    </label>
                    <input
                      id="synthesis-filter-from"
                      type="date"
                      value={fromDate}
                      onChange={(event) => {
                        setFromDate(event.target.value);
                        setPage(1);
                      }}
                      className="synthesis-input-clean h-9 w-full rounded-lg px-2.5 text-xs"
                    />
                  </div>

                  <div>
                    <label
                      htmlFor="synthesis-filter-to"
                      className="mb-1 flex items-center gap-1 text-[11px] font-medium text-content-muted"
                    >
                      <Calendar className="h-3 w-3" aria-hidden="true" />
                      To date
                    </label>
                    <input
                      id="synthesis-filter-to"
                      type="date"
                      value={toDate}
                      onChange={(event) => {
                        setToDate(event.target.value);
                        setPage(1);
                      }}
                      className="synthesis-input-clean h-9 w-full rounded-lg px-2.5 text-xs"
                    />
                  </div>
                </div>
              </motion.div>
            ) : null}
          </AnimatePresence>

          {availableTopics.length > 0 ? (
            <div className="flex items-center gap-1.5 overflow-x-auto pb-1">
              <button
                type="button"
                onClick={() => {
                  setTopic("");
                  setPage(1);
                }}
                className={cn(
                  "shrink-0 rounded-full px-3 py-1 text-xs transition-all",
                  !topic
                    ? "synthesis-card-selected font-medium text-content-accent"
                    : "synthesis-input-clean text-content-muted hover:text-content-primary"
                )}
              >
                All topics
              </button>
              {availableTopics.slice(0, 14).map((t) => (
                <button
                  key={t}
                  type="button"
                  onClick={() => {
                    setTopic((prev) => (prev === t ? "" : t));
                    setPage(1);
                  }}
                  className={cn(
                    "inline-flex shrink-0 items-center gap-1 rounded-full px-3 py-1 text-xs transition-all",
                    topic === t
                      ? "synthesis-card-selected font-medium text-content-accent"
                      : "synthesis-input-clean text-content-muted hover:text-content-primary"
                  )}
                >
                  {topic === t ? <Check className="h-3 w-3" aria-hidden="true" /> : null}
                  {t}
                </button>
              ))}
              {hasActiveFilters ? (
                <button
                  type="button"
                  onClick={resetFilters}
                  className="shrink-0 px-2.5 py-1 text-xs font-medium text-content-accent hover:underline"
                >
                  Reset
                </button>
              ) : null}
            </div>
          ) : null}
        </div>

        {/* Source Material Stream */}
        {isLoading ? (
          <div className="space-y-4">
            {[0, 1, 2].map((idx) => (
              <div key={idx} className="h-32 animate-pulse rounded-2xl bg-surface-subtle" />
            ))}
          </div>
        ) : isError ? (
          <div className="synthesis-card rounded-2xl p-6 text-center">
            <p className="text-sm font-medium text-content-primary">
              Could not load your highlights and notes
            </p>
            <p className="mt-1 text-xs text-content-muted">
              {getErrorMessage(error, "Please check your connection and try again.")}
            </p>
            <Button
              variant="secondary"
              size="sm"
              onClick={() => void refetch()}
              className="mt-4 rounded-full"
            >
              Retry
            </Button>
          </div>
        ) : filteredItems.length === 0 ? (
          hasActiveFilters ? (
            <EmptyState
              title="No matching highlights or notes"
              description="Adjust your search term, date range, or source filters to view available passages."
              action={
                <Button variant="secondary" size="sm" onClick={resetFilters} className="rounded-full">
                  Clear filters
                </Button>
              }
            />
          ) : (
            <EmptyState
              title={
                alreadyAttachedKeys && alreadyAttachedKeys.size > 0
                  ? "All available items are already attached"
                  : "No highlights or private notes yet"
              }
              description={
                alreadyAttachedKeys && alreadyAttachedKeys.size > 0
                  ? "Highlight new passages or add private notes inside any article to bring them here."
                  : "Highlight meaningful passages or jot down notes as you read articles, then connect them into a Synthesis—or start with a blank workspace."
              }
              action={
                <div className="flex flex-wrap items-center justify-center gap-2">
                  <Button
                    variant="secondary"
                    size="sm"
                    onClick={() => navigate("/read")}
                    className="rounded-full"
                  >
                    Browse articles to highlight
                  </Button>
                  {mode === "create" ? (
                    <Button
                      size="sm"
                      onClick={() => void handlePrimaryAction()}
                      className="rounded-full"
                    >
                      Start Blank Synthesis
                    </Button>
                  ) : null}
                </div>
              }
            />
          )
        ) : (
          <div className={cn("space-y-4 transition-opacity", isFetching && "opacity-75")}>
            <div className="flex items-center justify-between text-xs text-content-muted">
              <span className="inline-flex items-center gap-1.5">
                <Layers className="h-3.5 w-3.5 text-content-accent" aria-hidden="true" />
                Showing {filteredItems.length}{" "}
                {filteredItems.length === 1 ? "item" : "items"} across{" "}
                {groupedByArticle.length}{" "}
                {groupedByArticle.length === 1 ? "source" : "sources"}
              </span>
              {startMethod === "highlights" ? (
                <button
                  type="button"
                  onClick={() => selection.addItems(filteredItems)}
                  className="text-xs font-medium text-content-accent hover:underline"
                >
                  Select visible ({filteredItems.length})
                </button>
              ) : null}
            </div>

            {startMethod === "sources" ? (
              <div className="space-y-6">
                {groupedByArticle.map((group) => (
                  <SourceGroup
                    key={group.sourceId}
                    group={group}
                    isSelected={selection.isSelected}
                    onToggleItem={selection.toggleItem}
                    onSelectAllInGroup={selectGroup}
                    onDeselectAllInGroup={deselectGroup}
                  />
                ))}
              </div>
            ) : (
              <div className="grid gap-2.5">
                {filteredItems.map((item) => (
                  <SelectedHighlightItem
                    key={getSourceItemKey(item)}
                    item={item}
                    showSourceTitle
                    selected={selection.isSelected(item.itemType, item.itemId)}
                    onToggle={selection.toggleItem}
                  />
                ))}
              </div>
            )}

            {totalPages > 1 ? (
              <div className="flex items-center justify-between border-t border-subtle pt-4 text-xs text-content-muted">
                <span>
                  Page {page} of {totalPages}
                </span>
                <div className="flex items-center gap-2">
                  <Button
                    type="button"
                    variant="secondary"
                    size="sm"
                    className="rounded-full"
                    disabled={page <= 1}
                    onClick={() => setPage((p) => Math.max(1, p - 1))}
                  >
                    Previous
                  </Button>
                  <Button
                    type="button"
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
          </div>
        )}
      </div>

      {mode === "attach" ? (
        <div className="flex flex-wrap items-center justify-between gap-3 border-t border-subtle pt-4">
          <div className="text-xs text-content-muted tabular-nums">
            <strong className="font-semibold text-content-primary">
              {selection.selectedItems.length}
            </strong>{" "}
            {selection.selectedItems.length === 1 ? "item" : "items"} selected across{" "}
            <strong className="font-semibold text-content-primary">
              {selection.uniqueSourcesCount}
            </strong>{" "}
            {selection.uniqueSourcesCount === 1 ? "source" : "sources"}
          </div>
          <div className="flex items-center gap-2">
            {onCancel ? (
              <Button type="button" variant="ghost" size="sm" onClick={onCancel}>
                Cancel
              </Button>
            ) : null}
            <Button
              type="button"
              size="sm"
              loading={isAttaching}
              disabled={selection.selectedItems.length === 0}
              onClick={() => void handlePrimaryAction()}
              className="gap-1.5 rounded-full px-4"
            >
              <Sparkles className="h-3.5 w-3.5" aria-hidden="true" />
              Attach Selected ({selection.selectedItems.length})
            </Button>
          </div>
        </div>
      ) : (
        <SourceSelectionTray
          mode={mode}
          selectedItems={selection.selectedItems}
          highlightsCount={selection.highlightsCount}
          notesCount={selection.notesCount}
          uniqueSourcesCount={selection.uniqueSourcesCount}
          maxItems={selection.maxItems}
          limitReached={selection.limitReached}
          isSubmitting={createState.isLoading}
          isSavingCollection={createCollectionState.isLoading}
          draftTitle={draftTitle}
          onDraftTitleChange={setDraftTitle}
          onRemoveItem={selection.removeItem}
          onClearAll={selection.clearSelection}
          onPrimaryAction={() => void handlePrimaryAction()}
          onSaveCollection={handleSaveCollection}
        />
      )}
    </motion.div>
  );
}
