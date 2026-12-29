import { FormEvent, useEffect, useRef, useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import { Check, RefreshCcw } from "lucide-react";
import { useAppDispatch } from "../../app/hooks";
import { useResendVerificationEmailMutation, useVerifyEmailMutation } from "../../features/auth/authApi";
import { setCredentials, setInitialized } from "../../features/auth/authSlice";
import { pushToast, setTheme } from "../../features/ui/uiSlice";
import { MOTION_DURATION, MOTION_EASE, useReducedMotionPreference } from "../../motion/system";
import { baseApi } from "../../services/baseApi";
import type { ApiErrorShape } from "../../types/api";
import type { User } from "../../types/models";
import { cn } from "../../utils/cn";
import { getErrorMessage } from "../../utils/errors";
import { Button } from "../ui/Button";
import { OtpSlotInput, type OtpVisualStatus } from "./OtpSlotInput";

interface EmailVerificationOtpFormProps {
  email?: string;
  verificationToken?: string;
  initialCooldownSeconds?: number;
  initialSent?: boolean;
  compact?: boolean;
  onVerified?: (user: User) => void;
}

const extractRetryAfter = (error: unknown): number | null => {
  const details = (error as ApiErrorShape)?.data?.details as { retryAfterSeconds?: unknown } | undefined;
  if (typeof details?.retryAfterSeconds === "number" && details.retryAfterSeconds > 0) {
    return Math.ceil(details.retryAfterSeconds);
  }
  return null;
};

export const EmailVerificationOtpForm = ({
  email,
  verificationToken,
  initialCooldownSeconds = 0,
  initialSent = true,
  compact = false,
  onVerified
}: EmailVerificationOtpFormProps) => {
  const dispatch = useAppDispatch();
  const reducedMotion = useReducedMotionPreference();
  const inputRef = useRef<HTMLInputElement | null>(null);

  const [verifyEmail, verifyState] = useVerifyEmailMutation();
  const [resendVerification, resendState] = useResendVerificationEmailMutation();

  const [code, setCode] = useState("");
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [errorCount, setErrorCount] = useState(0);
  const [statusMessage, setStatusMessage] = useState<string | null>(
    initialSent ? null : "Use Resend code below to request a fresh verification code."
  );
  const [cooldown, setCooldown] = useState(Math.max(0, initialCooldownSeconds));
  const [verifyConfirmed, setVerifyConfirmed] = useState(false);

  useEffect(() => {
    if (cooldown <= 0) return;
    const timer = window.setInterval(() => {
      setCooldown((prev) => (prev <= 1 ? 0 : prev - 1));
    }, 1000);
    return () => window.clearInterval(timer);
  }, [cooldown]);

  const handleSubmit = async (event: FormEvent) => {
    event.preventDefault();
    if (verifyConfirmed || verifyState.isLoading) return;

    if (!/^\d{6}$/.test(code)) {
      setErrorMessage("Enter all 6 digits from your verification email.");
      setErrorCount((prev) => prev + 1);
      inputRef.current?.focus();
      return;
    }

    setErrorMessage(null);
    setStatusMessage(null);

    try {
      const result = await verifyEmail({ code, verificationToken }).unwrap();
      try {
        sessionStorage.removeItem("upwrite_pending_verification");
      } catch {
        // Ignore storage errors.
      }
      setVerifyConfirmed(true);

      const finalize = () => {
        if (verificationToken) {
          dispatch(baseApi.util.resetApiState());
          dispatch(setTheme(result.user.appearanceSettings?.theme ?? "system"));
          dispatch(setInitialized(true));
        }
        dispatch(setCredentials({ accessToken: result.accessToken, user: result.user }));
        dispatch(pushToast({ title: "Email verified", tone: "success" }));
        onVerified?.(result.user);
      };

      if (compact || reducedMotion) {
        window.setTimeout(finalize, compact ? 150 : 120);
      } else {
        window.setTimeout(finalize, 420);
      }
    } catch (error) {
      const message = getErrorMessage(error, "Could not verify code. Please check it and try again.");
      setErrorMessage(message);
      setErrorCount((prev) => prev + 1);
      inputRef.current?.focus();
    }
  };

  const handleResend = async () => {
    if (cooldown > 0 || resendState.isLoading || verifyConfirmed) return;
    setErrorMessage(null);
    setStatusMessage(null);

    try {
      const result = await resendVerification(verificationToken ? { verificationToken } : undefined).unwrap();
      setCooldown(result.cooldownSeconds || 60);
      setCode("");
      setStatusMessage("A new 6-digit verification code was sent to your inbox.");
      dispatch(pushToast({ title: "Verification code sent", tone: "success" }));
      inputRef.current?.focus();
    } catch (error) {
      const retryAfter = extractRetryAfter(error);
      if (retryAfter) {
        setCooldown(retryAfter);
      }
      setErrorMessage(getErrorMessage(error, "Could not send a new verification code right now."));
    }
  };

  const isComplete = code.length === 6;
  const needsFreshCode = Boolean(
    errorMessage && /expired|no longer valid|request a new|too many/i.test(errorMessage)
  );
  const otpVisualStatus: OtpVisualStatus = verifyConfirmed
    ? "success"
    : verifyState.isLoading
      ? "verifying"
      : errorMessage
        ? "error"
        : "idle";

  return (
    <form method="POST" onSubmit={handleSubmit} noValidate className={cn("space-y-4", compact && "space-y-3")}>
      <OtpSlotInput
        label="Verification code"
        inputRef={inputRef}
        autoFocus={!compact}
        value={code}
        onChange={(nextCode) => {
          setCode(nextCode);
          if (errorMessage) setErrorMessage(null);
        }}
        disabled={verifyState.isLoading || verifyConfirmed}
        status={otpVisualStatus}
        errorMessage={errorMessage}
        statusMessage={statusMessage}
        errorCount={errorCount}
        hint={
          email ? (
            <>
              Sent to <span className="font-medium text-content-primary">{email}</span>. Expires in 15 minutes.
            </>
          ) : (
            "Enter the 6-digit code sent to your email. Expires in 15 minutes."
          )
        }
      />

      <div className={cn("flex flex-col gap-2.5 pt-0.5", compact && "sm:flex-row sm:items-center")}>
        <Button
          type="submit"
          variant={verifyConfirmed ? "primary" : needsFreshCode ? "secondary" : "primary"}
          className={cn(
            "auth-control transition-colors duration-200",
            compact ? "sm:min-w-[160px]" : "w-full",
            verifyConfirmed && "!bg-emerald-600 !text-white dark:!bg-emerald-500 dark:!text-ink-950"
          )}
          size={compact ? "md" : "lg"}
          loading={verifyState.isLoading && !verifyConfirmed}
          disabled={!isComplete || verifyConfirmed}
        >
          {verifyConfirmed ? (
            <span className="inline-flex items-center gap-1.5">
              <Check className="h-4 w-4" aria-hidden="true" />
              Verified successfully
            </span>
          ) : verifyState.isLoading ? (
            "Verifying code…"
          ) : (
            "Verify and continue"
          )}
        </Button>

        <Button
          type="button"
          variant={needsFreshCode ? "primary" : "secondary"}
          size={compact ? "md" : "lg"}
          className={cn("auth-control", !compact && "w-full")}
          disabled={cooldown > 0 || verifyState.isLoading || verifyConfirmed}
          loading={resendState.isLoading}
          onClick={handleResend}
        >
          <RefreshCcw className={cn("h-3.5 w-3.5", resendState.isLoading && "animate-spin")} aria-hidden="true" />
          <AnimatePresence mode="wait" initial={false}>
            <motion.span
              key={cooldown > 0 ? "cooldown" : "ready"}
              initial={reducedMotion ? false : { opacity: 0.5, y: 2 }}
              animate={{ opacity: 1, y: 0 }}
              exit={reducedMotion ? { opacity: 0 } : { opacity: 0, y: -2 }}
              transition={{ duration: reducedMotion ? MOTION_DURATION.reducedFade : 0.14, ease: MOTION_EASE.out }}
              className="tabular-nums"
            >
              {cooldown > 0 ? `Resend code in ${cooldown}s` : "Resend code"}
            </motion.span>
          </AnimatePresence>
        </Button>
      </div>
    </form>
  );
};
