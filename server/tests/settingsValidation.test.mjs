import assert from "node:assert/strict";
import test from "node:test";
import { appearanceSettingsSchema } from "../src/validations/settings.validation.ts";

test("appearanceSettingsSchema accepts global surfacePalette, accentColor, and interfaceRadius", () => {
  const parsed = appearanceSettingsSchema.safeParse({
    body: {
      theme: "dark",
      surfacePalette: "slate",
      accentColor: "violet",
      interfaceRadius: "soft",
      fontSize: "large",
      readingWidth: "wide",
      lineSpacing: 1.8,
      compactLayout: true,
      reduceMotion: false,
      highContrast: false,
      showReadingTime: true,
      showViewCounts: true,
      showLikeCounts: false,
      showAuthorStats: true,
      language: "hi",
      autoSaveInterval: "30s",
      focusWritingMode: true
    }
  });

  assert.equal(parsed.success, true);
  if (parsed.success) {
    assert.equal(parsed.data.body.surfacePalette, "slate");
    assert.equal(parsed.data.body.accentColor, "violet");
    assert.equal(parsed.data.body.interfaceRadius, "soft");
  }
});

test("appearanceSettingsSchema rejects unknown fields and invalid palette/accent values", () => {
  const unknownKey = appearanceSettingsSchema.safeParse({
    body: {
      theme: "dark",
      unsupportedKey: "value"
    }
  });
  assert.equal(unknownKey.success, false);

  const badAccent = appearanceSettingsSchema.safeParse({
    body: {
      accentColor: "neon-pink"
    }
  });
  assert.equal(badAccent.success, false);
});
