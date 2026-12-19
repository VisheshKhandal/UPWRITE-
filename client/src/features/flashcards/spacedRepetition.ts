export type ReviewRating = "again" | "hard" | "good" | "easy";

export interface Sm2CardState {
  interval?: number;
  easeFactor?: number;
  repetitions?: number;
  lapses?: number;
}

export interface Sm2ReviewPatch {
  dueAt: string;
  interval: number;
  easeFactor: number;
  repetitions: number;
  lapses: number;
  lastReviewedAt: string;
  difficulty: "easy" | "medium" | "hard";
}

const DAY_MS = 24 * 60 * 60 * 1000;
const MAX_INTERVAL_DAYS = 3650;

const RATING_QUALITY: Record<ReviewRating, number> = {
  again: 1,
  hard: 3,
  good: 4,
  easy: 5
};

const computeNextEaseFactor = (currentEase: number, quality: number) => {
  const delta = 0.1 - (5 - quality) * (0.08 + (5 - quality) * 0.02);
  const next = Math.min(5, Math.max(1.3, currentEase + delta));
  return Math.round(next * 100) / 100;
};

export function calculateSm2Review(
  card: Sm2CardState,
  rating: ReviewRating,
  nowMs: number = Date.now()
): Sm2ReviewPatch {
  const currentInterval = Math.max(1, card.interval ?? 1);
  const currentEase = Math.max(1.3, card.easeFactor ?? 2.5);
  const currentReps = Math.max(0, card.repetitions ?? 0);
  const currentLapses = Math.max(0, card.lapses ?? 0);

  const quality = RATING_QUALITY[rating];
  const easeFactor = computeNextEaseFactor(currentEase, quality);

  let interval: number;
  let repetitions: number;
  let lapses = currentLapses;

  if (quality < 3) {
    // Again: streak reset, lapse count +1, review next day (and re-queue in current session)
    repetitions = 0;
    lapses += 1;
    interval = 1;
  } else {
    repetitions = currentReps + 1;
    if (currentReps === 0) {
      interval = rating === "easy" ? 4 : 1;
    } else if (currentReps === 1) {
      interval = rating === "hard" ? 3 : rating === "easy" ? 10 : 6;
    } else {
      const goodInterval = Math.round(currentInterval * easeFactor);
      if (rating === "hard") {
        interval = Math.max(currentInterval + 1, Math.round(currentInterval * 1.2));
      } else if (rating === "easy") {
        interval = Math.max(Math.round(currentInterval * easeFactor * 1.3), goodInterval + 1);
      } else {
        interval = Math.max(currentInterval + 1, goodInterval);
      }
    }
  }

  interval = Math.min(MAX_INTERVAL_DAYS, Math.max(1, interval));
  const difficulty: Sm2ReviewPatch["difficulty"] =
    rating === "again" || rating === "hard" ? "hard" : rating === "easy" ? "easy" : "medium";

  return {
    dueAt: new Date(nowMs + interval * DAY_MS).toISOString(),
    interval,
    easeFactor,
    repetitions,
    lapses,
    lastReviewedAt: new Date(nowMs).toISOString(),
    difficulty
  };
}

export function formatIntervalLabel(days: number): string {
  if (days < 7) return `${days}d`;
  if (days < 30) return `${Math.round(days / 7)}w`;
  if (days < 365) return `${Math.round(days / 30)}mo`;
  return `${(days / 365).toFixed(1).replace(/\.0$/, "")}y`;
}