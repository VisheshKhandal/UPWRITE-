import { FormEvent, useState } from "react";
import { Link, useLocation, useNavigate } from "react-router-dom";
import { useAppDispatch } from "../../app/hooks";
import { setCredentials, setInitialized } from "../../features/auth/authSlice";
import { useLoginMutation, useVerifyTwoFactorLoginMutation } from "../../features/auth/authApi";
import { startOAuth } from "../../features/auth/oauth";
import { buildResumeNavigationState, consumeAuthIntent } from "../../features/auth/authIntent";
import { baseApi } from "../../services/baseApi";
import { pushToast, setTheme } from "../../features/ui/uiSlice";
import { getErrorMessage } from "../../utils/errors";
import { Button } from "../../components/ui/Button";
import { Card } from "../../components/ui/Card";
import { Input } from "../../components/ui/Input";
import { SocialLoginButton } from "../../components/auth/SocialLoginButton";
import type { User } from "../../types/models";

export default function LoginPage() {
  const dispatch = useAppDispatch();
  const navigate = useNavigate();
  const location = useLocation();
  const [login, { isLoading }] = useLoginMutation();
  const [verifyTwoFactor, verifyState] = useVerifyTwoFactorLoginMutation();
  const [emailOrUsername, setEmailOrUsername] = useState("");
  const [password, setPassword] = useState("");
  const [challengeToken, setChallengeToken] = useState<string | null>(null);
  const [twoFactorCode, setTwoFactorCode] = useState("");
  const locationState = location.state as { from?: { pathname?: string; search?: string; hash?: string } } | null;
  const from = `${locationState?.from?.pathname ?? "/"}${locationState?.from?.search ?? ""}${locationState?.from?.hash ?? ""}`;

  const completeLogin = (result: { accessToken: string; user: User }) => {
    dispatch(baseApi.util.resetApiState());
    dispatch(setCredentials({ accessToken: result.accessToken, user: result.user }));
    dispatch(setTheme(result.user.appearanceSettings?.theme ?? "system"));
    dispatch(setInitialized(true));
    dispatch(pushToast({ title: "Welcome back", tone: "success" }));
    const intent = consumeAuthIntent();
    navigate(intent?.path ?? from, { replace: true, state: buildResumeNavigationState(intent) });
  };

  const onSubmit = async (event: FormEvent) => {
    event.preventDefault();
    try {
      const result = await login({ emailOrUsername, password }).unwrap();
      if ("requiresTwoFactor" in result) {
        setChallengeToken(result.challengeToken);
        setTwoFactorCode("");
        dispatch(pushToast({ title: "Enter your authenticator code to finish logging in", tone: "info" }));
        return;
      }
      completeLogin(result);
    } catch (error) {
      dispatch(pushToast({ title: getErrorMessage(error, "Login failed"), tone: "error" }));
    }
  };

  const onVerifyTwoFactor = async (event: FormEvent) => {
    event.preventDefault();
    if (!challengeToken) return;
    try {
      const result = await verifyTwoFactor({ challengeToken, code: twoFactorCode }).unwrap();
      completeLogin(result);
    } catch (error) {
      dispatch(pushToast({ title: getErrorMessage(error, "Verification failed"), tone: "error" }));
    }
  };

  if (challengeToken) {
    return (
      <Card className="mt-8 p-6">
        <h1 className="text-2xl font-semibold tracking-normal text-ink-950 dark:text-ink-50">
          Two-factor verification
        </h1>
        <p className="mt-2 text-sm leading-6 text-ink-600 dark:text-ink-400">
          Enter the 6-digit code from your authenticator app or one of your backup codes.
        </p>
        <form onSubmit={onVerifyTwoFactor} className="mt-6 space-y-4">
          <Input
            aria-label="Authenticator or backup code"
            autoComplete="one-time-code"
            value={twoFactorCode}
            onChange={(event) => setTwoFactorCode(event.target.value)}
            placeholder="000000 or backup code"
            maxLength={20}
            required
          />
          <Button type="submit" className="w-full" size="lg" loading={verifyState.isLoading}>
            Verify and log in
          </Button>
          <Button
            type="button"
            variant="ghost"
            className="w-full"
            onClick={() => {
              setChallengeToken(null);
              setTwoFactorCode("");
            }}
          >
            Use another account
          </Button>
        </form>
      </Card>
    );
  }

  return (
    <Card className="mt-8 p-6">
      <h1 className="text-2xl font-semibold tracking-normal text-ink-950 dark:text-ink-50">Log in</h1>
      <p className="mt-2 text-sm leading-6 text-ink-600 dark:text-ink-400">
        Return to your reading, notes, and published thinking.
      </p>
      <form onSubmit={onSubmit} className="mt-6 space-y-4">
        <Input aria-label="Email or username" autoComplete="username" value={emailOrUsername} onChange={(event) => setEmailOrUsername(event.target.value)} placeholder="Email or username" required />
        <Input aria-label="Password" autoComplete="current-password" value={password} onChange={(event) => setPassword(event.target.value)} placeholder="Password" type="password" required />
        <Button type="submit" className="w-full" size="lg" loading={isLoading}>
          Log in
        </Button>
      </form>
      <div className="my-6 flex items-center gap-3 text-[11px] font-semibold uppercase tracking-[0.16em] text-ink-400">
        <span className="h-px flex-1 bg-gradient-to-r from-transparent to-ink-200 dark:to-ink-800" />
        <span>or</span>
        <span className="h-px flex-1 bg-gradient-to-l from-transparent to-ink-200 dark:to-ink-800" />
      </div>
      <div className="grid gap-3">
        <SocialLoginButton provider="google" onClick={() => startOAuth("google")} />
        <SocialLoginButton provider="github" onClick={() => startOAuth("github")} />
      </div>
      <div className="mt-5 text-sm text-ink-600 dark:text-ink-400">
        <Link to="/register" className="font-medium text-accent-700 dark:text-accent-300">
          Create account
        </Link>
      </div>
    </Card>
  );
}
