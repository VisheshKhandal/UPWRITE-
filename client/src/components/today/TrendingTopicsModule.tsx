import { ArrowUpRight, Hash } from "lucide-react";
import { motion } from "framer-motion";
import { Link } from "react-router-dom";
import type { Tag } from "../../types/models";
import { MOTION_DURATION, MOTION_EASE, useReducedMotionPreference } from "../../motion/system";

interface TrendingTopicsModuleProps {
  tags: Tag[];
  fallbackTagNames?: string[];
  isLoading?: boolean;
}

export const TrendingTopicsModule = ({
  tags,
  fallbackTagNames = [],
  isLoading = false
}: TrendingTopicsModuleProps) => {
  const reducedMotion = useReducedMotionPreference();

  const resolvedTags: Array<{ key: string; name: string; usageCount?: number }> = (() => {
    const seen = new Set<string>();
    const items: Array<{ key: string; name: string; usageCount?: number }> = [];

    for (const tag of tags) {
      const name = tag?.name?.trim();
      if (!name) continue;
      const key = name.toLowerCase();
      if (seen.has(key)) continue;
      seen.add(key);
      items.push({ key, name, usageCount: tag.usageCount });
      if (items.length >= 6) return items;
    }

    for (const rawName of fallbackTagNames) {
      const name = rawName.trim();
      if (!name) continue;
      const key = name.toLowerCase();
      if (seen.has(key)) continue;
      seen.add(key);
      items.push({ key, name });
      if (items.length >= 6) break;
    }

    return items;
  })();

  if (isLoading) {
    return (
      <section
        aria-label="Topics today"
        aria-busy="true"
        className="rounded-lg border border-subtle bg-surface p-3.5"
      >
        <div className="h-3.5 w-24 animate-pulse rounded-xs bg-surface-subtle" />
        <div className="mt-2.5 flex flex-wrap gap-1.5">
          {[56, 72, 64, 80, 52, 68].map((w, idx) => (
            <div
              key={idx}
              style={{ width: `${w}px` }}
              className="h-6 animate-pulse rounded-md bg-surface-subtle"
            />
          ))}
        </div>
      </section>
    );
  }

  if (!resolvedTags.length) return null;

  return (
    <section
      aria-label="Topics today"
      className="rounded-lg border border-subtle bg-surface p-3.5 transition-colors hover:border-default/60"
    >
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-1.5 text-xs font-semibold text-content-secondary">
          <Hash className="h-3.5 w-3.5 text-content-accent" aria-hidden="true" />
          <h2>Topics today</h2>
        </div>
        <Link
          to="/read"
          className="inline-flex items-center gap-0.5 rounded-xs text-[11px] font-medium text-content-muted transition-colors hover:text-content-accent focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--focus-ring)]"
        >
          <span>Explore</span>
          <ArrowUpRight className="h-3 w-3" aria-hidden="true" />
        </Link>
      </div>

      <div className="mt-2.5 flex flex-wrap gap-1.5">
        {resolvedTags.map((tag, index) => (
          <motion.div
            key={tag.key}
            initial={reducedMotion ? false : { opacity: 0, y: 4 }}
            animate={{ opacity: 1, y: 0 }}
            transition={
              reducedMotion
                ? { duration: 0 }
                : { duration: MOTION_DURATION.fast, delay: index * 0.02, ease: MOTION_EASE }
            }
            whileTap={reducedMotion ? undefined : { scale: 0.96 }}
          >
            <Link
              to={`/read?tag=${encodeURIComponent(tag.name)}`}
              className="inline-flex h-7 items-center gap-1 rounded-md border border-subtle/80 bg-surface-subtle/70 px-2 text-[11px] font-medium text-content-secondary transition-[border-color,background-color,color,transform] duration-150 hover:-translate-y-px hover:border-accent/50 hover:bg-surface-hover hover:text-content-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--focus-ring)]"
            >
              <span className="truncate max-w-[9.5rem]">{tag.name}</span>
              {typeof tag.usageCount === "number" && tag.usageCount > 0 ? (
                <span className="text-[10px] text-content-muted tabular-nums">
                  {tag.usageCount}
                </span>
              ) : null}
            </Link>
          </motion.div>
        ))}
      </div>
    </section>
  );
};
