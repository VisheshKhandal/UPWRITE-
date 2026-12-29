import { FormEvent, useEffect, useMemo, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { motion } from "framer-motion";
import { AlertCircle } from "lucide-react";
import { useAppDispatch } from "../../app/hooks";
import { AuthField } from "../../components/auth/AuthField";
import {
  createAuthEntranceContainer,
  createAuthEntranceItem
} from "../../components/auth/authMotion";
import {
  evaluatePasswordStrength,
  PasswordStrengthIndicator
} from "../../components/auth/PasswordStrengthIndicator";
import { SocialLoginButton, type SocialProvider } from "../../components/auth/SocialLoginButton";
import { Button } from "../../components/ui/Button";
import { useRegisterMutation } from "../../features/auth/authApi";
import { buildResumeNavigationState, consumeAuthIntent } from "../../features/auth/authIntent";
import { startOAuth } from "../../features/auth/oauth";
import { pushToast } from "../../features/ui/uiSlice";
import { useReducedMotionPreference } from "../../motion/system";
import { getErrorMessage } from "../../utils/errors";

const PENDING_VERIFICATION_KEY = "upwrite_pending_verification";

export default function RegisterPage() {
  const dispatch = useAppDispatch();
  const navigate = useNavigate();
  const reducedMotion = useReducedMotionPreference();
  const [registerUser, { isLoading }] = useRegisterMutation();

  const [form, setForm] = useState({ name: "", username: "", email: "", password: "" });
  const [fieldErrors, setFieldErrors] = useState<Partial<Record<keyof typeof form, string>>>({});
  const [formError, setFormError] = useState<string | null>(null);
  const [oauthLoading, setOauthLoading] = useState<SocialProvider | null>(null);

  const entranceContainer = useMemo(() => createAuthEntranceContainer(reducedMotion), [reducedMotion]);
  const entranceItem = useMemo(() => createAuthEntranceItem(reducedMotion), [reducedMotion]);

  useEffect(() => {
    const onPageShow = () => setOauthLoading(null);
    window.addEventListener("pageshow", onPageShow);
    return () => window.removeEventListener("pageshow", onPageShow);
  }, []);

  const validateField = (key: keyof typeof form, value: string): string | undefined => {
    const trimmed = value.trim();
    if (key === "name" && trimmed.length < 2) return "Enter at least 2 characters.";
    if (key === "username" && !/^[a-zA-Z0-9_]{3,30}$/.test(trimmed)) {
      return "3-30 chars: letters, numbers, or _";
    }
    if (key === "email" && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(trimmed)) {
      return "Enter a valid email address.";
    }
    if (key === "password" && !evaluatePasswordStrength(value).valid) {
      return "Must be 8+ chars with upper, lower, and a number.";
    }
    return undefined;
  };

  const onOAuthClick = (provider: SocialProvider) => {
    if (oauthLoading || isLoading) return;
    setOauthLoading(provider);
    window.setTimeout(() => {
      startOAuth(provider);
    }, reducedMotion ? 0 : 120);
  };

  const onSubmit = async (event: FormEvent) => {
    event.preventDefault();
    setFormError(null);

    const nextErrors: Partial<Record<keyof typeof form, string>> = {
      name: validateField("name", form.name),
      username: validateField("username", form.username),
      email: validateField("email", form.email),
      password: validateField("password", form.password)
    };
    setFieldErrors(nextErrors);
    if (Object.values(nextErrors).some(Boolean)) return;

    try {
      const result = await registerUser(form).unwrap();
      const intent = consumeAuthIntent();
      const pendingPayload = {
        verificationToken: result.verificationToken,
        email: result.user.email ?? form.email,
        verificationEmailSent: result.verification?.sent ?? false,
        cooldownSeconds: result.verification?.cooldownSeconds ?? 0,
        intentPath: intent?.path
      };
      try {
        sessionStorage.setItem(PENDING_VERIFICATION_KEY, JSON.stringify(pendingPayload));
      } catch {
        // Ignore storage errors; router state still carries verificationToken.
      }
      dispatch(
        pushToast({
          title: result.verification?.sent
            ? "Account created — check your email for a 6-digit code"
            : "Account created — verify your email to continue",
          tone: "success"
        })
      );
      navigate("/verify-email", {
        replace: true,
        state: {
          fromRegister: true,
          ...pendingPayload,
          ...(buildResumeNavigationState(intent) ?? {})
        }
      });
    } catch (error) {
      setFormError(getErrorMessage(error, "Registration failed. Check your details and try again."));
    }
  };

  const anyBusy = isLoading || Boolean(oauthLoading);

  return (
    <motion.div variants={entranceContainer} initial="hidden" animate="visible">
      <motion.div variants={entranceItem}>
        <h1 className="text-[30px] font-semibold leading-[1.15] tracking-[-0.025em] text-content-primary sm:text-[32px]">
          Create your account
        </h1>
        <p className="mt-2 text-[15px] leading-6 text-content-secondary">
          Start a profile shaped by what you read, learn, and publish.
        </p>
      </motion.div>

      <form method="POST" onSubmit={onSubmit} noValidate className="auth-section-gap mt-6 space-y-4">
        <motion.div variants={entranceItem} className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <AuthField
            label="Full name"
            name="name"
            autoComplete="name"
            enterKeyHint="next"
            value={form.name}
            onChange={(event) => {
              const val = event.target.value;
              setForm((prev) => ({ ...prev, name: val }));
              if (fieldErrors.name) setFieldErrors((prev) => ({ ...prev, name: undefined }));
            }}
            onBlur={() =>
              setFieldErrors((prev) => ({ ...prev, name: form.name ? validateField("name", form.name) : undefined }))
            }
            placeholder="Your name"
            error={fieldErrors.name}
            disabled={anyBusy}
            required
          />

          <AuthField
            label="Username"
            name="username"
            autoComplete="username"
            spellCheck={false}
            autoCorrect="off"
            autoCapitalize="none"
            enterKeyHint="next"
            value={form.username}
            onChange={(event) => {
              const val = event.target.value;
              setForm((prev) => ({ ...prev, username: val }));
              if (fieldErrors.username) setFieldErrors((prev) => ({ ...prev, username: undefined }));
            }}
            onBlur={() =>
              setFieldErrors((prev) => ({
                ...prev,
                username: form.username ? validateField("username", form.username) : undefined
              }))
            }
            placeholder="handle"
            error={fieldErrors.username}
            disabled={anyBusy}
            required
          />
        </motion.div>

        <motion.div variants={entranceItem}>
          <AuthField
            label="Email"
            name="email"
            type="email"
            autoComplete="email"
            spellCheck={false}
            enterKeyHint="next"
            value={form.email}
            onChange={(event) => {
              const val = event.target.value;
              setForm((prev) => ({ ...prev, email: val }));
              if (fieldErrors.email) setFieldErrors((prev) => ({ ...prev, email: undefined }));
            }}
            onBlur={() =>
              setFieldErrors((prev) => ({ ...prev, email: form.email ? validateField("email", form.email) : undefined }))
            }
            placeholder="you@example.com"
            error={fieldErrors.email}
            disabled={anyBusy}
            required
          />
        </motion.div>

        <motion.div variants={entranceItem} className="space-y-2">
          <AuthField
            label="Password"
            name="password"
            type="password"
            autoComplete="new-password"
            enterKeyHint="done"
            enablePasswordToggle
            value={form.password}
            onChange={(event) => {
              const val = event.target.value;
              setForm((prev) => ({ ...prev, password: val }));
              if (fieldErrors.password) setFieldErrors((prev) => ({ ...prev, password: undefined }));
            }}
            placeholder="Create a strong password"
            error={fieldErrors.password}
            disabled={anyBusy}
            required
          />
          <PasswordStrengthIndicator password={form.password} />
        </motion.div>

        {formError ? (
          <p role="alert" className="flex items-start gap-1.5 text-xs font-medium text-red-600 dark:text-red-400">
            <AlertCircle className="mt-0.5 h-3.5 w-3.5 shrink-0" aria-hidden="true" />
            <span>{formError}</span>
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
            {isLoading ? "Creating account…" : "Create account"}
          </Button>
        </motion.div>
      </form>

      <motion.div
        variants={entranceItem}
        className="auth-divider my-5 flex items-center gap-3 text-[11px] font-semibold uppercase tracking-[0.16em] text-content-muted"
      >
        <span className="h-px flex-1 bg-border-subtle" />
        <span>or</span>
        <span className="h-px flex-1 bg-border-subtle" />
      </motion.div>

      <motion.div variants={entranceItem} className="grid grid-cols-1 gap-3 sm:grid-cols-2">
        <SocialLoginButton
          provider="google"
          loading={oauthLoading === "google"}
          disabled={anyBusy}
          onClick={() => onOAuthClick("google")}
        />
        <SocialLoginButton
          provider="github"
          loading={oauthLoading === "github"}
          disabled={anyBusy}
          onClick={() => onOAuthClick("github")}
        />
      </motion.div>

      <motion.p variants={entranceItem} className="auth-section-gap mt-6 text-sm text-content-secondary">
        Already writing here?{" "}
        <Link to="/login" className="font-semibold text-content-accent hover:underline">
          Log in
        </Link>
      </motion.p>
    </motion.div>
  );
}
