import { FormEvent, useEffect, useMemo, useRef, useState } from "react";
import { Link, useLocation, useNavigate } from "react-router-dom";
import { motion } from "framer-motion";
import { AlertCircle, ArrowLeft, Check, Mail, RefreshCcw } from "lucide-react";
import { useAppDispatch } from "../../app/hooks";
import { AuthField } from "../../components/auth/AuthField";
import { AuthSuccessState } from "../../components/auth/AuthSuccessState";
import {
  createAuthEntranceContainer,
  createAuthEntranceItem,
  createAuthStepVariants
} from "../../components/auth/authMotion";
import { OtpSlotInput, type OtpVisualStatus } from "../../components/auth/OtpSlotInput";
import { SocialLoginButton, type SocialProvider } from "../../components/auth/SocialLoginButton";
import { Button } from "../../components/ui/Button";
import {
  useLoginMutation,
  useRequestEmailLoginMutation,
  useResendEmailLoginMutation,
  useVerifyEmailLoginMutation,
  useVerifyTwoFactorLoginMutation
} from "../../features/auth/authApi";
import { buildResumeNavigationState, consumeAuthIntent } from "../../features/auth/authIntent";
import { setCredentials, setInitialized } from "../../features/auth/authSlice";
import { startOAuth } from "../../features/auth/oauth";
import { pushToast, setTheme } from "../../features/ui/uiSlice";
import { MOTION_DURATION, MOTION_EASE, useReducedMotionPreference } from "../../motion/system";
import { baseApi } from "../../services/baseApi";
import type { User } from "../../types/models";
import { cn } from "../../utils/cn";
import { getErrorMessage } from "../../utils/errors";

type LoginViewStep = "credentials" | "email-request" | "email-otp" | "two-factor";

interface PendingEmailLogin {
  email: string;
  challengeToken: string;
  expiresAt: number;
  cooldownUntil: number;
}

const EMAIL_LOGIN_STORAGE_KEY = "upwrite_pending_email_login";

const maskEmailAddress = (email: string) => {
  const trimmed = email.trim();
  const [local, domain] = trimmed.split("@");
  if (!local || !domain) return trimmed;
  const visible = local.slice(0, Math.min(2, local.length));
  return `${visible}${"*".repeat(Math.max(2, Math.min(5, local.length - visible.length + 2)))}@${domain}`;
};

const readPendingEmailLogin = (): PendingEmailLogin | null => {
  try {
    const raw = sessionStorage.getItem(EMAIL_LOGIN_STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as PendingEmailLogin;
    if (!parsed?.challengeToken || !parsed?.email || parsed.expiresAt <= Date.now()) {
      sessionStorage.removeItem(EMAIL_LOGIN_STORAGE_KEY);
      return null;
    }
    return parsed;
  } catch {
    return null;
  }
};

const writePendingEmailLogin = (payload: PendingEmailLogin | null) => {
  try {
    if (!payload) {
      sessionStorage.removeItem(EMAIL_LOGIN_STORAGE_KEY);
      return;
    }
    sessionStorage.setItem(EMAIL_LOGIN_STORAGE_KEY, JSON.stringify(payload));
  } catch {
    // Ignore storage quota or private browsing errors.
  }
};

export default function LoginPage() {
  const dispatch = useAppDispatch();
  const navigate = useNavigate();
  const location = useLocation();
  const reducedMotion = useReducedMotionPreference();
  const otpInputRef = useRef<HTMLInputElement | null>(null);
  const emailInputRef = useRef<HTMLInputElement | null>(null);
  const twoFactorInputRef = useRef<HTMLInputElement | null>(null);
  const otpConfirmTimerRef = useRef<number | null>(null);
  const loginCompletedRef = useRef(false);

  const [login, { isLoading }] = useLoginMutation();
  const [verifyTwoFactor, verifyState] = useVerifyTwoFactorLoginMutation();
  const [requestEmailLogin, requestEmailState] = useRequestEmailLoginMutation();
  const [resendEmailLogin, resendEmailState] = useResendEmailLoginMutation();
  const [verifyEmailLogin, verifyEmailState] = useVerifyEmailLoginMutation();

  const initialPending = readPendingEmailLogin();

  const [step, setStep] = useState<LoginViewStep>(initialPending ? "email-otp" : "credentials");
  const [direction, setDirection] = useState(1);
  const [emailOrUsername, setEmailOrUsername] = useState("");
  const [password, setPassword] = useState("");
  const [credentialsError, setCredentialsError] = useState<string | null>(null);
  const [oauthLoading, setOauthLoading] = useState<SocialProvider | null>(null);

  const [challengeToken, setChallengeToken] = useState<string | null>(null);
  const [twoFactorCode, setTwoFactorCode] = useState("");
  const [twoFactorError, setTwoFactorError] = useState<string | null>(null);

  const [codeEmail, setCodeEmail] = useState(initialPending?.email ?? "");
  const [emailChallengeToken, setEmailChallengeToken] = useState<string | null>(
    initialPending?.challengeToken ?? null
  );
  const [emailOtpCode, setEmailOtpCode] = useState("");
  const [emailLoginError, setEmailLoginError] = useState<string | null>(null);
  const [emailLoginStatus, setEmailLoginStatus] = useState<string | null>(null);
  const [emailOtpErrorCount, setEmailOtpErrorCount] = useState(0);
  const [emailOtpConfirmed, setEmailOtpConfirmed] = useState(false);
  const [emailCooldown, setEmailCooldown] = useState(() =>
    initialPending ? Math.max(0, Math.ceil((initialPending.cooldownUntil - Date.now()) / 1000)) : 0
  );
  const [loginSuccessPayload, setLoginSuccessPayload] = useState<{ accessToken: string; user: User } | null>(null);

  const locationState = location.state as { from?: { pathname?: string; search?: string; hash?: string } } | null;
  const rawFrom = `${locationState?.from?.pathname ?? "/"}${locationState?.from?.search ?? ""}${locationState?.from?.hash ?? ""}`;
  const from = /^\/(login|register|forgot-password|reset-password|verify-email)(?:[/?#]|$)/.test(rawFrom)
    ? "/"
    : rawFrom;

  const stepVariants = useMemo(() => createAuthStepVariants(reducedMotion), [reducedMotion]);
  const entranceContainer = useMemo(() => createAuthEntranceContainer(reducedMotion), [reducedMotion]);
  const entranceItem = useMemo(() => createAuthEntranceItem(reducedMotion), [reducedMotion]);

  useEffect(() => {
    const onPageShow = () => setOauthLoading(null);
    window.addEventListener("pageshow", onPageShow);
    return () => window.removeEventListener("pageshow", onPageShow);
  }, []);

  useEffect(() => {
    return () => {
      if (otpConfirmTimerRef.current !== null) {
        window.clearTimeout(otpConfirmTimerRef.current);
      }
    };
  }, []);

  useEffect(() => {
    if (emailCooldown <= 0 || emailOtpConfirmed || loginSuccessPayload) return;
    const timer = window.setInterval(() => {
      setEmailCooldown((prev) => (prev <= 1 ? 0 : prev - 1));
    }, 1000);
    return () => window.clearInterval(timer);
  }, [emailCooldown, emailOtpConfirmed, loginSuccessPayload]);

  const goStep = (next: LoginViewStep, dir: number) => {
    setDirection(dir);
    setStep(next);
  };

  const completeLogin = (result: { accessToken: string; user: User }) => {
    if (loginCompletedRef.current) return;
    if (!result?.accessToken || !result?.user) {
      setLoginSuccessPayload(null);
      setEmailOtpConfirmed(false);
      setEmailLoginError("Authentication response was incomplete. Please sign in again.");
      return;
    }
    loginCompletedRef.current = true;
    writePendingEmailLogin(null);
    dispatch(baseApi.util.resetApiState());
    dispatch(setCredentials({ accessToken: result.accessToken, user: result.user }));
    dispatch(setTheme(result.user.appearanceSettings?.theme ?? "system"));
    dispatch(setInitialized(true));
    dispatch(pushToast({ title: "Welcome back", tone: "success" }));
    const intent = consumeAuthIntent();
    const destination = intent?.path ?? from;
    navigate(destination, { replace: true, state: buildResumeNavigationState(intent) });
  };

  useEffect(() => {
    if (!loginSuccessPayload || loginCompletedRef.current) return;
    // Failsafe guarantee: navigation never depends solely on animation lifecycle.
    const failsafeTimer = window.setTimeout(() => {
      completeLogin(loginSuccessPayload);
    }, reducedMotion ? 350 : 1300);
    return () => window.clearTimeout(failsafeTimer);
  });

  const routeToEmailVerification = (payload: {
    verificationToken: string;
    email: string;
    verificationEmailSent?: boolean;
    cooldownSeconds?: number;
  }) => {
    writePendingEmailLogin(null);
    const pendingPayload = {
      verificationToken: payload.verificationToken,
      email: payload.email,
      verificationEmailSent: payload.verificationEmailSent ?? false,
      cooldownSeconds: payload.cooldownSeconds ?? 0,
      intentPath: from !== "/login" ? from : undefined
    };
    try {
      sessionStorage.setItem("upwrite_pending_verification", JSON.stringify(pendingPayload));
    } catch {
      // Ignore storage errors.
    }
    dispatch(pushToast({ title: "Verify your email address to continue", tone: "info" }));
    navigate("/verify-email", { replace: true, state: pendingPayload });
  };

  const onOAuthClick = (provider: SocialProvider) => {
    if (oauthLoading || isLoading) return;
    setOauthLoading(provider);
    window.setTimeout(() => {
      startOAuth(provider, /^\/admin(?:[/?#]|$)/.test(from) ? from : undefined);
    }, reducedMotion ? 0 : 120);
  };

  const onSubmit = async (event: FormEvent) => {
    event.preventDefault();
    setCredentialsError(null);
    if (!emailOrUsername.trim() || !password) {
      setCredentialsError("Enter your email or username and password.");
      return;
    }

    try {
      const result = await login({ emailOrUsername, password }).unwrap();
      if ("requiresEmailVerification" in result) {
        routeToEmailVerification(result);
        return;
      }
      if ("requiresTwoFactor" in result) {
        setChallengeToken(result.challengeToken);
        setTwoFactorCode("");
        setTwoFactorError(null);
        goStep("two-factor", 1);
        window.setTimeout(() => twoFactorInputRef.current?.focus(), 60);
        return;
      }
      if (!result.accessToken || !result.user) {
        setCredentialsError("Authentication response was incomplete. Please try again.");
        return;
      }
      setLoginSuccessPayload(result);
    } catch (error) {
      setCredentialsError(getErrorMessage(error, "Invalid credentials. Check your details and try again."));
    }
  };

  const onVerifyTwoFactor = async (event: FormEvent) => {
    event.preventDefault();
    setTwoFactorError(null);
    if (!challengeToken) return;
    if (!twoFactorCode.trim()) {
      setTwoFactorError("Enter your 6-digit authenticator code or a backup code.");
      return;
    }

    try {
      const result = await verifyTwoFactor({ challengeToken, code: twoFactorCode }).unwrap();
      if ("requiresEmailVerification" in result) {
        routeToEmailVerification(result);
        return;
      }
      if (!result.accessToken || !result.user) {
        setTwoFactorError("Authentication response was incomplete. Please try again.");
        return;
      }
      setLoginSuccessPayload(result);
    } catch (error) {
      setTwoFactorError(getErrorMessage(error, "Invalid two-factor authentication code."));
    }
  };

  const onRequestEmailCode = async (event: FormEvent) => {
    event.preventDefault();
    setEmailLoginError(null);
    setEmailLoginStatus(null);
    const trimmedEmail = codeEmail.trim().toLowerCase();
    if (!trimmedEmail || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(trimmedEmail)) {
      setEmailLoginError("Enter a valid email address.");
      emailInputRef.current?.focus();
      return;
    }

    try {
      const res = await requestEmailLogin({ email: trimmedEmail }).unwrap();
      const cooldownSec = res.cooldownSeconds || 60;
      const expiresAt = Date.now() + (res.expiresMinutes || 10) * 60 * 1000;
      const cooldownUntil = Date.now() + cooldownSec * 1000;

      setCodeEmail(trimmedEmail);
      setEmailChallengeToken(res.challengeToken);
      setEmailOtpCode("");
      setEmailOtpConfirmed(false);
      setEmailCooldown(cooldownSec);
      setEmailLoginStatus(null);
      writePendingEmailLogin({
        email: trimmedEmail,
        challengeToken: res.challengeToken,
        expiresAt,
        cooldownUntil
      });
      goStep("email-otp", 1);
      window.setTimeout(() => otpInputRef.current?.focus(), 60);
    } catch (error) {
      setEmailLoginError(getErrorMessage(error, "Could not send a sign-in code right now."));
    }
  };

  const onResendEmailCode = async () => {
    if (emailCooldown > 0 || resendEmailState.isLoading || emailOtpConfirmed) return;
    setEmailLoginError(null);
    setEmailLoginStatus(null);

    try {
      const res = emailChallengeToken
        ? await resendEmailLogin({ challengeToken: emailChallengeToken }).unwrap()
        : await requestEmailLogin({ email: codeEmail.trim().toLowerCase() }).unwrap();

      const cooldownSec = res.cooldownSeconds || 60;
      const expiresAt = Date.now() + (res.expiresMinutes || 10) * 60 * 1000;
      const cooldownUntil = Date.now() + cooldownSec * 1000;

      setEmailChallengeToken(res.challengeToken);
      setEmailOtpCode("");
      setEmailCooldown(cooldownSec);
      setEmailLoginStatus("If eligible, a fresh 6-digit code was sent to your email.");
      writePendingEmailLogin({
        email: codeEmail.trim().toLowerCase(),
        challengeToken: res.challengeToken,
        expiresAt,
        cooldownUntil
      });
      otpInputRef.current?.focus();
    } catch (error) {
      const status = (error as { status?: number } | undefined)?.status;
      if (status === 401) {
        writePendingEmailLogin(null);
        setEmailChallengeToken(null);
      }
      setEmailLoginError(getErrorMessage(error, "Could not resend sign-in code."));
    }
  };

  const onVerifyEmailOtp = async (event: FormEvent) => {
    event.preventDefault();
    if (emailOtpConfirmed || verifyEmailState.isLoading) return;
    setEmailLoginError(null);
    setEmailLoginStatus(null);

    if (!emailChallengeToken) {
      setEmailLoginError("Your sign-in session expired. Request a new code.");
      return;
    }

    if (!/^\d{6}$/.test(emailOtpCode)) {
      setEmailLoginError("Enter all 6 digits from your sign-in email.");
      setEmailOtpErrorCount((prev) => prev + 1);
      otpInputRef.current?.focus();
      return;
    }

    try {
      const result = await verifyEmailLogin({
        challengeToken: emailChallengeToken,
        code: emailOtpCode
      }).unwrap();

      writePendingEmailLogin(null);

      if ("requiresTwoFactor" in result) {
        setChallengeToken(result.challengeToken);
        setTwoFactorCode("");
        setTwoFactorError(null);
        goStep("two-factor", 1);
        window.setTimeout(() => twoFactorInputRef.current?.focus(), 60);
        return;
      }

      if (!result.accessToken || !result.user) {
        setEmailOtpConfirmed(false);
        setEmailLoginError("Authentication response was incomplete. Please try again.");
        return;
      }

      setEmailOtpConfirmed(true);
      if (otpConfirmTimerRef.current !== null) {
        window.clearTimeout(otpConfirmTimerRef.current);
      }
      otpConfirmTimerRef.current = window.setTimeout(
        () => setLoginSuccessPayload(result),
        reducedMotion ? 80 : 280
      );
    } catch (error) {
      const message = getErrorMessage(error, "This sign-in code is invalid or has expired.");
      const status = (error as { status?: number } | undefined)?.status;
      if (status === 401) {
        writePendingEmailLogin(null);
        setEmailChallengeToken(null);
      }
      setEmailLoginError(message);
      setEmailOtpErrorCount((prev) => prev + 1);
      otpInputRef.current?.focus();
    }
  };

  const resetToCredentials = () => {
    writePendingEmailLogin(null);
    setChallengeToken(null);
    setTwoFactorCode("");
    setTwoFactorError(null);
    setEmailChallengeToken(null);
    setEmailOtpCode("");
    setEmailLoginError(null);
    setEmailLoginStatus(null);
    setEmailOtpConfirmed(false);
    setLoginSuccessPayload(null);
    goStep("credentials", -1);
  };

  const needsNewEmailChallenge = Boolean(
    emailLoginError && /expired|no longer valid|request a new|too many/i.test(emailLoginError)
  );
  const emailOtpStatus: OtpVisualStatus = emailOtpConfirmed
    ? "success"
    : verifyEmailState.isLoading
      ? "verifying"
      : emailLoginError
        ? "error"
        : "idle";
  const anyAuthBusy = Boolean(oauthLoading) || isLoading;

  const firstName = loginSuccessPayload?.user.name?.trim().split(/\s+/)[0];

  if (loginSuccessPayload) {
    return (
      <motion.div
        key="auth-success"
        custom={1}
        variants={stepVariants}
        initial="initial"
        animate="animate"
      >
        <AuthSuccessState
          heading="You're verified."
          description={
            firstName
              ? `Welcome back to Upwrite, ${firstName}.`
              : "Welcome back to your Upwrite workspace."
          }
          onComplete={() => completeLogin(loginSuccessPayload)}
          navigateDelayMs={850}
        />
      </motion.div>
    );
  }

  if (step === "two-factor") {
    return (
      <motion.div
        key="two-factor"
        custom={direction}
        variants={stepVariants}
        initial="initial"
        animate="animate"
      >
          <p className="text-[11px] font-semibold uppercase tracking-[0.16em] text-content-accent">
            Security check
          </p>
          <h1 className="auth-heading mt-1.5 text-2xl font-semibold tracking-[-0.02em] text-content-primary">
            Two-factor verification
          </h1>
          <p className="auth-subcopy mt-1.5 text-sm leading-6 text-content-secondary">
            Enter the 6-digit code from your authenticator app or one of your backup codes.
          </p>
          <form method="POST" onSubmit={onVerifyTwoFactor} noValidate className="auth-section-gap mt-5 space-y-4">
            <AuthField
              ref={twoFactorInputRef}
              label="Authenticator or backup code"
              autoComplete="one-time-code"
              inputMode="text"
              value={twoFactorCode}
              onChange={(event) => {
                setTwoFactorCode(event.target.value);
                if (twoFactorError) setTwoFactorError(null);
              }}
              placeholder="000000 or backup code"
              maxLength={20}
              error={twoFactorError}
              required
            />
            <div className="auth-stack flex flex-col gap-2.5 pt-0.5">
              <Button type="submit" className="auth-control w-full" size="lg" loading={verifyState.isLoading}>
                {verifyState.isLoading ? "Verifying…" : "Verify and log in"}
              </Button>
              <Button
                type="button"
                variant="ghost"
                className="auth-control w-full"
                onClick={resetToCredentials}
              >
                <ArrowLeft className="h-4 w-4" aria-hidden="true" />
                Back to login
              </Button>
            </div>
          </form>
      </motion.div>
    );
  }

  if (step === "email-request") {
    return (
      <motion.div
        key="email-request"
        custom={direction}
        variants={stepVariants}
        initial="initial"
        animate="animate"
      >
          <p className="text-[11px] font-semibold uppercase tracking-[0.16em] text-content-accent">
            Continue with Email
          </p>
          <h1 className="mt-2 text-[30px] font-semibold leading-[1.15] tracking-[-0.025em] text-content-primary sm:text-[32px]">
            Sign in with a code
          </h1>
          <p className="mt-2 text-[15px] leading-6 text-content-secondary">
            Enter the verified email address of your existing Upwrite account.
          </p>
          <form method="POST" onSubmit={onRequestEmailCode} noValidate className="auth-section-gap mt-6 space-y-4">
            <AuthField
              ref={emailInputRef}
              label="Email address"
              name="email"
              type="email"
              autoComplete="username"
              spellCheck={false}
              autoFocus
              placeholder="you@example.com"
              value={codeEmail}
              onChange={(event) => {
                setCodeEmail(event.target.value);
                if (emailLoginError) setEmailLoginError(null);
              }}
              error={emailLoginError}
              required
            />
            <div className="auth-stack flex flex-col gap-2.5 pt-0.5">
              <Button
                type="submit"
                className="auth-control w-full"
                size="lg"
                loading={requestEmailState.isLoading}
              >
                {requestEmailState.isLoading ? "Sending login code…" : "Send login code"}
              </Button>
              <Button
                type="button"
                variant="ghost"
                className="auth-control w-full"
                disabled={requestEmailState.isLoading}
                onClick={resetToCredentials}
              >
                <ArrowLeft className="h-4 w-4" aria-hidden="true" />
                Back to password login
              </Button>
            </div>
          </form>
          <div className="auth-section-gap mt-5 border-t border-subtle pt-4 text-xs text-content-muted">
            New to Upwrite?{" "}
            <Link to="/register" className="font-medium text-content-accent hover:underline">
              Create an account
            </Link>
          </div>
      </motion.div>
    );
  }

  if (step === "email-otp") {
    return (
      <motion.div
        key="email-otp"
        custom={direction}
        variants={stepVariants}
        initial="initial"
        animate="animate"
      >
          <p className="text-[11px] font-semibold uppercase tracking-[0.16em] text-content-accent">
            Continue with Email
          </p>
          <h1 className="mt-2 text-[30px] font-semibold leading-[1.15] tracking-[-0.025em] text-content-primary sm:text-[32px]">
            Enter your sign-in code
          </h1>
          <p className="mt-2 text-[15px] leading-6 text-content-secondary">
            If <span className="font-medium text-content-primary">{maskEmailAddress(codeEmail)}</span> matches a
            verified Upwrite account, a single-use code was sent.
          </p>

          <form method="POST" onSubmit={onVerifyEmailOtp} noValidate className="auth-section-gap mt-6 space-y-4">
            <OtpSlotInput
              label="Sign-in code"
              inputRef={otpInputRef}
              autoFocus
              value={emailOtpCode}
              onChange={(next) => {
                setEmailOtpCode(next);
                if (emailLoginError) setEmailLoginError(null);
              }}
              disabled={verifyEmailState.isLoading || emailOtpConfirmed}
              status={emailOtpStatus}
              errorMessage={emailLoginError}
              statusMessage={emailLoginStatus}
              errorCount={emailOtpErrorCount}
              hint="Valid for 10 minutes. Unverified local accounts must verify in Settings first."
            />

            <div className="auth-stack flex flex-col gap-2.5 pt-0.5">
              <Button
                type="submit"
                variant={emailOtpConfirmed ? "primary" : needsNewEmailChallenge ? "secondary" : "primary"}
                className={cn(
                  "auth-control w-full transition-colors duration-200",
                  emailOtpConfirmed && "!bg-emerald-600 !text-white dark:!bg-emerald-500 dark:!text-ink-950"
                )}
                size="lg"
                loading={verifyEmailState.isLoading && !emailOtpConfirmed}
                disabled={emailOtpCode.length !== 6 || !emailChallengeToken || emailOtpConfirmed}
              >
                {emailOtpConfirmed ? (
                  <span className="inline-flex items-center gap-1.5">
                    <Check className="h-4 w-4" aria-hidden="true" />
                    Verified successfully
                  </span>
                ) : verifyEmailState.isLoading ? (
                  "Verifying code…"
                ) : (
                  "Verify and continue"
                )}
              </Button>

              <Button
                type="button"
                variant={needsNewEmailChallenge ? "primary" : "secondary"}
                size="lg"
                className="auth-control w-full"
                loading={resendEmailState.isLoading || requestEmailState.isLoading}
                disabled={emailCooldown > 0 || verifyEmailState.isLoading || emailOtpConfirmed}
                onClick={onResendEmailCode}
              >
                <RefreshCcw
                  className={cn(
                    "h-3.5 w-3.5",
                    (resendEmailState.isLoading || requestEmailState.isLoading) && "animate-spin"
                  )}
                  aria-hidden="true"
                />
                <span className="tabular-nums">
                  {emailCooldown > 0 ? `Resend code in ${emailCooldown}s` : "Resend code"}
                </span>
              </Button>
            </div>
          </form>

          <div className="auth-section-gap mt-5 flex flex-wrap items-center justify-between gap-2 border-t border-subtle pt-4 text-xs text-content-muted">
            <button
              type="button"
              disabled={verifyEmailState.isLoading || emailOtpConfirmed}
              onClick={() => {
                writePendingEmailLogin(null);
                setEmailChallengeToken(null);
                setEmailOtpCode("");
                setEmailLoginError(null);
                setEmailLoginStatus(null);
                goStep("email-request", -1);
                window.setTimeout(() => emailInputRef.current?.focus(), 60);
              }}
              className="font-medium text-content-secondary transition-colors hover:text-content-accent disabled:opacity-50"
            >
              Change email
            </button>
            <button
              type="button"
              disabled={verifyEmailState.isLoading || emailOtpConfirmed}
              onClick={resetToCredentials}
              className="font-medium text-content-accent hover:underline disabled:opacity-50"
            >
              Use password instead
            </button>
          </div>
      </motion.div>
    );
  }

  return (
    <motion.div
      key="credentials"
      variants={entranceContainer}
          initial="hidden"
          animate="visible"
          exit={reducedMotion ? { opacity: 0 } : { opacity: 0, x: -12, transition: { duration: 0.2 } }}
        >
          <motion.div variants={entranceItem}>
            <h1 className="text-[30px] font-semibold leading-[1.15] tracking-[-0.025em] text-content-primary sm:text-[32px]">
              Welcome back
            </h1>
            <p className="mt-2 text-[15px] leading-6 text-content-secondary">
              Return to your reading, notes, and published thinking.
            </p>
          </motion.div>

          <form method="POST" onSubmit={onSubmit} noValidate className="auth-section-gap mt-6 space-y-4">
            <motion.div variants={entranceItem}>
              <AuthField
                label="Email or username"
                name="emailOrUsername"
                autoComplete="username"
                spellCheck={false}
                autoCorrect="off"
                autoCapitalize="none"
                enterKeyHint="next"
                value={emailOrUsername}
                onChange={(event) => {
                  setEmailOrUsername(event.target.value);
                  if (credentialsError) setCredentialsError(null);
                }}
                placeholder="you@example.com or handle"
                disabled={anyAuthBusy}
                required
              />
            </motion.div>

            <motion.div variants={entranceItem}>
              <AuthField
                label="Password"
                name="password"
                type="password"
                autoComplete="current-password"
                enterKeyHint="done"
                enablePasswordToggle
                labelRight={
                  <Link
                    to="/forgot-password"
                    className="text-[13px] font-medium text-content-muted transition-colors hover:text-content-accent"
                  >
                    Forgot password?
                  </Link>
                }
                value={password}
                onChange={(event) => {
                  setPassword(event.target.value);
                  if (credentialsError) setCredentialsError(null);
                }}
                placeholder="Enter your password"
                disabled={anyAuthBusy}
                required
              />
            </motion.div>

            {credentialsError ? (
              <p role="alert" className="flex items-start gap-1.5 text-xs font-medium text-red-600 dark:text-red-400">
                <AlertCircle className="mt-0.5 h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                <span>{credentialsError}</span>
              </p>
            ) : null}

            <motion.div variants={entranceItem} className="pt-1">
              <Button
                type="submit"
                className="h-11 w-full rounded-lg text-[15px] font-semibold"
                size="lg"
                loading={isLoading}
                disabled={Boolean(oauthLoading)}
              >
                {isLoading ? "Logging in…" : "Log in"}
              </Button>
            </motion.div>
          </form>

          <motion.div
            variants={entranceItem}
            className="auth-divider my-6 flex items-center gap-3 text-[11px] font-semibold uppercase tracking-[0.16em] text-content-muted"
          >
            <span className="h-px flex-1 bg-border-subtle" />
            <span>or</span>
            <span className="h-px flex-1 bg-border-subtle" />
          </motion.div>

          <motion.div variants={entranceItem} className="grid gap-3">
            <Button
              type="button"
              variant="secondary"
              size="lg"
              disabled={anyAuthBusy}
              className="h-11 w-full rounded-lg border-border-accent/70 bg-accent-subtle/40 text-sm font-semibold text-content-primary hover:border-accent hover:bg-accent-subtle"
              onClick={() => {
                setEmailLoginError(null);
                setEmailLoginStatus(null);
                if (!codeEmail && emailOrUsername.includes("@")) {
                  setCodeEmail(emailOrUsername.trim());
                }
                goStep("email-request", 1);
                window.setTimeout(() => emailInputRef.current?.focus(), 60);
              }}
            >
              <Mail className="h-4 w-4 text-content-accent" aria-hidden="true" />
              <span>Continue with Email</span>
            </Button>

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <SocialLoginButton
                provider="google"
                loading={oauthLoading === "google"}
                disabled={anyAuthBusy}
                onClick={() => onOAuthClick("google")}
              />
              <SocialLoginButton
                provider="github"
                loading={oauthLoading === "github"}
                disabled={anyAuthBusy}
                onClick={() => onOAuthClick("github")}
              />
            </div>
          </motion.div>

          <motion.p variants={entranceItem} className="auth-section-gap mt-6 text-sm text-content-secondary">
            New to Upwrite?{" "}
            <Link to="/register" className="font-semibold text-content-accent hover:underline">
              Create account
            </Link>
          </motion.p>
    </motion.div>
  );
}
