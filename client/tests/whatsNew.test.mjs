import assert from "node:assert/strict";
import test from "node:test";
import {
  BEAT_FOUR_AUTO_DEMO_PRESET,
  BEAT_ONE_PALETTE_SEQUENCE,
  getWhatsNewStorageKey,
  hasSeenWhatsNew,
  isRecordingWhatsNewSearch,
  markWhatsNewSeen,
  RELEASE_UPDATE_CARDS,
  shouldAutoOpenWhatsNew,
  UPWRITE_RELEASE_VERSION,
  WHATS_NEW_TIMING
} from "../src/features/whatsNew/releaseUpdates.ts";

function createMemoryStorage() {
  const map = new Map();
  return {
    getItem(key) {
      return map.has(key) ? map.get(key) : null;
    },
    setItem(key, value) {
      map.set(key, String(value));
    }
  };
}

const countWords = (text) => text.trim().split(/\s+/).filter(Boolean).length;

test("RELEASE_UPDATE_CARDS provides 4 concise beats matching word budgets and valid routes", () => {
  assert.equal(RELEASE_UPDATE_CARDS.length, 4);
  for (const card of RELEASE_UPDATE_CARDS) {
    assert.ok(card.id.length > 0);
    assert.ok(card.eyebrow.length > 0);
    const titleWords = countWords(card.title);
    const descWords = countWords(card.description);
    assert.ok(titleWords >= 6 && titleWords <= 8, `Expected 6-8 words for title "${card.title}", got ${titleWords}`);
    assert.ok(descWords >= 12 && descWords <= 15, `Expected 12-15 words for description "${card.description}", got ${descWords}`);
    assert.ok(card.ctaLabel.length > 0);
    assert.ok(card.ctaTo.startsWith("/"));
  }
  assert.ok(RELEASE_UPDATE_CARDS[0].founderNote && RELEASE_UPDATE_CARDS[0].founderNote.length > 0);
});

test("recording timing totals 16.8s and palette sequences cover all four Upwrite palettes", () => {
  const calculatedRecordingTotal =
    WHATS_NEW_TIMING.recordingEntranceMs +
    RELEASE_UPDATE_CARDS.length * WHATS_NEW_TIMING.recordingBeatMs +
    WHATS_NEW_TIMING.recordingExitMs;
  assert.equal(calculatedRecordingTotal, 16800);
  assert.equal(WHATS_NEW_TIMING.recordingTotalMs, 16800);
  assert.equal(WHATS_NEW_TIMING.interactiveBeatMs, 4500);

  assert.deepEqual(
    BEAT_ONE_PALETTE_SEQUENCE.map((p) => p.surfacePalette),
    ["charcoal", "obsidian", "slate", "paper"]
  );
  assert.equal(BEAT_FOUR_AUTO_DEMO_PRESET.surfacePalette, "slate");
});

test("isRecordingWhatsNewSearch detects recording query flag accurately", () => {
  assert.equal(isRecordingWhatsNewSearch("?whatsNew=recording"), true);
  assert.equal(isRecordingWhatsNewSearch("foo=1&whatsNew=recording"), true);
  assert.equal(isRecordingWhatsNewSearch("?whatsNew=1"), false);
  assert.equal(isRecordingWhatsNewSearch(""), false);
});

test("hasSeenWhatsNew and markWhatsNewSeen scope by user and release version", () => {
  const storage = createMemoryStorage();
  assert.equal(getWhatsNewStorageKey(null), "upwrite-whats-new-seen:guest");
  assert.equal(getWhatsNewStorageKey("user_123"), "upwrite-whats-new-seen:user_123");

  assert.equal(hasSeenWhatsNew(UPWRITE_RELEASE_VERSION, "user_123", storage), false);
  markWhatsNewSeen(UPWRITE_RELEASE_VERSION, "user_123", storage);
  assert.equal(hasSeenWhatsNew(UPWRITE_RELEASE_VERSION, "user_123", storage), true);
  assert.equal(hasSeenWhatsNew(UPWRITE_RELEASE_VERSION, "user_456", storage), false);
  assert.equal(hasSeenWhatsNew("2027.01.0", "user_123", storage), false);
});

test("shouldAutoOpenWhatsNew excludes recording mode, intro pending, and editor/reader routes", () => {
  assert.equal(
    shouldAutoOpenWhatsNew({
      pathname: "/",
      authInitialized: true,
      isIntroPending: false,
      hasSeen: false,
      isRecordingMode: false
    }),
    true
  );
  assert.equal(
    shouldAutoOpenWhatsNew({
      pathname: "/",
      authInitialized: true,
      isIntroPending: false,
      hasSeen: false,
      isRecordingMode: true
    }),
    false
  );
  assert.equal(
    shouldAutoOpenWhatsNew({
      pathname: "/today/",
      authInitialized: true,
      isIntroPending: false,
      hasSeen: false
    }),
    true
  );
  assert.equal(
    shouldAutoOpenWhatsNew({
      pathname: "/read",
      authInitialized: true,
      isIntroPending: false,
      hasSeen: false
    }),
    true
  );
  assert.equal(
    shouldAutoOpenWhatsNew({
      pathname: "/",
      authInitialized: false,
      isIntroPending: false,
      hasSeen: false
    }),
    false
  );
  assert.equal(
    shouldAutoOpenWhatsNew({
      pathname: "/",
      authInitialized: true,
      isIntroPending: true,
      hasSeen: false
    }),
    false
  );
  assert.equal(
    shouldAutoOpenWhatsNew({
      pathname: "/",
      authInitialized: true,
      isIntroPending: false,
      hasSeen: true
    }),
    false
  );
  assert.equal(
    shouldAutoOpenWhatsNew({
      pathname: "/write",
      authInitialized: true,
      isIntroPending: false,
      hasSeen: false
    }),
    false
  );
  assert.equal(
    shouldAutoOpenWhatsNew({
      pathname: "/articles/ada/test",
      authInitialized: true,
      isIntroPending: false,
      hasSeen: false
    }),
    false
  );
});
