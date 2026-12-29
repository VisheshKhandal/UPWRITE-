import { FormEvent, useMemo, useState } from "react";
import { Link, useNavigate, useSearchParams } from "react-router-dom";
import { motion } from "framer-motion";
import { AlertCircle, ArrowLeft } from "lucide-react";
import { useAppDispatch } from "../../app/hooks";
import { AuthField } from "../../components/auth/AuthField";
import { AuthSuccessState } from "../../components/auth/AuthSuccessState";
import { createAuthStepVariants } from "../../components/auth/authMotion";
import {
  evaluatePasswordStrength,
  PasswordStrengthIndicator
} from "../../components/auth/PasswordStrengthIndicator";
import { Button } from "../../components/ui/Button";
import { useResetPasswordMutation } from "../../features/auth/authApi";
import { pushToast } from "../../features/ui/uiSlice";
import { useReducedMotionPreference } from "../../motion/system";
import { getErrorMessage } from "../../utils/errors";

export default function ResetPasswordPage() {
  const dispatch = useAppDispatch();
  const navigate = useNavigate();
  const reducedMotion = useReducedMotionPreference();
  const [searchParams] = useSearchParams();
  const token = searchParams.get("token")?.trim() ?? "";

  const [resetPassword, { isLoading }] = useResetPasswordMutation();
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [completed, setCompleted] = useState(false);

  const stepVariants = useMemo(() => createAuthStepVariants(reducedMotion), [reducedMotion]);

  if (!token || token.length < 16) {
    return (
      <div>
        <p className="text-[11px] font-semibold uppercase tracking-[0.16em] text-content-accent">
          Account recovery
        </p>
        <h1 className="auth-heading mt-1.5 text-2xl font-semibold tracking-[-0.02em] text-content-primary">
          Invalid reset link
        </h1>
        <p className="auth-subcopy mt-1.5 text-sm leading-6 text-content-secondary">
          This password reset link is incomplete or expired. Request a fresh link to continue.
        </p>
        <div className="auth-section-gap auth-stack mt-6 flex flex-col gap-2.5">
          <Button
            type="button"
            size="lg"
            className="auth-control w-full"
            onClick={() => navigate("/forgot-password")}
          >
            Request a new reset link
          </Button>
          <Link
            to="/login"
            className="mt-1 inline-flex items-center justify-center gap-1.5 text-sm font-medium text-content-accent hover:underline"
          >
            <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
            Back to login
          </Link>
        </div>
      </div>
    );
  }

  const onSubmit = async (event: FormEvent) => {
    event.preventDefault();
    setErrorMessage(null);

    if (!evaluatePasswordStrength(password).valid) {
      setErrorMessage("Password must be at least 8 characters with uppercase, lowercase, and a number.");
      return;
    }

    if (password !== confirmPassword) {
      setErrorMessage("Passwords do not match.");
      return;
    }

    try {
      await resetPassword({ token, password }).unwrap();
      setCompleted(true);
      dispatch(pushToast({ title: "Password updated successfully", tone: "success" }));
    } catch (error) {
      setErrorMessage(getErrorMessage(error, "This reset link is invalid or has expired."));
    }
  };

  if (completed) {
    return (
      <motion.div
        key="completed"
        custom={1}
        variants={stepVariants}
        initial="initial"
        animate="animate"
      >
        <AuthSuccessState
          heading="Password updated."
          description="Active sessions were signed out. Redirecting you to login…"
          onComplete={() => navigate("/login", { replace: true })}
          navigateDelayMs={1100}
        />
      </motion.div>
    );
  }

  return (
    <motion.div
      key="form"
      custom={-1}
      variants={stepVariants}
      initial="initial"
      animate="animate"
    >
          <p className="text-[11px] font-semibold uppercase tracking-[0.16em] text-content-accent">
            Account recovery
          </p>
          <h1 className="mt-2 text-[30px] font-semibold leading-[1.15] tracking-[-0.025em] text-content-primary sm:text-[32px]">
            Choose a new password
          </h1>
          <p className="mt-2 text-[15px] leading-6 text-content-secondary">
            Create a strong password for your Upwrite account. Existing sessions will be signed out.
          </p>

          <form method="POST" onSubmit={onSubmit} noValidate className="auth-section-gap mt-6 space-y-4">
            <div className="space-y-2">
              <AuthField
                label="New password"
                name="password"
                type="password"
                autoComplete="new-password"
                enterKeyHint="next"
                enablePasswordToggle
                value={password}
                onChange={(event) => {
                  setPassword(event.target.value);
                  if (errorMessage) setErrorMessage(null);
                }}
                placeholder="Enter a new password"
                disabled={isLoading}
                required
              />
              <PasswordStrengthIndicator password={password} />
            </div>

            <AuthField
              label="Confirm password"
              name="confirmPassword"
              type="password"
              autoComplete="new-password"
              enterKeyHint="done"
              enablePasswordToggle
              value={confirmPassword}
              onChange={(event) => {
                setConfirmPassword(event.target.value);
                if (errorMessage) setErrorMessage(null);
              }}
              placeholder="Re-enter your new password"
              disabled={isLoading}
              required
            />

            {errorMessage ? (
              <p role="alert" className="flex items-start gap-1.5 text-xs font-medium text-red-600 dark:text-red-400">
                <AlertCircle className="mt-0.5 h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                <span>{errorMessage}</span>
              </p>
            ) : null}

            <Button type="submit" className="auth-control w-full" size="lg" loading={isLoading}>
              {isLoading ? "Updating password…" : "Update password"}
            </Button>
          </form>

          <div className="auth-section-gap mt-5 border-t border-subtle pt-4">
            <Link
              to="/login"
              className="inline-flex items-center gap-1.5 text-xs font-medium text-content-secondary transition-colors hover:text-content-accent"
            >
              <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
              Back to login
            </Link>
          </div>
    </motion.div>
  );
}
