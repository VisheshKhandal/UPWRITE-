import { useMemo, useState } from "react";
import { Link, useLocation, useNavigate } from "react-router-dom";
import { motion } from "framer-motion";
import { ArrowLeft } from "lucide-react";
import { useAppSelector } from "../../app/hooks";
import { AuthSuccessState } from "../../components/auth/AuthSuccessState";
import { AUTH_TRANSITION, createAuthStepVariants } from "../../components/auth/authMotion";
import { EmailVerificationOtpForm } from "../../components/auth/EmailVerificationOtpForm";
import { Button } from "../../components/ui/Button";
import { buildResumeNavigationState, consumeAuthIntent } from "../../features/auth/authIntent";
import { useReducedMotionPreference } from "../../motion/system";
import type { User } from "../../types/models";

interface VerifyLocationState {
  fromRegister?: boolean;
  verificationToken?: string;
  email?: string;
  verificationEmailSent?: boolean;
  cooldownSeconds?: number;
  intentPath?: string;
}

const PENDING_VERIFICATION_KEY = "upwrite_pending_verification";

const readPendingVerification = (): VerifyLocationState | null => {
  try {
    const raw = sessionStorage.getItem(PENDING_VERIFICATION_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as VerifyLocationState;
    return parsed?.verificationToken ? parsed : null;
  } catch {
    return null;
  }
};

export default function VerifyEmailPage() {
  const navigate = useNavigate();
  const location = useLocation();
  const reducedMotion = useReducedMotionPreference();
  const { accessToken, initialized, user } = useAppSelector((state) => state.auth);
  const [verifiedUser, setVerifiedUser] = useState<User | null>(null);

  const locationState = (location.state as VerifyLocationState | null) ?? null;
  const pending = useMemo(
    () => (locationState?.verificationToken ? locationState : readPendingVerification()),
    [locationState]
  );

  const stepVariants = useMemo(() => createAuthStepVariants(reducedMotion), [reducedMotion]);

  if (!initialized && !pending?.verificationToken) {
    return (
      <div className="grid min-h-[200px] place-items-center">
        <div className="h-7 w-7 animate-spin rounded-full border-2 border-subtle border-t-accent" />
      </div>
    );
  }

  const activeUser = verifiedUser ?? user;
  const hasVerificationSession = Boolean(pending?.verificationToken);

  if ((!accessToken || !user) && !hasVerificationSession && !verifiedUser) {
    return (
      <div>
        <p className="text-[11px] font-semibold uppercase tracking-[0.16em] text-content-accent">
          Email verification
        </p>
        <h1 className="auth-heading mt-1.5 text-2xl font-semibold tracking-[-0.02em] text-content-primary">
          Verify your email
        </h1>
        <p className="auth-subcopy mt-1.5 text-sm leading-6 text-content-secondary">
          Log in to your Upwrite account to enter or resend your 6-digit verification code.
        </p>
        <div className="auth-section-gap mt-6 flex flex-col gap-2.5">
          <Button
            type="button"
            size="lg"
            className="auth-control w-full"
            onClick={() => navigate("/login", { state: { from: location } })}
          >
            Log in to verify
          </Button>
          <Link
            to="/register"
            className="mt-1 text-center text-sm font-medium text-content-accent hover:underline"
          >
            Create a new account
          </Link>
        </div>
      </div>
    );
  }

  const nextDestination = () => {
    const intent = consumeAuthIntent();
    if (intent?.path) {
      navigate(intent.path, { replace: true, state: buildResumeNavigationState(intent) });
      return;
    }
    if (pending?.intentPath) {
      navigate(pending.intentPath, { replace: true });
      return;
    }
    if ((activeUser as { introCompleted?: boolean } | null)?.introCompleted === false) {
      navigate("/intro", { replace: true });
      return;
    }
    navigate("/", { replace: true });
  };

  const displayEmail = user?.email ?? pending?.email;
  const isVerified = Boolean(activeUser?.emailVerified || verifiedUser);
  const firstName = activeUser?.name?.trim().split(/\s+/)[0];

  if (isVerified) {
    return (
      <motion.div
        key="verified"
        variants={stepVariants}
        initial="initial"
        animate="animate"
        transition={AUTH_TRANSITION.step(reducedMotion)}
      >
        <AuthSuccessState
          heading="You're all set."
          description={
            firstName
              ? `Welcome to Upwrite, ${firstName}. Preparing your workspace…`
              : "Your email is confirmed. Preparing your Upwrite workspace…"
          }
          onComplete={nextDestination}
          navigateDelayMs={950}
        />
      </motion.div>
    );
  }

  return (
    <motion.div
      key="otp-entry"
      variants={stepVariants}
      initial="initial"
      animate="animate"
    >
          <p className="text-[11px] font-semibold uppercase tracking-[0.16em] text-content-accent">
            Email verification
          </p>
          <h1 className="mt-2 text-[30px] font-semibold leading-[1.15] tracking-[-0.025em] text-content-primary sm:text-[32px]">
            Confirm your email
          </h1>
          <p className="mt-2 text-[15px] leading-6 text-content-secondary">
            Enter the single-use 6-digit code sent to your inbox to activate your workspace.
          </p>

          <div className="auth-section-gap mt-6">
            <EmailVerificationOtpForm
              email={displayEmail}
              verificationToken={pending?.verificationToken}
              initialCooldownSeconds={pending?.cooldownSeconds ?? 0}
              initialSent={pending?.verificationEmailSent ?? true}
              onVerified={(nextUser) => setVerifiedUser(nextUser)}
            />
          </div>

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
