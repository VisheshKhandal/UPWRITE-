import { motion } from "framer-motion";
import { type ReactNode } from "react";
import { MOTION_SPRING, useReducedMotionPreference } from "../../../motion/system";
import { cn } from "../../../utils/cn";

export interface SynthesisSpringTabItem<T extends string> {
  value: T;
  label: ReactNode;
  badge?: string | number;
}

interface SynthesisSpringTabsProps<T extends string> {
  items: readonly SynthesisSpringTabItem<T>[];
  value: T;
  onChange: (value: T) => void;
  layoutId: string;
  className?: string;
}

export function SynthesisSpringTabs<T extends string>({
  items,
  value,
  onChange,
  layoutId,
  className
}: SynthesisSpringTabsProps<T>) {
  const reducedMotion = useReducedMotionPreference();

  return (
    <div
      role="tablist"
      className={cn(
        "synthesis-input-clean inline-flex items-center gap-1 rounded-xl p-1",
        className
      )}
    >
      {items.map((item) => {
        const active = item.value === value;
        return (
          <button
            key={item.value}
            type="button"
            role="tab"
            aria-selected={active}
            onClick={() => onChange(item.value)}
            className={cn(
              "relative flex flex-1 items-center justify-center gap-1.5 rounded-[9px] px-3 py-1.5 text-xs font-medium whitespace-nowrap transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--focus-ring)]",
              active ? "text-content-accent" : "text-content-muted hover:text-content-primary"
            )}
          >
            {active ? (
              <motion.span
                layoutId={reducedMotion ? undefined : layoutId}
                transition={MOTION_SPRING.indicator}
                aria-hidden="true"
                className="absolute inset-0 rounded-[9px] bg-accent-subtle shadow-sm"
                style={{
                  border: "1px solid color-mix(in srgb, var(--accent-primary) 35%, transparent)"
                }}
              />
            ) : null}
            <span className="relative z-10 inline-flex items-center gap-1.5">
              {item.label}
              {item.badge !== undefined ? (
                <span
                  className={cn(
                    "rounded-full px-1.5 py-0.25 text-[10px] tabular-nums",
                    active
                      ? "bg-[color-mix(in_srgb,var(--accent-primary)_18%,transparent)] text-content-accent"
                      : "text-content-muted"
                  )}
                >
                  {item.badge}
                </span>
              ) : null}
            </span>
          </button>
        );
      })}
    </div>
  );
}
