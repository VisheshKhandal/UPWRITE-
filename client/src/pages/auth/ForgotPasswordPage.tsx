import { FormEvent, useMemo, useState } from "react";
import { Link } from "react-router-dom";
import { motion } from "framer-motion";
import { ArrowLeft, CheckCircle2 } from "lucide-react";
import { useAppDispatch } from "../../app/hooks";
import { AuthField } from "../../components/auth/AuthField";
import { createAuthStepVariants } from "../../components/auth/authMotion";
import { Button } from "../../components/ui/Button";
import { useForgotPasswordMutation } from "../../features/auth/authApi";
import { pushToast } from "../../features/ui/uiSlice";
import { useReducedMotionPreference } from "../../motion/system";
import { getErrorMessage } from "../../utils/errors";

export default function ForgotPasswordPage() {
  const dispatch = useAppDispatch();
  const reducedMotion = useReducedMotionPreference();
  const [email, setEmail] = useState("");
  const [submittedEmail, setSubmittedEmail] = useState<string | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [forgotPassword, { isLoading }] = useForgotPasswordMutation();

  const stepVariants = useMemo(() => createAuthStepVariants(reducedMotion), [reducedMotion]);

  const onSubmit = async (event: FormEvent) => {
    event.preventDefault();
    setErrorMessage(null);
    const normalized = email.trim();
    if (!normalized || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(normalized)) {
      setErrorMessage("Enter a valid email address.");
      return;
    }

    try {
      await forgotPassword({ email: normalized }).unwrap();
      setSubmittedEmail(normalized);
      dispatch(
        pushToast({
          title: "If an account exists, reset instructions were sent",
          tone: "info"
        })
      );
    } catch (error) {
      setErrorMessage(getErrorMessage(error, "Could not process password reset request."));
    }
  };

  if (submittedEmail) {
    return (
      <motion.div
        key="submitted"
        custom={1}
        variants={stepVariants}
        initial="initial"
        animate="animate"
      >
          <p className="text-[11px] font-semibold uppercase tracking-[0.16em] text-content-accent">
            Recovery sent
          </p>
          <h1 className="auth-heading mt-1.5 text-2xl font-semibold tracking-[-0.02em] text-content-primary">
            Check your inbox
          </h1>
          <p className="auth-subcopy mt-1.5 text-sm leading-6 text-content-secondary">
            If an Upwrite account is registered for{" "}
            <span className="font-medium text-content-primary">{submittedEmail}</span>, we sent a single-use reset
            link that expires in 30 minutes.
          </p>

          <div className="mt-5 flex items-start gap-2.5 rounded-lg border border-subtle bg-surface-subtle px-3.5 py-3 text-xs leading-5 text-content-secondary">
            <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-content-accent" aria-hidden="true" />
            <span>Check spam or promotions if the email does not arrive within a minute.</span>
          </div>

          <div className="auth-section-gap auth-stack mt-6 flex flex-col gap-2.5">
            <Button
              type="button"
              variant="secondary"
              size="lg"
              className="auth-control w-full"
              onClick={() => {
                setSubmittedEmail(null);
                setErrorMessage(null);
              }}
            >
              Try a different email
            </Button>
            <Link
              to="/login"
              className="mt-1 inline-flex items-center justify-center gap-1.5 text-sm font-medium text-content-accent hover:underline"
            >
              <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
              Back to login
            </Link>
          </div>
      </motion.div>
    );
  }

  return (
    <motion.div
      key="request"
      custom={-1}
          variants={stepVariants}
          initial="initial"
          animate="animate"
          exit="exit"
        >
          <p className="text-[11px] font-semibold uppercase tracking-[0.16em] text-content-accent">
            Account recovery
          </p>
          <h1 className="mt-2 text-[30px] font-semibold leading-[1.15] tracking-[-0.025em] text-content-primary sm:text-[32px]">
            Reset your password
          </h1>
          <p className="mt-2 text-[15px] leading-6 text-content-secondary">
            Enter your account email and we will send a single-use link to choose a new password.
          </p>

          <form method="POST" onSubmit={onSubmit} noValidate className="auth-section-gap mt-6 space-y-4">
            <AuthField
              label="Email address"
              name="email"
              type="email"
              autoComplete="email"
              spellCheck={false}
              autoFocus
              value={email}
              onChange={(event) => {
                setEmail(event.target.value);
                if (errorMessage) setErrorMessage(null);
              }}
              placeholder="you@example.com"
              error={errorMessage}
              disabled={isLoading}
              required
            />

            <Button type="submit" className="auth-control w-full" size="lg" loading={isLoading}>
              {isLoading ? "Sending reset link…" : "Send reset link"}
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
