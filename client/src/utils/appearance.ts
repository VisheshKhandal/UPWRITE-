import type {
  AccentColor,
  AppearanceSettings,
  InterfaceRadius,
  SurfacePalette
} from "../types/models";

export interface SurfacePaletteOption {
  id: SurfacePalette;
  label: string;
  tagline: string;
  light: { canvas: string; surface: string; subtle: string; border: string };
  dark: { canvas: string; surface: string; subtle: string; border: string };
}

export interface AccentColorOption {
  id: AccentColor;
  label: string;
  tagline: string;
  lightHex: string;
  darkHex: string;
}

export interface InterfaceRadiusOption {
  id: InterfaceRadius;
  label: string;
  tagline: string;
  previewClass: string;
}

export const APPEARANCE_DEFAULTS: Required<AppearanceSettings> = {
  theme: "system",
  surfacePalette: "charcoal",
  accentColor: "mint",
  interfaceRadius: "balanced",
  lineSpacing: 1.7,
  fontSize: "medium",
  readingWidth: "comfortable",
  reduceMotion: false,
  highContrast: false,
  compactLayout: false,
  showReadingTime: true,
  showViewCounts: true,
  showLikeCounts: true,
  showAuthorStats: true,
  language: "en",
  autoSaveInterval: "1m",
  focusWritingMode: false
};

export const SURFACE_PALETTE_OPTIONS: readonly SurfacePaletteOption[] = [
  {
    id: "charcoal",
    label: "Botanical Charcoal",
    tagline: "Signature forest-tinted editorial surfaces",
    light: { canvas: "#f6f7f6", surface: "#ffffff", subtle: "#eef1ef", border: "#dfe4e1" },
    dark: { canvas: "#0d0f0e", surface: "#141716", subtle: "#1a1e1d", border: "#2b3230" }
  },
  {
    id: "obsidian",
    label: "Pure Obsidian",
    tagline: "Neutral monochrome clarity with sharp contrast",
    light: { canvas: "#f8fafc", surface: "#ffffff", subtle: "#f1f5f9", border: "#e2e8f0" },
    dark: { canvas: "#09090b", surface: "#111114", subtle: "#18181b", border: "#27272a" }
  },
  {
    id: "slate",
    label: "Midnight Slate",
    tagline: "Cool deep-navy workspace for late sessions",
    light: { canvas: "#f3f6fb", surface: "#ffffff", subtle: "#e8eff8", border: "#d6e1ef" },
    dark: { canvas: "#0b111b", surface: "#111a28", subtle: "#162233", border: "#263750" }
  },
  {
    id: "paper",
    label: "Warm Editorial",
    tagline: "Gentle sepia paper in day, roasted espresso at night",
    light: { canvas: "#faf6ef", surface: "#fffdf8", subtle: "#f2ebe0", border: "#e4dacb" },
    dark: { canvas: "#13100d", surface: "#1b1713", subtle: "#221d18", border: "#342c24" }
  }
];

export const ACCENT_COLOR_OPTIONS: readonly AccentColorOption[] = [
  { id: "mint", label: "Botanical Mint", tagline: "Calm signature green", lightHex: "#246b53", darkHex: "#45b28d" },
  { id: "sky", label: "Cerulean Sky", tagline: "Crisp focus blue", lightHex: "#0369a1", darkHex: "#38bdf8" },
  { id: "violet", label: "Electric Violet", tagline: "Modern studio indigo", lightHex: "#6d28d9", darkHex: "#a78bfa" },
  { id: "amber", label: "Warm Amber", tagline: "Golden editorial warmth", lightHex: "#b45309", darkHex: "#f59e0b" },
  { id: "rose", label: "Editorial Rose", tagline: "Expressive coral rose", lightHex: "#be123c", darkHex: "#fb7185" }
];

export const INTERFACE_RADIUS_OPTIONS: readonly InterfaceRadiusOption[] = [
  { id: "crisp", label: "Crisp", tagline: "Architectural 4-6px corners", previewClass: "rounded-[4px]" },
  { id: "balanced", label: "Balanced", tagline: "Default 8-12px Upwrite geometry", previewClass: "rounded-[10px]" },
  { id: "soft", label: "Soft", tagline: "Friendly 14-20px pillow curves", previewClass: "rounded-[16px]" }
];

const APPEARANCE_CACHE_KEY = "upwrite-appearance-cache";
let transitionTimer: number | undefined;

export function resolveEffectiveAppearance(
  appearance?: Partial<AppearanceSettings> | null
): Required<AppearanceSettings> {
  return {
    ...APPEARANCE_DEFAULTS,
    ...(appearance ?? {}),
    surfacePalette: appearance?.surfacePalette ?? APPEARANCE_DEFAULTS.surfacePalette,
    accentColor: appearance?.accentColor ?? APPEARANCE_DEFAULTS.accentColor,
    interfaceRadius: appearance?.interfaceRadius ?? APPEARANCE_DEFAULTS.interfaceRadius,
    lineSpacing:
      typeof appearance?.lineSpacing === "number" && Number.isFinite(appearance.lineSpacing)
        ? Math.min(2.2, Math.max(1.4, appearance.lineSpacing))
        : APPEARANCE_DEFAULTS.lineSpacing
  };
}

export function getBrowserThemeColor(
  resolvedTheme: "light" | "dark",
  surfacePalette: SurfacePalette = "charcoal"
): string {
  const match = SURFACE_PALETTE_OPTIONS.find((item) => item.id === surfacePalette) ?? SURFACE_PALETTE_OPTIONS[0];
  return resolvedTheme === "dark" ? match.dark.canvas : match.light.canvas;
}

export function triggerThemeTransition(): void {
  if (typeof document === "undefined" || typeof window === "undefined") return;
  const root = document.documentElement;
  if (root.dataset.motion === "reduced") return;
  root.dataset.themeTransitioning = "true";
  if (transitionTimer) window.clearTimeout(transitionTimer);
  transitionTimer = window.setTimeout(() => {
    delete root.dataset.themeTransitioning;
  }, 420);
}

export function applyAppearanceToDocument(
  appearance?: Partial<AppearanceSettings> | null,
  root: HTMLElement | null = typeof document !== "undefined" ? document.documentElement : null
): Required<AppearanceSettings> {
  const effective = resolveEffectiveAppearance(appearance);
  if (!root) return effective;

  root.dataset.surfacePalette = effective.surfacePalette;
  root.dataset.accent = effective.accentColor;
  root.dataset.radius = effective.interfaceRadius;
  root.dataset.fontSize = effective.fontSize;
  root.dataset.readingWidth = effective.readingWidth;
  root.dataset.contrast = effective.highContrast ? "high" : "normal";
  root.dataset.layoutDensity = effective.compactLayout ? "compact" : "comfortable";
  root.dataset.focusWriting = effective.focusWritingMode ? "true" : "false";
  root.dataset.showReadingTime = String(effective.showReadingTime);
  root.dataset.showViewCounts = String(effective.showViewCounts);
  root.dataset.showLikeCounts = String(effective.showLikeCounts);
  root.dataset.showAuthorStats = String(effective.showAuthorStats);
  root.style.setProperty("--reading-line-height", String(effective.lineSpacing));
  root.lang = effective.language === "hi" ? "hi" : "en";

  return effective;
}

export function readCachedAppearance(userId?: string): Partial<AppearanceSettings> | null {
  if (typeof localStorage === "undefined") return null;
  try {
    const raw = localStorage.getItem(APPEARANCE_CACHE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as { userId?: string; settings?: Partial<AppearanceSettings> };
    if (!parsed?.settings) return null;
    if (userId && parsed.userId && parsed.userId !== userId) return null;
    return parsed.settings;
  } catch {
    return null;
  }
}

export function writeCachedAppearance(
  userId: string | undefined,
  settings: Partial<AppearanceSettings>
): void {
  if (typeof localStorage === "undefined") return;
  try {
    localStorage.setItem(APPEARANCE_CACHE_KEY, JSON.stringify({ userId: userId ?? "guest", settings }));
  } catch {
    // Ignore storage quota / privacy restrictions.
  }
}
