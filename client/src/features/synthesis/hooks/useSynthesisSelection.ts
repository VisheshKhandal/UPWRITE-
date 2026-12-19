import { useCallback, useMemo, useState } from "react";
import type { HydratedSourceItem, SourceSelectionInputItem } from "../synthesis.types";
import { getSourceItemKey, SYNTHESIS_MAX_SOURCE_ITEMS } from "../utils/synthesis.utils";

export function useSynthesisSelection(initialItems: HydratedSourceItem[] = []) {
  const [selectedMap, setSelectedMap] = useState<Map<string, HydratedSourceItem>>(() => {
    const map = new Map<string, HydratedSourceItem>();
    for (const item of initialItems.slice(0, SYNTHESIS_MAX_SOURCE_ITEMS)) {
      map.set(getSourceItemKey(item), item);
    }
    return map;
  });

  const [limitReached, setLimitReached] = useState(false);

  const selectedItems = useMemo(() => Array.from(selectedMap.values()), [selectedMap]);

  const isSelected = useCallback(
    (itemType: "highlight" | "note", itemId: string) =>
      selectedMap.has(`${itemType}:${itemId}`),
    [selectedMap]
  );

  const toggleItem = useCallback((item: HydratedSourceItem) => {
    const key = getSourceItemKey(item);
    setSelectedMap((prev) => {
      const next = new Map(prev);
      if (next.has(key)) {
        next.delete(key);
        setLimitReached(false);
        return next;
      }
      if (next.size >= SYNTHESIS_MAX_SOURCE_ITEMS) {
        setLimitReached(true);
        return prev;
      }
      next.set(key, item);
      setLimitReached(false);
      return next;
    });
  }, []);

  const addItems = useCallback((items: HydratedSourceItem[]) => {
    setSelectedMap((prev) => {
      const next = new Map(prev);
      let hitLimit = false;
      for (const item of items) {
        const key = getSourceItemKey(item);
        if (next.has(key)) {
          next.set(key, item);
          continue;
        }
        if (next.size >= SYNTHESIS_MAX_SOURCE_ITEMS) {
          hitLimit = true;
          break;
        }
        next.set(key, item);
      }
      setLimitReached(hitLimit);
      return next;
    });
  }, []);

  const removeItem = useCallback((itemType: "highlight" | "note", itemId: string) => {
    const key = `${itemType}:${itemId}`;
    setSelectedMap((prev) => {
      if (!prev.has(key)) return prev;
      const next = new Map(prev);
      next.delete(key);
      setLimitReached(false);
      return next;
    });
  }, []);

  const removeItems = useCallback((items: Array<{ itemType: "highlight" | "note"; itemId: string }>) => {
    setSelectedMap((prev) => {
      const next = new Map(prev);
      for (const item of items) {
        next.delete(`${item.itemType}:${item.itemId}`);
      }
      setLimitReached(false);
      return next;
    });
  }, []);

  const replaceSelection = useCallback((items: HydratedSourceItem[]) => {
    const next = new Map<string, HydratedSourceItem>();
    let hitLimit = false;
    for (const item of items) {
      if (next.size >= SYNTHESIS_MAX_SOURCE_ITEMS) {
        hitLimit = true;
        break;
      }
      next.set(getSourceItemKey(item), item);
    }
    setLimitReached(hitLimit);
    setSelectedMap(next);
  }, []);

  const clearSelection = useCallback(() => {
    setSelectedMap(new Map());
    setLimitReached(false);
  }, []);

  const stats = useMemo(() => {
    let highlightsCount = 0;
    let notesCount = 0;
    const sources = new Set<string>();

    for (const item of selectedItems) {
      if (item.itemType === "highlight") highlightsCount += 1;
      else notesCount += 1;
      if (item.sourceId) sources.add(item.sourceId);
    }

    return {
      totalCount: selectedItems.length,
      highlightsCount,
      notesCount,
      uniqueSourcesCount: sources.size
    };
  }, [selectedItems]);

  const toSelectionInputs = useCallback((): SourceSelectionInputItem[] => {
    return selectedItems.map((item) => ({
      itemType: item.itemType,
      itemId: item.itemId,
      sourceId: item.sourceId
    }));
  }, [selectedItems]);

  return {
    selectedItems,
    isSelected,
    toggleItem,
    addItems,
    removeItem,
    removeItems,
    replaceSelection,
    clearSelection,
    toSelectionInputs,
    limitReached,
    maxItems: SYNTHESIS_MAX_SOURCE_ITEMS,
    ...stats
  };
}
