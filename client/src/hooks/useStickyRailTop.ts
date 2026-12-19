import { type RefObject, useEffect, useState } from "react";

interface StickyRailOptions {
  stickyTopPx?: number;
  bottomGapPx?: number;
}

/**
 * Computes a sticky `top` offset so a right rail scrolls naturally with the single
 * global page scroll until its bottom meets the viewport bottom, then locks in place.
 */
export function useStickyRailTop(
  railRef: RefObject<HTMLElement | null>,
  { stickyTopPx = 80, bottomGapPx = 20 }: StickyRailOptions = {}
): number {
  const [stickyTop, setStickyTop] = useState<number>(stickyTopPx);

  useEffect(() => {
    const el = railRef.current;
    if (!el || typeof window === "undefined") return;

    const updateStickyTop = () => {
      const railHeight = el.offsetHeight;
      const viewportHeight = window.innerHeight;
      const nextTop = Math.round(
        Math.min(stickyTopPx, viewportHeight - railHeight - bottomGapPx)
      );
      setStickyTop((prev) => (prev === nextTop ? prev : nextTop));
    };

    updateStickyTop();

    const resizeObserver =
      typeof ResizeObserver !== "undefined" ? new ResizeObserver(updateStickyTop) : null;
    resizeObserver?.observe(el);
    window.addEventListener("resize", updateStickyTop);

    return () => {
      resizeObserver?.disconnect();
      window.removeEventListener("resize", updateStickyTop);
    };
  }, [railRef, stickyTopPx, bottomGapPx]);

  return stickyTop;
}
