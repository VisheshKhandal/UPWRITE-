import test from "node:test";
import assert from "node:assert/strict";
import { calculateSm2Review, formatIntervalLabel } from "../src/features/flashcards/spacedRepetition.ts";

const NOW = Date.UTC(2026, 6, 1, 12, 0, 0);
const DAY_MS = 24 * 60 * 60 * 1000;

test("SM-2 Good ratings expand intervals across consecutive repetitions (1d -> 6d -> round(6 * EF))", () => {
  const step1 = calculateSm2Review({ interval: 1, easeFactor: 2.5, repetitions: 0, lapses: 0 }, "good", NOW);
  assert.equal(step1.interval, 1);
  assert.equal(step1.repetitions, 1);
  assert.equal(step1.lapses, 0);
  assert.equal(step1.easeFactor, 2.5);
  assert.equal(step1.difficulty, "medium");
  assert.equal(step1.dueAt, new Date(NOW + 1 * DAY_MS).toISOString());

  const step2 = calculateSm2Review(step1, "good", NOW);
  assert.equal(step2.interval, 6);
  assert.equal(step2.repetitions, 2);

  const step3 = calculateSm2Review(step2, "good", NOW);
  assert.equal(step3.interval, 15);
  assert.equal(step3.repetitions, 3);
});

test("SM-2 Again resets repetition streak, increments lapses, and clamps easeFactor at 1.3", () => {
  const afterAgain = calculateSm2Review({ interval: 15, easeFactor: 2.5, repetitions: 4, lapses: 1 }, "again", NOW);
  assert.equal(afterAgain.interval, 1);
  assert.equal(afterAgain.repetitions, 0);
  assert.equal(afterAgain.lapses, 2);
  assert.equal(afterAgain.difficulty, "hard");
  assert.ok(afterAgain.easeFactor < 2.5);

  const clamped = calculateSm2Review({ interval: 6, easeFactor: 1.32, repetitions: 2, lapses: 0 }, "again", NOW);
  assert.equal(clamped.easeFactor, 1.3);
});

test("SM-2 Hard and Easy adjust intervals proportionally without resetting streak", () => {
  const hardFirst = calculateSm2Review({ interval: 1, easeFactor: 2.5, repetitions: 1, lapses: 0 }, "hard", NOW);
  assert.equal(hardFirst.interval, 3);
  assert.equal(hardFirst.repetitions, 2);
  assert.equal(hardFirst.difficulty, "hard");

  const goodLater = calculateSm2Review({ interval: 10, easeFactor: 2.5, repetitions: 3, lapses: 0 }, "good", NOW);
  const easyLater = calculateSm2Review({ interval: 10, easeFactor: 2.5, repetitions: 3, lapses: 0 }, "easy", NOW);
  assert.ok(easyLater.interval > goodLater.interval);
  assert.ok(easyLater.easeFactor > 2.5);
  assert.equal(easyLater.difficulty, "easy");
});

test("formatIntervalLabel renders concise days, weeks, months, and years", () => {
  assert.equal(formatIntervalLabel(1), "1d");
  assert.equal(formatIntervalLabel(6), "6d");
  assert.equal(formatIntervalLabel(14), "2w");
  assert.equal(formatIntervalLabel(60), "2mo");
  assert.equal(formatIntervalLabel(365), "1y");
  assert.equal(formatIntervalLabel(548), "1.5y");
});
