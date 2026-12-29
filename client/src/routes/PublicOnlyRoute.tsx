import { Navigate, Outlet, useLocation, type Location } from "react-router-dom";
import { useAppSelector } from "../app/hooks";

export const PublicOnlyRoute = () => {
  const { accessToken, initialized } = useAppSelector((state) => state.auth);
  const location = useLocation();

  if (!initialized) {
    return (
      <div className="grid min-h-screen place-items-center">
        <div className="h-8 w-8 animate-spin rounded-full border-2 border-ink-300 border-t-ink-950 dark:border-ink-700 dark:border-t-ink-50" />
      </div>
    );
  }

  const from = (location.state as { from?: Location } | null)?.from;
  const resumeStudio = location.pathname === "/login" && from && /^\/admin(?:\/|$)/.test(from.pathname);
  return accessToken
    ? <Navigate to={resumeStudio ? { pathname: from.pathname, search: from.search, hash: from.hash } : "/"} replace />
    : <Outlet />;
};
