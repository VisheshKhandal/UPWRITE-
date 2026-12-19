import { memo } from "react";
import {
  Check,
  Eye,
  Globe,
  Laptop,
  LayoutGrid,
  Minus,
  Moon,
  Palette,
  Plus,
  RotateCcw,
  Shapes,
  SlidersHorizontal,
  Sparkles,
  Sun,
  Type
} from "lucide-react";
import type { AppearanceSettings, SurfacePalette } from "../../types/models";
import {
  ACCENT_COLOR_OPTIONS,
  INTERFACE_RADIUS_OPTIONS,
  SURFACE_PALETTE_OPTIONS
} from "../../utils/appearance";
import { cn } from "../../utils/cn";
import { Button } from "../ui/Button";
import { SegmentedControl, SettingsRow, SettingsSection, SettingsToggle } from "./SettingsPrimitives";

interface AppearanceCustomizerProps {
  appearance: Required<AppearanceSettings>;
  resolvedDark: boolean;
  saving?: boolean;
  resetting?: boolean;
  onUpdate: (patch: Partial<AppearanceSettings>) => void;
  onRequestReset: () => void;
}

const SelectControl = <T extends string>({
  value,
  options,
  onChange,
  ariaLabel
}: {
  value: T;
  options: readonly { value: T; label: string }[];
  onChange: (value: T) => void;
  ariaLabel: string;
}) => (
  <select
    aria-label={ariaLabel}
    value={value}
    onChange={(event) => onChange(event.target.value as T)}
    className="h-9 min-w-[10.5rem] rounded-md border border-default bg-surface px-3 text-sm text-content-primary outline-none transition-colors hover:border-strong focus:border-accent focus:ring-2 focus:ring-[var(--focus-ring)]/25"
  >
    {options.map((option) => (
      <option key={option.value} value={option.value}>
        {option.label}
      </option>
    ))}
  </select>
);

export const AppearanceCustomizer = memo(({
  appearance,
  resolvedDark,
  saving,
  resetting,
  onUpdate,
  onRequestReset
}: AppearanceCustomizerProps) => {
  const stepLineSpacing = (delta: number) => {
    const next = Math.round(Math.min(2.2, Math.max(1.4, appearance.lineSpacing + delta)) * 10) / 10;
    onUpdate({ lineSpacing: next });
  };

  const renderPaletteSwatches = (palette: (typeof SURFACE_PALETTE_OPTIONS)[number]) => {
    const mode = resolvedDark ? palette.dark : palette.light;
    return mode;
  };

  return (
    <div className="space-y-6">
      <SettingsSection
        icon={<Palette className="h-4 w-4" />}
        title="Theme & Color System"
        description="Customize base mode, surface color combination, brand accent, and corner geometry across every page."
        action={
          saving ? (
            <span className="inline-flex items-center gap-1.5 rounded-full border border-subtle bg-surface-subtle px-2.5 py-1 text-[11px] font-medium text-content-muted">
              <span className="h-1.5 w-1.5 animate-pulse rounded-full bg-accent" aria-hidden="true" />
              Syncing
            </span>
          ) : null
        }
      >
        <SettingsRow
          title="Theme mode"
          description="Follow your device preference automatically or pin Light / Dark mode."
        >
          <SegmentedControl
            ariaLabel="Theme mode"
            layoutGroupId="settings-theme-mode"
            value={appearance.theme}
            onChange={(theme) => onUpdate({ theme })}
            options={[
              { value: "system", label: "System", icon: <Laptop className="h-3.5 w-3.5" /> },
              { value: "light", label: "Light", icon: <Sun className="h-3.5 w-3.5" /> },
              { value: "dark", label: "Dark", icon: <Moon className="h-3.5 w-3.5" /> }
            ]}
          />
        </SettingsRow>

        <div className="py-5">
          <div className="mb-3 flex items-center justify-between gap-3">
            <div>
              <p className="text-sm font-medium text-content-primary">Color combination</p>
              <p className="mt-0.5 text-xs text-content-muted">
                Sets canvas, card surface, border tone, and reading backdrop across the entire workspace.
              </p>
            </div>
            <span className="hidden rounded-full border border-subtle bg-surface-subtle px-2.5 py-0.5 text-[11px] font-medium text-content-secondary sm:inline-flex">
              {SURFACE_PALETTE_OPTIONS.find((item) => item.id === appearance.surfacePalette)?.label}
            </span>
          </div>
          <div className="grid gap-3 sm:grid-cols-2" role="radiogroup" aria-label="Surface color combination">
            {SURFACE_PALETTE_OPTIONS.map((palette) => {
              const active = appearance.surfacePalette === palette.id;
              const preview = renderPaletteSwatches(palette);
              return (
                <button
                  key={palette.id}
                  type="button"
                  role="radio"
                  aria-checked={active}
                  onClick={() => onUpdate({ surfacePalette: palette.id as SurfacePalette })}
                  className={cn(
                    "group flex items-start gap-3 rounded-xl border p-3.5 text-left transition-all duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--focus-ring)]",
                    active
                      ? "border-accent bg-accent-subtle shadow-panel"
                      : "border-subtle bg-surface-subtle/60 hover:border-default hover:bg-surface-hover"
                  )}
                >
                  <div
                    className="relative grid h-12 w-14 shrink-0 grid-rows-2 overflow-hidden rounded-lg border shadow-sm"
                    style={{ backgroundColor: preview.canvas, borderColor: preview.border }}
                    aria-hidden="true"
                  >
                    <div className="flex items-center justify-between px-1.5" style={{ backgroundColor: preview.subtle }}>
                      <span className="h-1.5 w-4 rounded-full opacity-75" style={{ backgroundColor: preview.border }} />
                      <span
                        className="h-2 w-2 rounded-full"
                        style={{
                          backgroundColor:
                            ACCENT_COLOR_OPTIONS.find((item) => item.id === appearance.accentColor)?.[
                              resolvedDark ? "darkHex" : "lightHex"
                            ] ?? "#45b28d"
                        }}
                      />
                    </div>
                    <div className="p-1.5">
                      <div
                        className="h-full w-full rounded-sm border"
                        style={{ backgroundColor: preview.surface, borderColor: preview.border }}
                      />
                    </div>
                  </div>
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-sm font-semibold text-content-primary">{palette.label}</span>
                      {active ? (
                        <span className="grid h-5 w-5 shrink-0 place-items-center rounded-full bg-accent text-on-accent">
                          <Check className="h-3 w-3" />
                        </span>
                      ) : null}
                    </div>
                    <p className="mt-0.5 text-xs leading-4 text-content-muted">{palette.tagline}</p>
                  </div>
                </button>
              );
            })}
          </div>
        </div>

        <div className="py-5">
          <div className="mb-3 flex items-center justify-between gap-3">
            <div>
              <p className="text-sm font-medium text-content-primary">Accent color</p>
              <p className="mt-0.5 text-xs text-content-muted">
                Highlights primary buttons, active tabs, reading progress, links, and focus rings.
              </p>
            </div>
            <span className="hidden rounded-full border border-subtle bg-surface-subtle px-2.5 py-0.5 text-[11px] font-medium text-content-accent sm:inline-flex">
              {ACCENT_COLOR_OPTIONS.find((item) => item.id === appearance.accentColor)?.label}
            </span>
          </div>
          <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-5" role="radiogroup" aria-label="Accent color">
            {ACCENT_COLOR_OPTIONS.map((accent) => {
              const active = appearance.accentColor === accent.id;
              const swatch = resolvedDark ? accent.darkHex : accent.lightHex;
              return (
                <button
                  key={accent.id}
                  type="button"
                  role="radio"
                  aria-checked={active}
                  onClick={() => onUpdate({ accentColor: accent.id })}
                  className={cn(
                    "flex flex-col items-start gap-2 rounded-xl border p-3 text-left transition-all duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--focus-ring)]",
                    active
                      ? "border-accent bg-accent-subtle shadow-panel"
                      : "border-subtle bg-surface-subtle/60 hover:border-default hover:bg-surface-hover"
                  )}
                >
                  <div className="flex w-full items-center justify-between">
                    <span
                      className="grid h-7 w-7 place-items-center rounded-full border border-black/10 shadow-sm"
                      style={{ backgroundColor: swatch }}
                      aria-hidden="true"
                    >
                      {active ? <Check className="h-3.5 w-3.5 text-white drop-shadow-sm" /> : null}
                    </span>
                    {active ? <Sparkles className="h-3.5 w-3.5 text-content-accent" aria-hidden="true" /> : null}
                  </div>
                  <div className="min-w-0">
                    <p className="truncate text-xs font-semibold text-content-primary">{accent.label}</p>
                    <p className="truncate text-[11px] text-content-muted">{accent.tagline}</p>
                  </div>
                </button>
              );
            })}
          </div>
        </div>

        <SettingsRow
          align="start"
          title="Corner geometry"
          description="Adjust border roundness across cards, controls, inputs, and badges."
        >
          <div className="grid grid-cols-3 gap-2" role="radiogroup" aria-label="Corner geometry">
            {INTERFACE_RADIUS_OPTIONS.map((item) => {
              const active = appearance.interfaceRadius === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  role="radio"
                  aria-checked={active}
                  onClick={() => onUpdate({ interfaceRadius: item.id })}
                  className={cn(
                    "flex flex-col items-center gap-1.5 rounded-lg border px-3 py-2.5 text-center transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--focus-ring)]",
                    active
                      ? "border-accent bg-accent-subtle text-content-primary"
                      : "border-subtle bg-surface-subtle text-content-secondary hover:border-default hover:bg-surface-hover"
                  )}
                >
                  <span
                    className={cn("h-5 w-7 border-2 border-current/80", item.previewClass)}
                    aria-hidden="true"
                  />
                  <span className="text-xs font-medium">{item.label}</span>
                </button>
              );
            })}
          </div>
        </SettingsRow>
      </SettingsSection>

      <SettingsSection
        icon={<Type className="h-4 w-4" />}
        title="Typography & Reading Comfort"
        description="Shape global type scale, article column measure, and paragraph breathing room."
      >
        <SettingsRow title="Text size" description="Scales interface body copy and article reading size.">
          <SegmentedControl
            ariaLabel="Text size"
            layoutGroupId="settings-font-size"
            value={appearance.fontSize}
            onChange={(fontSize) => onUpdate({ fontSize })}
            options={[
              { value: "small", label: "Small" },
              { value: "medium", label: "Medium" },
              { value: "large", label: "Large" },
              { value: "extra-large", label: "XL" }
            ]}
          />
        </SettingsRow>

        <SettingsRow title="Reading width" description="Control maximum horizontal column width for feeds and articles.">
          <SegmentedControl
            ariaLabel="Reading width"
            layoutGroupId="settings-reading-width"
            value={appearance.readingWidth}
            onChange={(readingWidth) => onUpdate({ readingWidth })}
            options={[
              { value: "narrow", label: "Narrow" },
              { value: "comfortable", label: "Balanced" },
              { value: "wide", label: "Wide" }
            ]}
          />
        </SettingsRow>

        <SettingsRow title="Line spacing" description="Fine-tune vertical rhythm between lines inside reading prose.">
          <div className="flex items-center gap-2.5">
            <button
              type="button"
              aria-label="Decrease line spacing"
              onClick={() => stepLineSpacing(-0.1)}
              className="grid h-8 w-8 place-items-center rounded-md border border-subtle bg-surface-subtle text-content-secondary transition-colors hover:border-default hover:text-content-primary"
            >
              <Minus className="h-3.5 w-3.5" />
            </button>
            <input
              type="range"
              aria-label="Line spacing slider"
              min={1.4}
              max={2.2}
              step={0.1}
              value={appearance.lineSpacing}
              onChange={(event) => onUpdate({ lineSpacing: Number(event.target.value) })}
              className="w-28 accent-[var(--accent-primary)] sm:w-36"
            />
            <button
              type="button"
              aria-label="Increase line spacing"
              onClick={() => stepLineSpacing(0.1)}
              className="grid h-8 w-8 place-items-center rounded-md border border-subtle bg-surface-subtle text-content-secondary transition-colors hover:border-default hover:text-content-primary"
            >
              <Plus className="h-3.5 w-3.5" />
            </button>
            <span className="min-w-[3.1rem] rounded-md border border-subtle bg-surface-subtle px-2 py-1 text-center text-xs font-semibold tabular-nums text-content-primary">
              {appearance.lineSpacing.toFixed(1)}x
            </span>
          </div>
        </SettingsRow>
      </SettingsSection>

      <SettingsSection
        icon={<LayoutGrid className="h-4 w-4" />}
        title="Workspace Density & Accessibility"
        description="Control spacing cadence, distraction-free writing, motion sensitivity, and high-contrast edges."
      >
        <SettingsRow title="Compact layout" description="Tighter card spacing and minimal elevation across pages.">
          <SettingsToggle
            label="Compact layout"
            checked={appearance.compactLayout}
            onChange={(compactLayout) => onUpdate({ compactLayout })}
          />
        </SettingsRow>
        <SettingsRow title="Focus writing mode" description="Hide navigation chrome on wide screens for calm writing.">
          <SettingsToggle
            label="Focus writing mode"
            checked={appearance.focusWritingMode}
            onChange={(focusWritingMode) => onUpdate({ focusWritingMode })}
          />
        </SettingsRow>
        <SettingsRow title="Reduce motion" description="Minimize spring animations, route glides, and transitions.">
          <SettingsToggle
            label="Reduce motion"
            checked={appearance.reduceMotion}
            onChange={(reduceMotion) => onUpdate({ reduceMotion })}
          />
        </SettingsRow>
        <SettingsRow
          title="High contrast"
          description="Use pure black/white surfaces and crisp high-contrast borders."
        >
          <SettingsToggle
            label="High contrast"
            checked={appearance.highContrast}
            onChange={(highContrast) => onUpdate({ highContrast })}
          />
        </SettingsRow>
      </SettingsSection>

      <SettingsSection
        icon={<Eye className="h-4 w-4" />}
        title="Feed & Card Details"
        description="Choose which metrics and author details appear on article rows and cards."
      >
        <SettingsRow title="Show reading time" description="Display estimated minutes to read next to article dates.">
          <SettingsToggle
            label="Show reading time"
            checked={appearance.showReadingTime}
            onChange={(showReadingTime) => onUpdate({ showReadingTime })}
          />
        </SettingsRow>
        <SettingsRow title="Show view counts" description="Display view totals where metrics are shown.">
          <SettingsToggle
            label="Show view counts"
            checked={appearance.showViewCounts}
            onChange={(showViewCounts) => onUpdate({ showViewCounts })}
          />
        </SettingsRow>
        <SettingsRow title="Show like counts" description="Display applause/like counters in feeds and article cards.">
          <SettingsToggle
            label="Show like counts"
            checked={appearance.showLikeCounts}
            onChange={(showLikeCounts) => onUpdate({ showLikeCounts })}
          />
        </SettingsRow>
        <SettingsRow title="Show author stats" description="Display writer follower and publication stats where available.">
          <SettingsToggle
            label="Show author stats"
            checked={appearance.showAuthorStats}
            onChange={(showAuthorStats) => onUpdate({ showAuthorStats })}
          />
        </SettingsRow>
      </SettingsSection>

      <SettingsSection
        icon={<SlidersHorizontal className="h-4 w-4" />}
        title="Language, Auto-Save & Defaults"
        description="Locale preferences, draft preservation cadence, and one-click reset."
      >
        <SettingsRow
          title="Interface language"
          description="Sets document language attribute and available localized copy."
        >
          <div className="flex items-center gap-2">
            <Globe className="h-4 w-4 text-content-muted" aria-hidden="true" />
            <SelectControl
              ariaLabel="Interface language"
              value={appearance.language}
              onChange={(language) => onUpdate({ language })}
              options={[
                { value: "en", label: "English" },
                { value: "hi", label: "हिन्दी (Hindi)" }
              ]}
            />
          </div>
        </SettingsRow>
        <SettingsRow title="Draft auto-save" description="Frequency for automatic draft saves while composing.">
          <SelectControl
            ariaLabel="Draft auto-save interval"
            value={appearance.autoSaveInterval}
            onChange={(autoSaveInterval) => onUpdate({ autoSaveInterval })}
            options={[
              { value: "30s", label: "Every 30 seconds" },
              { value: "1m", label: "Every 1 minute" },
              { value: "5m", label: "Every 5 minutes" },
              { value: "disabled", label: "Disabled" }
            ]}
          />
        </SettingsRow>
        <SettingsRow
          title="Reset appearance"
          description="Restore default theme, palette, accent, typography, and card visibility preferences."
        >
          <Button type="button" variant="secondary" size="sm" loading={resetting} onClick={onRequestReset}>
            <RotateCcw className="h-3.5 w-3.5" />
            Reset to defaults
          </Button>
        </SettingsRow>
      </SettingsSection>

      <div className="flex items-center gap-2 rounded-lg border border-subtle bg-surface-subtle/60 px-4 py-3 text-xs text-content-muted">
        <Shapes className="h-4 w-4 shrink-0 text-content-accent" aria-hidden="true" />
        <span>
          Every visual change updates CSS design tokens immediately across Today, Read, Library, Learn, Studio, and Settings.
        </span>
      </div>
    </div>
  );
});

AppearanceCustomizer.displayName = "AppearanceCustomizer";
