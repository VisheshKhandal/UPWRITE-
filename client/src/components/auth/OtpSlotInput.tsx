import { useId, useRef, useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import { AlertCircle, CheckCircle2 } from "lucide-react";
import { MOTION_DURATION, MOTION_EASE, useReducedMotionPreference } from "../../motion/system";
import { cn } from "../../utils/cn";
import { AUTH_SPRING } from "./authMotion";

const OTP_SLOTS = [0, 1, 2, 3, 4, 5] as const;

export type OtpVisualStatus = "idle" | "verifying" | "success" | "error";

interface OtpSlotInputProps {
  label?: string;
  hint: React.ReactNode;
  value: string;
  onChange: (nextCode: string) => void;
  disabled?: boolean;
  status?: OtpVisualStatus;
  errorMessage?: string | null;
  statusMessage?: string | null;
  errorCount?: number;
  inputRef?: React.RefObject<HTMLInputElement | null>;
  autoFocus?: boolean;
}

export const OtpSlotInput = ({
  label = "6-digit code",
  hint,
  value,
  onChange,
  disabled = false,
  status = "idle",
  errorMessage = null,
  statusMessage = null,
  errorCount = 0,
  inputRef: externalRef,
  autoFocus = false
}: OtpSlotInputProps) => {
  const reducedMotion = useReducedMotionPreference();
  const inputId = useId();
  const hintId = useId();
  const errorId = useId();
  const ringLayoutId = useId();
  const internalRef = useRef<HTMLInputElement | null>(null);
  const resolvedRef = externalRef ?? internalRef;
  const [isFocused, setIsFocused] = useState(false);

  const isComplete = value.length === 6;
  const activeIndex = Math.min(value.length, 5);
  const effectiveStatus: OtpVisualStatus = errorMessage ? "error" : status;
  const describedBy = errorMessage ? `${hintId} ${errorId}` : hintId;
  const progressRatio = value.length / 6;

  return (
    <div>
      <div className="mb-1 flex items-center justify-between gap-2">
        <label htmlFor={inputId} className="text-xs font-medium tracking-[0.01em] text-content-secondary">
          {label}
        </label>
        <span
          className={cn(
            "text-[11px] font-medium tabular-nums transition-colors duration-200",
            effectiveStatus === "success"
              ? "text-emerald-700 dark:text-emerald-300"
              : isComplete
                ? "text-content-accent"
                : "text-content-muted"
          )}
        >
          {effectiveStatus === "success"
            ? "Verified"
            : effectiveStatus === "verifying"
              ? "Checking…"
              : `${value.length}/6 digits`}
        </span>
      </div>

      <p id={hintId} className="mb-2.5 text-xs leading-5 text-content-muted">
        {hint}
      </p>

      <motion.div
        key={`otp-shake-${errorCount}`}
        animate={errorCount > 0 && !reducedMotion ? { x: [0, -5, 5, -3, 2, 0] } : { x: 0 }}
        transition={{ duration: 0.32, ease: MOTION_EASE.out }}
        onClick={() => resolvedRef.current?.focus()}
        className="relative"
      >
        <input
          ref={resolvedRef}
          id={inputId}
          name="otp"
          type="text"
          inputMode="numeric"
          autoComplete="one-time-code"
          pattern="\d{6}"
          maxLength={6}
          enterKeyHint="done"
          required
          autoFocus={autoFocus}
          aria-describedby={describedBy}
          aria-invalid={Boolean(errorMessage)}
          value={value}
          onFocus={() => setIsFocused(true)}
          onBlur={() => setIsFocused(false)}
          onChange={(event) => onChange(event.target.value.replace(/\D/g, "").slice(0, 6))}
          disabled={disabled || effectiveStatus === "verifying" || effectiveStatus === "success"}
          className="peer absolute inset-0 z-10 h-full w-full cursor-text rounded-md text-base opacity-0 disabled:cursor-not-allowed"
        />

        <div
          aria-hidden="true"
          className={cn(
            "grid grid-cols-6 gap-2 sm:gap-2.5",
            disabled && effectiveStatus === "idle" && "opacity-60"
          )}
        >
          {OTP_SLOTS.map((slotIndex) => {
            const digit = value[slotIndex] ?? "";
            const isCurrent = isFocused && slotIndex === activeIndex && effectiveStatus === "idle";
            const isFilled = digit !== "";

            return (
              <motion.div
                key={slotIndex}
                animate={
                  effectiveStatus === "verifying" && !reducedMotion
                    ? { opacity: [0.65, 1, 0.65], scale: [1, 1.02, 1] }
                    : effectiveStatus === "success" && !reducedMotion
                      ? { scale: [1, 1.04, 1], opacity: 1 }
                      : { opacity: 1, scale: 1 }
                }
                transition={
                  effectiveStatus === "verifying"
                    ? {
                        duration: 0.9,
                        repeat: Infinity,
                        delay: slotIndex * 0.08,
                        ease: "easeInOut"
                      }
                    : effectiveStatus === "success"
                      ? { duration: 0.32, delay: slotIndex * 0.035, ease: MOTION_EASE.out }
                      : { duration: 0.16 }
                }
                className={cn(
                  "relative flex h-11 items-center justify-center rounded-md border font-mono text-lg font-semibold tabular-nums transition-[border-color,background-color,color] duration-200 sm:h-12 sm:text-xl",
                  effectiveStatus === "success"
                    ? "border-emerald-500/70 bg-emerald-500/12 text-emerald-700 dark:border-emerald-400/70 dark:bg-emerald-400/12 dark:text-emerald-300"
                    : effectiveStatus === "error"
                      ? "border-red-500/75 bg-red-500/[0.04] text-content-primary"
                      : effectiveStatus === "verifying"
                        ? "border-accent bg-accent-subtle text-content-primary"
                        : isComplete
                          ? "border-border-accent bg-accent-subtle text-content-primary"
                          : isFilled
                            ? "border-strong bg-surface text-content-primary"
                            : "border-default bg-surface-subtle/60 text-content-muted"
                )}
              >
                {isCurrent ? (
                  <motion.span
                    layoutId={reducedMotion ? undefined : ringLayoutId}
                    transition={AUTH_SPRING.focusRing}
                    className="pointer-events-none absolute -inset-[1px] rounded-md border-2 border-accent ring-2 ring-[var(--focus-ring)]/25"
                  />
                ) : null}

                {digit ? (
                  <motion.span
                    key={`${slotIndex}-${digit}`}
                    initial={reducedMotion ? false : { opacity: 0.3, scale: 0.78, y: 2 }}
                    animate={{ opacity: 1, scale: 1, y: 0 }}
                    transition={reducedMotion ? { duration: 0.06 } : AUTH_SPRING.digit}
                  >
                    {digit}
                  </motion.span>
                ) : isCurrent && !reducedMotion ? (
                  <span className="h-5 w-0.5 animate-pulse rounded-full bg-accent" />
                ) : (
                  <span className="h-1.5 w-1.5 rounded-full bg-border-default/65" />
                )}
              </motion.div>
            );
          })}
        </div>
      </motion.div>

      {/* Smooth 6-digit completion progress bar */}
      <div className="mt-2.5 h-1 w-full overflow-hidden rounded-full bg-surface-subtle" aria-hidden="true">
        <motion.div
          initial={false}
          animate={{ scaleX: progressRatio }}
          transition={
            reducedMotion ? { duration: 0.08 } : { duration: 0.22, ease: MOTION_EASE.out }
          }
          style={{ transformOrigin: "left" }}
          className={cn(
            "h-full w-full rounded-full transition-colors duration-200",
            effectiveStatus === "success"
              ? "bg-emerald-600 dark:bg-emerald-400"
              : effectiveStatus === "error"
                ? "bg-red-500"
                : "bg-accent"
          )}
        />
      </div>

      <AnimatePresence mode="wait">
        {errorMessage ? (
          <motion.p
            key="otp-error"
            id={errorId}
            role="alert"
            initial={reducedMotion ? { opacity: 0 } : { opacity: 0, y: -3 }}
            animate={{ opacity: 1, y: 0 }}
            exit={reducedMotion ? { opacity: 0 } : { opacity: 0, y: -2 }}
            transition={{ duration: reducedMotion ? MOTION_DURATION.reducedFade : 0.16, ease: MOTION_EASE.out }}
            className="mt-2.5 flex items-start gap-1.5 text-xs font-medium leading-5 text-red-600 dark:text-red-400"
          >
            <AlertCircle className="mt-0.5 h-3.5 w-3.5 shrink-0" aria-hidden="true" />
            <span>{errorMessage}</span>
          </motion.p>
        ) : statusMessage ? (
          <motion.p
            key="otp-status"
            role="status"
            aria-live="polite"
            initial={reducedMotion ? { opacity: 0 } : { opacity: 0, y: -3 }}
            animate={{ opacity: 1, y: 0 }}
            exit={reducedMotion ? { opacity: 0 } : { opacity: 0, y: -2 }}
            transition={{ duration: reducedMotion ? MOTION_DURATION.reducedFade : 0.16, ease: MOTION_EASE.out }}
            className="mt-2.5 flex items-start gap-1.5 text-xs font-medium leading-5 text-content-accent"
          >
            <CheckCircle2 className="mt-0.5 h-3.5 w-3.5 shrink-0" aria-hidden="true" />
            <span>{statusMessage}</span>
          </motion.p>
        ) : null}
      </AnimatePresence>
    </div>
  );
};
