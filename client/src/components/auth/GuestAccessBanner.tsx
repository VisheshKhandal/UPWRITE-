import { ArrowRight, Lock } from "lucide-react";
import { useLocation, useNavigate } from "react-router-dom";
import { saveAuthIntent } from "../../features/auth/authIntent";
import { Button } from "../ui/Button";

interface GuestAccessBannerProps {
  title: string;
  description: string;
  actionReason: string;
  onOpenAuthPrompt: () => void;
}

export const GuestAccessBanner = ({
  title,
  description,
  actionReason,
  onOpenAuthPrompt
}: GuestAccessBannerProps) => {
  const navigate = useNavigate();
  const location = useLocation();
  const fullPath = `${location.pathname}${location.search}${location.hash}`;

  const goToAuth = (route: "/login" | "/register") => {
    saveAuthIntent({
      path: fullPath,
      reason: actionReason,
      action: "route"
    });
    navigate(route, { state: { from: location } });
  };

  return (
    <section
      aria-label="Sign in required"
      className="surface flex flex-col gap-4 rounded-2xl border border-accent/35 bg-accent-subtle/35 p-4 sm:flex-row sm:items-center sm:justify-between sm:p-5"
    >
      <div className="flex min-w-0 items-start gap-3.5">
        <span className="grid h-10 w-10 shrink-0 place-items-center rounded-xl border border-accent/35 bg-accent-subtle text-content-accent">
          <Lock className="h-4 w-4" aria-hidden="true" />
        </span>
        <div className="min-w-0">
          <h2 className="text-sm font-semibold text-content-primary sm:text-base">
            {title}
          </h2>
          <p className="mt-1 max-w-2xl text-xs leading-5 text-content-secondary sm:text-sm">
            {description}
          </p>
        </div>
      </div>

      <div className="flex shrink-0 flex-wrap items-center gap-2 sm:flex-nowrap">
        <Button
          type="button"
          variant="primary"
          size="sm"
          onClick={onOpenAuthPrompt}
          className="h-9 rounded-xl px-3.5"
        >
          <span>Sign in to continue</span>
          <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
        </Button>
        <Button
          type="button"
          variant="secondary"
          size="sm"
          onClick={() => goToAuth("/register")}
          className="h-9 rounded-xl px-3"
        >
          Create account
        </Button>
      </div>
    </section>
  );
};
