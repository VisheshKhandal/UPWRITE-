import { motion } from "framer-motion";
import { useRef } from "react";
import type { SynthesisSummaryItem } from "../../features/synthesis/synthesis.types";
import { useStickyRailTop } from "../../hooks/useStickyRailTop";
import { MOTION_DURATION, MOTION_EASE, useReducedMotionPreference } from "../../motion/system";
import type { Article, Tag } from "../../types/models";
import { ContinueReadingModule } from "./ContinueReadingModule";
import { DraftModule } from "./DraftModule";
import { LearningPulseModule } from "./LearningPulseModule";
import { ReadingQueueModule } from "./ReadingQueueModule";
import { TrendingTopicsModule } from "./TrendingTopicsModule";
import type { EligibleContinueReadingItem, EligibleDraftSummary } from "./todayUtils";

export interface PersonalWorkspaceProps {
  continueReadingItem: EligibleContinueReadingItem | null;
  latestDraft: EligibleDraftSummary | null;
  activeSynthesis?: SynthesisSummaryItem | null;
  dueCardsCount: number;
  totalCardsCount: number;
  highlightsCount: number;
  savedCount: number;
  learningLoading: boolean;
  readingQueueArticles: Article[];
  readingQueueMode: "queue" | "top";
  readingQueueLoading: boolean;
  trendingTags: Tag[];
  fallbackTagNames: string[];
  tagsLoading: boolean;
  isAuthenticated: boolean;
  progressLoading: boolean;
  progressError: boolean;
  onRetryProgress: () => void;
  draftsLoading: boolean;
  draftsError: boolean;
  onRetryDrafts: () => void;
  onRequireAuth: (targetPath: string, message: string) => void;
}

const STICKY_TOP_PX = 80;
const STICKY_BOTTOM_GAP_PX = 20;

export const PersonalRail = ({
  continueReadingItem,
  latestDraft,
  activeSynthesis,
  dueCardsCount,
  totalCardsCount,
  highlightsCount,
  savedCount,
  learningLoading,
  readingQueueArticles,
  readingQueueMode,
  readingQueueLoading,
  trendingTags,
  fallbackTagNames,
  tagsLoading,
  isAuthenticated,
  progressLoading,
  progressError,
  onRetryProgress,
  draftsLoading,
  draftsError,
  onRetryDrafts,
  onRequireAuth
}: PersonalWorkspaceProps) => {
  const reducedMotion = useReducedMotionPreference();
  const asideRef = useRef<HTMLElement | null>(null);
  const stickyTop = useStickyRailTop(asideRef, {
    stickyTopPx: STICKY_TOP_PX,
    bottomGapPx: STICKY_BOTTOM_GAP_PX
  });

  const itemMotion = (index: number) =>
    reducedMotion
      ? {}
      : {
          initial: { opacity: 0, y: 8 },
          animate: { opacity: 1, y: 0 },
          transition: {
            duration: MOTION_DURATION.reveal,
            delay: index * 0.04,
            ease: MOTION_EASE
          }
        };

  return (
    <aside
      ref={asideRef}
      aria-label="Personal workspace"
      style={{ top: `${stickyTop}px` }}
      className="w-[19.5rem] xl:w-[21rem] shrink-0 space-y-3 min-[1160px]:sticky min-[1160px]:self-start"
    >
      <motion.div {...itemMotion(0)}>
        <ContinueReadingModule
          item={continueReadingItem}
          isAuthenticated={isAuthenticated}
          isLoading={progressLoading}
          isError={progressError}
          onRetry={onRetryProgress}
          onRequireAuth={() => onRequireAuth("/", "Sign in to track your reading progress.")}
        />
      </motion.div>

      <motion.div {...itemMotion(1)}>
        <LearningPulseModule
          isAuthenticated={isAuthenticated}
          dueCardsCount={dueCardsCount}
          totalCardsCount={totalCardsCount}
          highlightsCount={highlightsCount}
          savedCount={savedCount}
          isLoading={learningLoading}
          onRequireAuth={onRequireAuth}
        />
      </motion.div>

      <motion.div {...itemMotion(2)}>
        <DraftModule
          draft={latestDraft}
          activeSynthesis={activeSynthesis}
          isAuthenticated={isAuthenticated}
          isLoading={draftsLoading}
          isError={draftsError}
          onRetry={onRetryDrafts}
          onRequireAuth={onRequireAuth}
        />
      </motion.div>

      <motion.div {...itemMotion(3)}>
        <ReadingQueueModule
          title={readingQueueMode === "queue" ? "Saved queue" : "Top reads"}
          mode={readingQueueMode}
          articles={readingQueueArticles}
          isLoading={readingQueueLoading}
        />
      </motion.div>

      <motion.div {...itemMotion(4)}>
        <TrendingTopicsModule
          tags={trendingTags}
          fallbackTagNames={fallbackTagNames}
          isLoading={tagsLoading}
        />
      </motion.div>
    </aside>
  );
};

export const CompactContinueReadingStrip = ({
  continueReadingItem,
  isAuthenticated,
  progressLoading,
  progressError,
  onRetryProgress,
  onRequireAuth
}: PersonalWorkspaceProps) => {
  return (
    <section aria-label="Continue reading shortcut">
      <ContinueReadingModule
        item={continueReadingItem}
        isAuthenticated={isAuthenticated}
        isLoading={progressLoading}
        isError={progressError}
        onRetry={onRetryProgress}
        onRequireAuth={() => onRequireAuth("/", "Sign in to track your reading progress.")}
        compact
      />
    </section>
  );
};

export const CompactWorkspaceFooter = ({
  latestDraft,
  activeSynthesis,
  dueCardsCount,
  totalCardsCount,
  highlightsCount,
  savedCount,
  learningLoading,
  readingQueueArticles,
  readingQueueMode,
  readingQueueLoading,
  trendingTags,
  fallbackTagNames,
  tagsLoading,
  isAuthenticated,
  draftsLoading,
  draftsError,
  onRetryDrafts,
  onRequireAuth
}: PersonalWorkspaceProps) => {
  return (
    <section aria-label="Today workspace and discovery" className="space-y-4 pt-3">
      <div className="grid gap-4 sm:grid-cols-2">
        <LearningPulseModule
          isAuthenticated={isAuthenticated}
          dueCardsCount={dueCardsCount}
          totalCardsCount={totalCardsCount}
          highlightsCount={highlightsCount}
          savedCount={savedCount}
          isLoading={learningLoading}
          onRequireAuth={onRequireAuth}
        />

        <DraftModule
          draft={latestDraft}
          activeSynthesis={activeSynthesis}
          isAuthenticated={isAuthenticated}
          isLoading={draftsLoading}
          isError={draftsError}
          onRetry={onRetryDrafts}
          onRequireAuth={onRequireAuth}
        />

        <ReadingQueueModule
          title={readingQueueMode === "queue" ? "Saved queue" : "Top reads"}
          mode={readingQueueMode}
          articles={readingQueueArticles}
          isLoading={readingQueueLoading}
        />

        <TrendingTopicsModule
          tags={trendingTags}
          fallbackTagNames={fallbackTagNames}
          isLoading={tagsLoading}
        />
      </div>
    </section>
  );
};
