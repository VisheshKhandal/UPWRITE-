import { memo, type ReactNode } from "react";
import { cn } from "../../utils/cn";

export const SettingsSection = memo(({
  icon,
  title,
  description,
  action,
  tone = "default",
  children
}: {
  icon?: ReactNode;
  title: string;
  description?: string;
  action?: ReactNode;
  tone?: "default" | "danger";
  children: ReactNode;
}) => (
  <section
    className={cn(
      "surface overflow-hidden rounded-xl transition-colors duration-150",
      tone === "danger" && "border-red-500/35 dark:border-red-500/30"
    )}
  >
    <header className="flex flex-wrap items-start justify-between gap-3 border-b border-subtle px-5 py-4 sm:px-6">
      <div className="flex min-w-0 items-start gap-3">
        {icon ? (
          <span
            className={cn(
              "mt-0.5 grid h-8 w-8 shrink-0 place-items-center rounded-md border border-subtle bg-surface-subtle",
              tone === "danger" ? "text-red-500" : "text-content-accent"
            )}
            aria-hidden="true"
          >
            {icon}
          </span>
        ) : null}
        <div className="min-w-0">
          <h2 className="type-subheading text-content-primary">{title}</h2>
          {description ? <p className="mt-0.5 text-xs leading-5 text-content-muted">{description}</p> : null}
        </div>
      </div>
      {action ? <div className="shrink-0">{action}</div> : null}
    </header>
    <div className="divide-y divide-subtle px-5 sm:px-6">{children}</div>
  </section>
));

SettingsSection.displayName = "SettingsSection";

export const SettingsRow = memo(({
  title,
  description,
  children,
  align = "center"
}: {
  title: string;
  description?: string;
  children: ReactNode;
  align?: "center" | "start";
}) => (
  <div
    className={cn(
      "flex flex-col justify-between gap-3 py-4 sm:flex-row sm:gap-6",
      align === "center" ? "sm:items-center" : "sm:items-start"
    )}
  >
    <div className="min-w-0 flex-1">
      <p className="text-sm font-medium text-content-primary">{title}</p>
      {description ? <p className="mt-0.5 text-xs leading-5 text-content-muted">{description}</p> : null}
    </div>
    <div className="shrink-0 sm:max-w-[60%]">{children}</div>
  </div>
));

SettingsRow.displayName = "SettingsRow";

export const SettingsToggle = memo(({
  checked,
  onChange,
  disabled,
  label
}: {
  checked: boolean;
  onChange: (checked: boolean) => void;
  disabled?: boolean;
  label?: string;
}) => (
  <button
    type="button"
    role="switch"
    aria-checked={checked}
    aria-label={label}
    disabled={disabled}
    onClick={() => onChange(!checked)}
    className={cn(
      "relative inline-flex h-6 w-11 shrink-0 items-center rounded-full border transition-colors duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--focus-ring)] focus-visible:ring-offset-2 focus-visible:ring-offset-canvas disabled:cursor-not-allowed disabled:opacity-50",
      checked ? "border-transparent bg-accent" : "border-default bg-surface-subtle"
    )}
  >
    <span
      className={cn(
        "block h-4 w-4 rounded-full shadow-panel transition-transform duration-200 ease-[cubic-bezier(0.22,1,0.36,1)] motion-reduce:transition-none",
        checked ? "translate-x-6 bg-on-accent" : "translate-x-1 bg-content-secondary"
      )}
    />
  </button>
));

SettingsToggle.displayName = "SettingsToggle";

export const SegmentedControl = <T extends string>({
  value,
  options,
  onChange,
  ariaLabel
}: {
  value: T;
  options: readonly { value: T; label: string; icon?: ReactNode }[];
  onChange: (value: T) => void;
  ariaLabel?: string;
  layoutGroupId?: string;
}) => (
  <div
    role="radiogroup"
    aria-label={ariaLabel}
    className="inline-flex flex-wrap items-center gap-1 rounded-lg border border-subtle bg-surface-subtle p-1"
  >
    {options.map((option) => {
      const active = value === option.value;
      return (
        <button
          key={option.value}
          type="button"
          role="radio"
          aria-checked={active}
          onClick={() => onChange(option.value)}
          className={cn(
            "inline-flex items-center gap-1.5 rounded-md border px-3 py-1.5 text-xs font-medium transition-[background-color,color,border-color,box-shadow] duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--focus-ring)]",
            active
              ? "border-subtle bg-surface text-content-primary shadow-panel"
              : "border-transparent text-content-muted hover:text-content-primary"
          )}
        >
          {option.icon ? <span>{option.icon}</span> : null}
          <span>{option.label}</span>
        </button>
      );
    })}
  </div>
);
