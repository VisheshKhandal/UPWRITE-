import type { AccentColor, SurfacePalette } from "../../types/models";

export const UPWRITE_RELEASE_VERSION = "2026.12.1";
export const WHATS_NEW_STORAGE_KEY_PREFIX = "upwrite-whats-new-seen";

export type ReleaseCardId = "reading-pulse" | "synthesis" | "reader-learn" | "portfolio-pwa";

export interface ReleaseUpdateCard {
  id: ReleaseCardId;
  eyebrow: string;
  title: string;
  description: string;
  founderNote?: string;
  ctaLabel: string;
  ctaTo: string;
}

export const WHATS_NEW_TIMING = {
  fastSec: 0.15,
  mediumSec: 0.3,
  slowSec: 0.6,
  staggerSec: 0.05,
  paletteCrossfadeSec: 0.4,
  interactiveBeatMs: 4500,
  resumeAfterInteractionMs: 3000,
  recordingBeatMs: 4000,
  recordingEntranceMs: 400,
  recordingExitMs: 400,
  recordingCardExitMs: 220,
  recordingBackdropExitMs: 180,
  recordingTotalMs: 16800,
  quickDismissMs: 150
} as const;

export interface PalettePresetStep {
  surfacePalette: SurfacePalette;
  accentColor: AccentColor;
  label: string;
}

export const BEAT_ONE_PALETTE_SEQUENCE: readonly PalettePresetStep[] = [
  { surfacePalette: "charcoal", accentColor: "mint", label: "Botanical Charcoal" },
  { surfacePalette: "obsidian", accentColor: "sky", label: "Pure Obsidian" },
  { surfacePalette: "slate", accentColor: "violet", label: "Midnight Slate" },
  { surfacePalette: "paper", accentColor: "amber", label: "Warm Editorial" }
] as const;

export const BEAT_FOUR_AUTO_DEMO_PRESET: PalettePresetStep = {
  surfacePalette: "slate",
  accentColor: "sky",
  label: "Midnight Slate"
};

export const RELEASE_UPDATE_CARDS: readonly ReleaseUpdateCard[] = [
  {
    id: "reading-pulse",
    eyebrow: "Today · Reading, in rhythm",
    title: "A better place to pick up your reading day",
    description:
      "Reading Pulse, Continue Reading, and a featured edition bring your next good read into focus.",
    ctaLabel: "Open Today",
    ctaTo: "/today"
  },
  {
    id: "synthesis",
    eyebrow: "New · Synthesis + AI",
    title: "Turn scattered highlights into grounded, cited synthesis",
    description:
      "Combine highlights and margin notes with AI to draft clear insights backed by sources.",
    ctaLabel: "Try Synthesis",
    ctaTo: "/synthesis"
  },
  {
    id: "reader-learn",
    eyebrow: "Learning Loop · Learn & Logs",
    title: "Remember what you read and prove it",
    description:
      "Highlight key passages, link sources in Learning Logs, and reinforce ideas with spaced recall.",
    ctaLabel: "Open Learn",
    ctaTo: "/learn"
  },
  {
    id: "portfolio-pwa",
    eyebrow: "Profile · Studio · App",
    title: "Make Upwrite yours and share your work",
    description:
      "Switch palettes live, curate your Knowledge Portfolio, and install Upwrite as an app.",
    ctaLabel: "Customize theme",
    ctaTo: "/settings/profile?tab=appearance"
  }
] as const;

export const getWhatsNewStorageKey = (userId?: string | null): string => {
  const scope = userId && userId.trim() ? userId.trim() : "guest";
  return `${WHATS_NEW_STORAGE_KEY_PREFIX}:${scope}`;
};

export function hasSeenWhatsNew(
  version: string = UPWRITE_RELEASE_VERSION,
  userId?: string | null,
  storage?: Pick<Storage, "getItem"> | null
): boolean {
  const store =
    storage ?? (typeof window !== "undefined" ? window.localStorage : null);
  if (!store) return false;
  try {
    return store.getItem(getWhatsNewStorageKey(userId)) === version;
  } catch {
    return false;
  }
}

export function markWhatsNewSeen(
  version: string = UPWRITE_RELEASE_VERSION,
  userId?: string | null,
  storage?: Pick<Storage, "setItem"> | null
): void {
  const store =
    storage ?? (typeof window !== "undefined" ? window.localStorage : null);
  if (!store) return;
  try {
    store.setItem(getWhatsNewStorageKey(userId), version);
  } catch {
    // Ignore storage quota or private-mode restrictions
  }
}

export function isRecordingWhatsNewSearch(search: string): boolean {
  if (!search) return false;
  const params = new URLSearchParams(search.startsWith("?") ? search : `?${search}`);
  return params.get("whatsNew") === "recording";
}

export function shouldAutoOpenWhatsNew(options: {
  pathname: string;
  authInitialized: boolean;
  isIntroPending: boolean;
  hasSeen: boolean;
  isRecordingMode?: boolean;
}): boolean {
  if (options.isRecordingMode) return false;
  if (!options.authInitialized || options.isIntroPending || options.hasSeen) {
    return false;
  }
  const normalized = options.pathname.replace(/\/+$/, "") || "/";
  return normalized === "/" || normalized === "/today" || normalized === "/read";
}
