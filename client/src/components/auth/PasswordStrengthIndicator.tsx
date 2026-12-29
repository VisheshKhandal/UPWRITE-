import { motion } from "framer-motion";
import { MOTION_EASE, useReducedMotionPreference } from "../../motion/system";
import { cn } from "../../utils/cn";

interface PasswordStrengthIndicatorProps {
  password: string;
}

export const evaluatePasswordStrength = (password: string) => {
  const checks = {
    length: password.length >= 8,
    upper: /[A-Z]/.test(password),
    lower: /[a-z]/.test(password),
    number: /\d/.test(password)
  };
  const score = Object.values(checks).filter(Boolean).length;
  const label =
    score === 0 ? "" : score <= 1 ? "Weak" : score === 2 ? "Fair" : score === 3 ? "Good" : "Strong";
  return { checks, score, label, valid: score === 4 };
};

export const PasswordStrengthIndicator = ({ password }: PasswordStrengthIndicatorProps) => {
  const reducedMotion = useReducedMotionPreference();
  const { checks, score, label, valid } = evaluatePasswordStrength(password);

  const missing: string[] = [];
  if (!checks.length) missing.push("8+ chars");
  if (!checks.upper) missing.push("uppercase");
  if (!checks.lower) missing.push("lowercase");
  if (!checks.number) missing.push("number");

  const activeBarClass =
    score <= 1
      ? "bg-red-500"
      : score === 2
        ? "bg-amber-500"
        : score === 3
          ? "bg-accent"
          : "bg-emerald-600 dark:bg-emerald-400";

  return (
    <div className="space-y-1.5" aria-live="polite">
      <div className="grid grid-cols-4 gap-1.5" aria-hidden="true">
        {[1, 2, 3, 4].map((segment) => {
          const filled = score >= segment;
          return (
            <div key={segment} className="h-1 overflow-hidden rounded-full bg-surface-subtle">
              <motion.div
                initial={false}
                animate={{ scaleX: filled ? 1 : 0 }}
                transition={
                  reducedMotion
                    ? { duration: 0.08 }
                    : { duration: 0.22, ease: MOTION_EASE.out }
                }
                style={{ transformOrigin: "left" }}
                className={cn("h-full w-full rounded-full", filled ? activeBarClass : "bg-transparent")}
              />
            </div>
          );
        })}
      </div>
      <div className="flex items-center justify-between gap-2 text-[11px] leading-4 text-content-muted">
        <span>
          {password.length === 0
            ? "Use 8+ chars with uppercase, lowercase, and a number."
            : valid
              ? "Password meets all requirements."
              : `Add ${missing.join(", ")}`}
        </span>
        {label ? (
          <span
            className={cn(
              "font-semibold tabular-nums",
              valid ? "text-emerald-700 dark:text-emerald-300" : "text-content-secondary"
            )}
          >
            {label}
          </span>
        ) : null}
      </div>
    </div>
  );
};
