import { useRef, useState } from "react";
import { Check, ChevronDown, Globe, Users } from "lucide-react";
import type { ContentVisibility } from "../../types/models";
import { cn } from "../../utils/cn";
import { FloatingDropdown } from "../ui/FloatingDropdown";

const OPTIONS: Array<{
  value: ContentVisibility;
  label: string;
  description: string;
  icon: typeof Globe;
}> = [
  {
    value: "public",
    label: "Public",
    description: "Anyone can read",
    icon: Globe
  },
  {
    value: "followers",
    label: "Followers only",
    description: "Only people who follow you can read",
    icon: Users
  }
];

interface AudienceSelectorProps {
  value: ContentVisibility;
  onChange: (value: ContentVisibility) => void;
  disabled?: boolean;
  align?: "left" | "right" | "center";
  className?: string;
}

export function AudienceSelector({
  value,
  onChange,
  disabled = false,
  align = "right",
  className
}: AudienceSelectorProps) {
  const [open, setOpen] = useState(false);
  const triggerRef = useRef<HTMLButtonElement | null>(null);
  const selected = OPTIONS.find((option) => option.value === value) ?? OPTIONS[0];
  const SelectedIcon = selected.icon;

  return (
    <div className={cn("inline-flex", className)}>
      <button
        ref={triggerRef}
        type="button"
        disabled={disabled}
        aria-haspopup="menu"
        aria-expanded={open}
        aria-label={`Audience: ${selected.label}`}
        onClick={() => setOpen((current) => !current)}
        className={cn(
          "inline-flex min-h-10 items-center gap-2 rounded-full border border-ink-200 bg-white px-3 py-1.5 text-sm font-medium text-ink-800 transition",
          "hover:border-ink-300 hover:bg-ink-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent-500/40",
          "disabled:cursor-not-allowed disabled:opacity-50",
          "dark:border-ink-700 dark:bg-ink-900 dark:text-ink-100 dark:hover:border-ink-600 dark:hover:bg-ink-800"
        )}
      >
        <SelectedIcon className="h-4 w-4 shrink-0 text-ink-500 dark:text-ink-400" aria-hidden="true" />
        <span className="whitespace-nowrap">{selected.label}</span>
        <ChevronDown
          className={cn(
            "h-3.5 w-3.5 shrink-0 text-ink-400 transition-transform duration-150",
            open && "rotate-180"
          )}
          aria-hidden="true"
        />
      </button>

      <FloatingDropdown
        isOpen={open}
        onClose={() => setOpen(false)}
        triggerRef={triggerRef}
        align={align}
        minWidth="min-w-64"
      >
        <div role="menu" aria-label="Select audience" className="space-y-1">
          {OPTIONS.map((option) => {
            const Icon = option.icon;
            const isSelected = option.value === selected.value;
            return (
              <button
                key={option.value}
                type="button"
                role="menuitemradio"
                aria-checked={isSelected}
                onClick={() => {
                  onChange(option.value);
                  setOpen(false);
                  triggerRef.current?.focus();
                }}
                className={cn(
                  "flex w-full items-start gap-3 rounded-lg px-3 py-2.5 text-left transition",
                  isSelected
                    ? "bg-accent-50/80 text-ink-950 dark:bg-accent-950/40 dark:text-ink-50"
                    : "text-ink-700 hover:bg-ink-100 dark:text-ink-200 dark:hover:bg-ink-800"
                )}
              >
                <Icon
                  className={cn(
                    "mt-0.5 h-4 w-4 shrink-0",
                    isSelected ? "text-accent-600 dark:text-accent-400" : "text-ink-500 dark:text-ink-400"
                  )}
                  aria-hidden="true"
                />
                <div className="min-w-0 flex-1">
                  <div className="text-sm font-medium leading-snug">{option.label}</div>
                  <div className="text-xs text-ink-500 dark:text-ink-400">{option.description}</div>
                </div>
                <span className="mt-0.5 flex h-4 w-4 shrink-0 items-center justify-center">
                  {isSelected ? <Check className="h-4 w-4 text-accent-600 dark:text-accent-400" aria-hidden="true" /> : null}
                </span>
              </button>
            );
          })}
        </div>
      </FloatingDropdown>
    </div>
  );
}
