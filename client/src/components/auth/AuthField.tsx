import { forwardRef, useId, useState, type InputHTMLAttributes, type ReactNode } from "react";
import { AlertCircle, Eye, EyeOff } from "lucide-react";
import { cn } from "../../utils/cn";

interface AuthFieldProps extends Omit<InputHTMLAttributes<HTMLInputElement>, "size"> {
  label: string;
  error?: string | null;
  hint?: ReactNode;
  enablePasswordToggle?: boolean;
  labelRight?: ReactNode;
}

export const AuthField = forwardRef<HTMLInputElement, AuthFieldProps>(
  (
    {
      label,
      error,
      hint,
      enablePasswordToggle = false,
      labelRight,
      type = "text",
      id: providedId,
      className,
      ...props
    },
    ref
  ) => {
    const generatedId = useId();
    const hintId = useId();
    const errorId = useId();
    const id = providedId ?? generatedId;
    const [showPassword, setShowPassword] = useState(false);

    const isPassword = enablePasswordToggle && type === "password";
    const resolvedType = isPassword && showPassword ? "text" : type;

    const describedBy = [hint ? hintId : null, error ? errorId : null].filter(Boolean).join(" ") || undefined;

    return (
      <div className="space-y-2">
        <div className="flex items-center justify-between gap-3">
          <label htmlFor={id} className="text-[13px] font-medium text-content-secondary">
            {label}
          </label>
          {labelRight}
        </div>

        <div className="relative">
          <input
            ref={ref}
            id={id}
            type={resolvedType}
            aria-invalid={error ? true : undefined}
            aria-describedby={describedBy}
            className={cn(
              "h-11 w-full rounded-lg border bg-surface px-3.5 text-[15px] text-content-primary shadow-panel outline-none transition-[border-color,box-shadow,background-color] duration-200 placeholder:text-content-muted/75",
              "hover:border-strong focus:border-accent focus:ring-2 focus:ring-[var(--focus-ring)]/25",
              "disabled:cursor-not-allowed disabled:opacity-55",
              error ? "border-red-500/80 focus:border-red-500 focus:ring-red-500/20" : "border-default",
              isPassword && "pr-11",
              className
            )}
            {...props}
          />

          {isPassword ? (
            <button
              type="button"
              aria-pressed={showPassword}
              aria-label={showPassword ? "Hide password" : "Show password"}
              onClick={() => setShowPassword((prev) => !prev)}
              className="absolute inset-y-0 right-0 flex w-11 items-center justify-center rounded-r-lg text-content-muted transition-colors hover:text-content-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--focus-ring)]"
            >
              {showPassword ? <EyeOff className="h-4 w-4" aria-hidden="true" /> : <Eye className="h-4 w-4" aria-hidden="true" />}
            </button>
          ) : null}
        </div>

        {hint && !error ? (
          <p id={hintId} className="text-xs leading-5 text-content-muted">
            {hint}
          </p>
        ) : null}

        {error ? (
          <p
            id={errorId}
            role="alert"
            className="flex items-start gap-1.5 text-xs font-medium leading-5 text-red-600 dark:text-red-400"
          >
            <AlertCircle className="mt-0.5 h-3.5 w-3.5 shrink-0" aria-hidden="true" />
            <span>{error}</span>
          </p>
        ) : null}
      </div>
    );
  }
);

AuthField.displayName = "AuthField";
