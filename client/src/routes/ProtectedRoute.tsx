import { Link, Navigate, Outlet, useLocation, useNavigate } from "react-router-dom";
import { Github, Lock, WifiOff } from "lucide-react";
import { useAppSelector } from "../app/hooks";
import { saveAuthIntent } from "../features/auth/authIntent";
import { startOAuth } from "../features/auth/oauth";
import { Button } from "../components/ui/Button";
import { useOnlineStatus } from "../pwa/hooks";

export const ProtectedRoute = () => {
  if (import.meta.env.DEV && new URLSearchParams(window.location.search).has("editor-preview")) return <Outlet />;
  const { accessToken, initialized, user } = useAppSelector((state) => state.auth);
  const location = useLocation();
  const navigate = useNavigate();
  const online = useOnlineStatus();

  if (!initialized) {
    return (
      <div className="grid min-h-[60vh] place-items-center">
        <div className="h-8 w-8 animate-spin rounded-full border-2 border-subtle border-t-accent" />
      </div>
    );
  }

  if (!accessToken && !online) {
    return (
      <div className="mx-auto grid min-h-[60vh] max-w-md place-items-center text-center">
        <div>
          <WifiOff className="mx-auto h-8 w-8 text-amber-600 dark:text-amber-400" />
          <p className="mt-4 font-semibold text-content-primary">Connect to the internet to open this page</p>
          <p className="mt-2 text-sm leading-6 text-content-muted">
            Upwrite checks your account with its servers. You&apos;ll be signed back in automatically when you&apos;re online.
          </p>
        </div>
      </div>
    );
  }

  if (!accessToken) {
    const path = location.pathname;
    const areaTitle = path.startsWith("/synthesis")
      ? "Synthesis"
      : path.startsWith("/studio")
        ? "Creator Studio"
        : path.startsWith("/write")
          ? "Write"
          : path.startsWith("/settings")
            ? "Settings"
            : path.startsWith("/notifications")
              ? "Notifications"
              : "this workspace";

    const message = path.startsWith("/synthesis")
      ? "Sign in to connect your highlights, notes, and drafts into a structured Synthesis."
      : path.startsWith("/studio")
        ? "Sign in to manage your published articles, drafts, and reader replies in Studio."
        : path.startsWith("/write")
          ? "Sign in to write and publish articles or learning logs."
          : path.startsWith("/settings")
            ? "Sign in to customize your Upwrite profile, appearance, and security settings."
            : path.startsWith("/notifications")
              ? "Sign in to see replies, likes, and follower activity."
              : "Sign in to continue to your personal workspace.";

    const fullPath = `${location.pathname}${location.search}${location.hash}`;
    const rememberIntent = () =>
      saveAuthIntent({
        path: fullPath,
        reason: message,
        action: "route"
      });

    return (
      <div className="mx-auto grid min-h-[62vh] max-w-lg place-items-center py-8">
        <section
          aria-label={`Sign in required for ${areaTitle}`}
          className="surface w-full rounded-2xl p-6 text-center shadow-soft sm:p-8"
        >
          <div className="mx-auto grid h-12 w-12 place-items-center rounded-2xl border border-accent/35 bg-accent-subtle text-content-accent">
            <Lock className="h-5 w-5" aria-hidden="true" />
          </div>
          <p className="mt-4 text-[11px] font-semibold uppercase tracking-[0.16em] text-content-accent">
            Account required
          </p>
          <h1 className="mt-1.5 text-xl font-semibold tracking-tight text-content-primary sm:text-2xl">
            Log in to open {areaTitle}
          </h1>
          <p className="mx-auto mt-2 max-w-sm text-sm leading-6 text-content-muted">
            {message}
          </p>

          <div className="mt-6 grid gap-2.5">
            <Button
              variant="primary"
              onClick={() => {
                rememberIntent();
                startOAuth("google");
              }}
            >
              Continue with Google
            </Button>
            <Button
              variant="secondary"
              onClick={() => {
                rememberIntent();
                startOAuth("github");
              }}
            >
              <Github className="h-4 w-4" aria-hidden="true" />
              Continue with GitHub
            </Button>
            <div className="grid grid-cols-2 gap-2 pt-1">
              <Button
                variant="secondary"
                onClick={() => {
                  rememberIntent();
                  navigate("/login", { state: { from: location } });
                }}
              >
                Log in
              </Button>
              <Button
                variant="ghost"
                onClick={() => {
                  rememberIntent();
                  navigate("/register", { state: { from: location } });
                }}
              >
                Create account
              </Button>
            </div>
          </div>

          <div className="mt-5 border-t border-subtle pt-4">
            <Link
              to="/"
              className="text-xs font-medium text-content-muted transition-colors hover:text-content-accent"
            >
              ← Back to Today feed
            </Link>
          </div>
        </section>
      </div>
    );
  }

  if (
    accessToken &&
    (user as { introCompleted?: boolean } | null)?.introCompleted === false &&
    location.pathname !== "/intro"
  ) {
    return <Navigate to="/intro" replace />;
  }

  return <Outlet />;
};
