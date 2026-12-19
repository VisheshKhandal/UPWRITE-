import { memo } from "react";
import { ArrowRight, Bookmark, Clock, Eye, Heart, Sparkles } from "lucide-react";
import type { AppearanceSettings } from "../../types/models";
import { ACCENT_COLOR_OPTIONS, SURFACE_PALETTE_OPTIONS } from "../../utils/appearance";
import { cn } from "../../utils/cn";

export const AppearanceLivePreview = memo(({
  appearance,
  resolvedDark,
  authorName = "Upwrite Creator"
}: {
  appearance: Required<AppearanceSettings>;
  resolvedDark: boolean;
  authorName?: string;
}) => {
  const paletteLabel =
    SURFACE_PALETTE_OPTIONS.find((item) => item.id === appearance.surfacePalette)?.label ?? "Botanical Charcoal";
  const accentLabel =
    ACCENT_COLOR_OPTIONS.find((item) => item.id === appearance.accentColor)?.label ?? "Botanical Mint";

  const previewTitleSize =
    appearance.fontSize === "small"
      ? "text-sm"
      : appearance.fontSize === "large"
        ? "text-lg"
        : appearance.fontSize === "extra-large"
          ? "text-xl"
          : "text-base";

  const previewBodySize =
    appearance.fontSize === "small"
      ? "text-xs"
      : appearance.fontSize === "large"
        ? "text-sm"
        : appearance.fontSize === "extra-large"
          ? "text-[15px]"
          : "text-[13px]";

  return (
    <div className="surface-elevated overflow-hidden rounded-xl">
      <div className="flex items-center justify-between gap-2 border-b border-subtle px-4 py-3">
        <div className="flex items-center gap-2">
          <Sparkles className="h-3.5 w-3.5 text-content-accent" aria-hidden="true" />
          <p className="text-xs font-semibold uppercase tracking-[0.12em] text-content-secondary">Live app preview</p>
        </div>
        <span className="rounded-full bg-accent-subtle px-2 py-0.5 text-[11px] font-medium text-content-accent">
          {resolvedDark ? "Dark" : "Light"}
        </span>
      </div>

      <div className={cn("bg-canvas", appearance.compactLayout ? "p-3" : "p-4")}>
        <div className={cn("surface rounded-lg transition-all duration-150", appearance.compactLayout ? "p-3" : "p-4")}>
          <div className="flex items-center justify-between gap-2 text-[11px] text-content-muted">
            <div className="flex min-w-0 items-center gap-1.5">
              <span className="grid h-5 w-5 shrink-0 place-items-center rounded-full bg-accent-subtle text-[10px] font-semibold text-content-accent">
                {authorName.slice(0, 2).toUpperCase()}
              </span>
              <span className="truncate font-medium text-content-secondary">{authorName}</span>
              {appearance.showAuthorStats ? (
                <span className="shrink-0 rounded-full border border-subtle px-1.5 py-0.5 text-[10px]">
                  42 reads
                </span>
              ) : null}
            </div>
            {appearance.showReadingTime ? (
              <span className="inline-flex shrink-0 items-center gap-1">
                <Clock className="h-3 w-3" aria-hidden="true" />6 min
              </span>
            ) : null}
          </div>

          <h3 className={cn("mt-2.5 font-semibold tracking-tight text-content-primary", previewTitleSize)}>
            Designing calm, intentional reading software
          </h3>
          <p
            className={cn("mt-1.5 text-content-secondary", previewBodySize)}
            style={{ lineHeight: appearance.lineSpacing }}
          >
            Surfaces, contrast, typography, and accent tones stay consistent across every route.
          </p>

          <div className="mt-3 flex items-center justify-between gap-2 border-t border-subtle pt-2.5 text-xs text-content-muted">
            <div className="flex items-center gap-3">
              {appearance.showLikeCounts ? (
                <span className="inline-flex items-center gap-1 text-content-secondary">
                  <Heart className="h-3.5 w-3.5 text-content-accent" aria-hidden="true" />
                  18
                </span>
              ) : null}
              {appearance.showViewCounts ? (
                <span className="inline-flex items-center gap-1">
                  <Eye className="h-3.5 w-3.5" aria-hidden="true" />
                  240
                </span>
              ) : null}
              <span className="inline-flex items-center gap-1">
                <Bookmark className="h-3.5 w-3.5" aria-hidden="true" />
                Save
              </span>
            </div>
            <span className="inline-flex items-center gap-1 rounded-md bg-accent px-2.5 py-1 text-[11px] font-medium text-on-accent shadow-panel">
              Read <ArrowRight className="h-3 w-3" aria-hidden="true" />
            </span>
          </div>
        </div>

        <div className="mt-3 rounded-lg border border-subtle bg-surface p-3">
          <div className="flex items-center justify-between text-[11px] text-content-secondary">
            <span>Reading progress</span>
            <span className="font-semibold tabular-nums text-content-accent">68%</span>
          </div>
          <div className="mt-1.5 h-1.5 w-full overflow-hidden rounded-full bg-surface-subtle">
            <div className="h-full w-[68%] rounded-full bg-accent transition-all duration-200" />
          </div>
        </div>
      </div>

      <div className="border-t border-subtle bg-surface-subtle/50 px-4 py-3 text-[11px] text-content-muted">
        <div className="flex flex-wrap gap-1.5">
          <span className="rounded-md border border-subtle bg-surface px-2 py-0.5 text-content-secondary">
            {paletteLabel}
          </span>
          <span className="rounded-md border border-subtle bg-surface px-2 py-0.5 text-content-accent">
            {accentLabel}
          </span>
          <span className="rounded-md border border-subtle bg-surface px-2 py-0.5 capitalize text-content-secondary">
            {appearance.interfaceRadius} corners
          </span>
          <span className="rounded-md border border-subtle bg-surface px-2 py-0.5 capitalize text-content-secondary">
            {appearance.readingWidth} width
          </span>
        </div>
      </div>
    </div>
  );
});

AppearanceLivePreview.displayName = "AppearanceLivePreview";
