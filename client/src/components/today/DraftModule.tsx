import { ArrowRight, FileText, NotebookPen, PenLine, Sparkles } from "lucide-react";
import { Link } from "react-router-dom";
import type { SynthesisSummaryItem } from "../../features/synthesis/synthesis.types";
import { formatRelative } from "../../utils/formatDate";
import type { EligibleDraftSummary } from "./todayUtils";

interface DraftModuleProps {
  draft: EligibleDraftSummary | null;
  activeSynthesis?: SynthesisSummaryItem | null;
  isAuthenticated: boolean;
  isLoading: boolean;
  isError: boolean;
  onRetry: () => void;
  onRequireAuth: (targetPath: string, message: string) => void;
}

const QuickCreateStrip = ({
  isAuthenticated,
  onRequireAuth
}: {
  isAuthenticated: boolean;
  onRequireAuth: (targetPath: string, message: string) => void;
}) => {
  const actions = [
    {
      label: "Article",
      to: "/write?mode=article",
      authMsg: "Sign in to write an article.",
      icon: PenLine
    },
    {
      label: "Log",
      to: "/write?mode=log",
      authMsg: "Sign in to write a learning log.",
      icon: NotebookPen
    },
    {
      label: "Synthesis",
      to: "/synthesis/new",
      authMsg: "Sign in to create a Synthesis.",
      icon: Sparkles
    }
  ] as const;

  return (
    <div className="mt-3 grid grid-cols-3 gap-1.5 border-t border-subtle/80 pt-2.5">
      {actions.map((item) =>
        isAuthenticated ? (
          <Link
            key={item.label}
            to={item.to}
            className="inline-flex h-7 items-center justify-center gap-1 rounded-md border border-subtle/80 bg-surface-subtle/60 px-2 text-[11px] font-medium text-content-secondary transition-[background-color,border-color,color,transform] duration-150 hover:border-accent/45 hover:bg-surface-hover hover:text-content-primary active:scale-[0.97] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--focus-ring)]"
          >
            <item.icon className="h-3 w-3 shrink-0 text-content-accent" aria-hidden="true" />
            <span className="truncate">{item.label}</span>
          </Link>
        ) : (
          <button
            key={item.label}
            type="button"
            onClick={() => onRequireAuth(item.to, item.authMsg)}
            className="inline-flex h-7 items-center justify-center gap-1 rounded-md border border-subtle/80 bg-surface-subtle/60 px-2 text-[11px] font-medium text-content-secondary transition-[background-color,border-color,color,transform] duration-150 hover:border-accent/45 hover:bg-surface-hover hover:text-content-primary active:scale-[0.97] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--focus-ring)]"
          >
            <item.icon className="h-3 w-3 shrink-0 text-content-accent" aria-hidden="true" />
            <span className="truncate">{item.label}</span>
          </button>
        )
      )}
    </div>
  );
};

export const DraftModule = ({
  draft,
  activeSynthesis = null,
  isAuthenticated,
  isLoading,
  isError,
  onRetry,
  onRequireAuth
}: DraftModuleProps) => {
  if (isLoading) {
    return (
      <section
        aria-label="Writing desk"
        aria-busy="true"
        className="rounded-lg border border-subtle bg-surface p-3.5"
      >
        <div className="h-3 w-24 animate-pulse rounded-xs bg-surface-subtle" />
        <div className="mt-3 h-4 w-3/4 animate-pulse rounded-xs bg-surface-subtle" />
        <div className="mt-2 h-3 w-1/3 animate-pulse rounded-xs bg-surface-subtle" />
      </section>
    );
  }

  if (isError) {
    return (
      <section
        aria-label="Writing desk"
        className="rounded-lg border border-subtle bg-surface p-3.5"
      >
        <div className="flex items-center justify-between gap-2">
          <h2 className="text-xs font-semibold text-content-secondary">Latest draft</h2>
          <button
            type="button"
            onClick={onRetry}
            className="rounded-xs text-xs font-medium text-content-accent hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--focus-ring)]"
          >
            Retry
          </button>
        </div>
        <p className="mt-1.5 text-xs text-content-muted">
          Could not load your drafts right now.
        </p>
        <QuickCreateStrip isAuthenticated={isAuthenticated} onRequireAuth={onRequireAuth} />
      </section>
    );
  }

  if (!isAuthenticated) {
    return (
      <section
        aria-label="Writing desk"
        className="rounded-lg border border-subtle bg-surface p-3.5 transition-colors hover:border-default/60"
      >
        <div className="flex items-center gap-1.5 text-xs font-semibold text-content-secondary">
          <FileText className="h-3.5 w-3.5 text-content-accent" aria-hidden="true" />
          <h2>Writing desk</h2>
        </div>
        <p className="mt-1.5 text-xs leading-5 text-content-muted">
          Shape long-form articles, daily logs, or synthesize your highlights at your own pace.
        </p>
        <QuickCreateStrip isAuthenticated={false} onRequireAuth={onRequireAuth} />
      </section>
    );
  }

  if (!draft) {
    return (
      <section
        aria-label="Writing desk"
        className="rounded-lg border border-subtle bg-surface p-3.5 transition-colors hover:border-default/60"
      >
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-1.5 text-xs font-semibold text-content-secondary">
            <FileText className="h-3.5 w-3.5 text-content-accent" aria-hidden="true" />
            <h2>Writing desk</h2>
          </div>
          <Link
            to="/studio?tab=drafts"
            className="rounded-xs text-[11px] font-medium text-content-muted transition-colors hover:text-content-accent focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--focus-ring)]"
          >
            Studio
          </Link>
        </div>
        <p className="mt-1.5 text-xs leading-5 text-content-muted">
          No unfinished drafts right now. Capture an idea or synthesize what you read today.
        </p>
        {activeSynthesis ? (
          <Link
            to={`/synthesis/${activeSynthesis._id}`}
            className="group mt-2.5 flex items-center justify-between gap-2 rounded-md border border-accent/25 bg-accent-subtle/50 px-2.5 py-2 text-xs transition-colors hover:border-accent/55 hover:bg-accent-subtle focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--focus-ring)]"
          >
            <span className="min-w-0 truncate font-medium text-content-primary">
              <span className="text-content-accent">Synthesis: </span>
              {activeSynthesis.title || "Untitled synthesis"}
            </span>
            <ArrowRight className="h-3.5 w-3.5 shrink-0 text-content-accent transition-transform duration-150 group-hover:translate-x-0.5" aria-hidden="true" />
          </Link>
        ) : null}
        <QuickCreateStrip isAuthenticated onRequireAuth={onRequireAuth} />
      </section>
    );
  }

  return (
    <section
      aria-label="Latest unfinished draft"
      className="rounded-lg border border-subtle bg-surface p-3.5 transition-colors hover:border-default/60"
    >
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-1.5 text-xs font-semibold text-content-secondary">
          <FileText className="h-3.5 w-3.5 text-content-accent" aria-hidden="true" />
          <h2>Latest draft</h2>
        </div>
        <Link
          to="/studio?tab=drafts"
          className="rounded-xs text-[11px] font-medium text-content-muted transition-colors hover:text-content-accent focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--focus-ring)]"
        >
          All drafts
        </Link>
      </div>

      <Link
        to={draft.editHref}
        className="mt-2 block rounded-xs focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--focus-ring)]"
      >
        <p className="line-clamp-2 text-sm font-semibold leading-snug text-content-primary hover:text-content-accent">
          {draft.title}
        </p>
      </Link>

      <div className="mt-1.5 flex items-center justify-between gap-2">
        <p className="text-[11px] text-content-muted">
          Edited {formatRelative(draft.updatedAt)}
        </p>
        <Link
          to={draft.editHref}
          className="group/draft inline-flex items-center gap-1 rounded-xs text-xs font-semibold text-content-accent transition-[color,transform] duration-150 hover:underline active:scale-[0.98] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--focus-ring)]"
        >
          <span>Continue</span>
          <ArrowRight className="h-3.5 w-3.5 transition-transform duration-150 group-hover/draft:translate-x-0.5" aria-hidden="true" />
        </Link>
      </div>

      {activeSynthesis ? (
        <Link
          to={`/synthesis/${activeSynthesis._id}`}
          className="group mt-2.5 flex items-center justify-between gap-2 rounded-md border border-accent/25 bg-accent-subtle/45 px-2.5 py-1.5 text-[11px] transition-colors hover:border-accent/55 hover:bg-accent-subtle focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--focus-ring)]"
        >
          <span className="min-w-0 truncate font-medium text-content-primary">
            <span className="text-content-accent">Synthesis: </span>
            {activeSynthesis.title || "Untitled synthesis"}
          </span>
          <ArrowRight className="h-3 w-3 shrink-0 text-content-accent transition-transform duration-150 group-hover:translate-x-0.5" aria-hidden="true" />
        </Link>
      ) : null}

      <QuickCreateStrip isAuthenticated onRequireAuth={onRequireAuth} />
    </section>
  );
};
