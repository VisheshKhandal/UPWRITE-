import assert from "node:assert/strict";
import test from "node:test";
import {
  ACCENT_COLOR_OPTIONS,
  APPEARANCE_DEFAULTS,
  applyAppearanceToDocument,
  getBrowserThemeColor,
  INTERFACE_RADIUS_OPTIONS,
  resolveEffectiveAppearance,
  SURFACE_PALETTE_OPTIONS
} from "../src/utils/appearance.ts";

test("resolveEffectiveAppearance merges defaults, clamps lineSpacing, and preserves customizations", () => {
  const defaults = resolveEffectiveAppearance(null);
  assert.deepEqual(defaults, APPEARANCE_DEFAULTS);

  const customized = resolveEffectiveAppearance({
    theme: "dark",
    surfacePalette: "slate",
    accentColor: "violet",
    interfaceRadius: "soft",
    lineSpacing: 2.8,
    compactLayout: true
  });

  assert.equal(customized.surfacePalette, "slate");
  assert.equal(customized.accentColor, "violet");
  assert.equal(customized.interfaceRadius, "soft");
  assert.equal(customized.lineSpacing, 2.2);
  assert.equal(customized.compactLayout, true);
});

test("applyAppearanceToDocument writes all global CSS dataset attributes and reading line-height", () => {
  const properties = new Map();
  const mockRoot = {
    dataset: {},
    lang: "en",
    style: {
      setProperty(name, value) {
        properties.set(name, value);
      }
    }
  };

  applyAppearanceToDocument(
    {
      surfacePalette: "paper",
      accentColor: "amber",
      interfaceRadius: "crisp",
      fontSize: "large",
      readingWidth: "wide",
      lineSpacing: 1.9,
      highContrast: true,
      compactLayout: true,
      focusWritingMode: true,
      showReadingTime: false,
      showViewCounts: false,
      showLikeCounts: true,
      showAuthorStats: false,
      language: "hi"
    },
    mockRoot
  );

  assert.equal(mockRoot.dataset.surfacePalette, "paper");
  assert.equal(mockRoot.dataset.accent, "amber");
  assert.equal(mockRoot.dataset.radius, "crisp");
  assert.equal(mockRoot.dataset.fontSize, "large");
  assert.equal(mockRoot.dataset.readingWidth, "wide");
  assert.equal(mockRoot.dataset.contrast, "high");
  assert.equal(mockRoot.dataset.layoutDensity, "compact");
  assert.equal(mockRoot.dataset.focusWriting, "true");
  assert.equal(mockRoot.dataset.showReadingTime, "false");
  assert.equal(mockRoot.dataset.showViewCounts, "false");
  assert.equal(mockRoot.dataset.showLikeCounts, "true");
  assert.equal(mockRoot.dataset.showAuthorStats, "false");
  assert.equal(mockRoot.lang, "hi");
  assert.equal(properties.get("--reading-line-height"), "1.9");
});

test("palette, accent, and corner options provide complete browser theme metadata", () => {
  assert.equal(SURFACE_PALETTE_OPTIONS.length, 4);
  assert.equal(ACCENT_COLOR_OPTIONS.length, 5);
  assert.equal(INTERFACE_RADIUS_OPTIONS.length, 3);
  assert.equal(getBrowserThemeColor("light", "paper"), "#faf6ef");
  assert.equal(getBrowserThemeColor("dark", "slate"), "#0b111b");
});
