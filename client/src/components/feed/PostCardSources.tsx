import { BookOpen, ExternalLink, Globe, AlertCircle } from "lucide-react";
import { Link } from "react-router-dom";
import type { PostSource } from "../../types/models";
import { isSafeExternalHref } from "../../utils/sourceUrl";

export const PostCardSources = ({ sources }: { sources?: PostSource[] }) => {
  if (!sources?.length) return null;

  return (
    <section aria-label="Sources" className="mt-4 space-y-2 border-t border-subtle pt-3">
      <p className="text-[11px] font-semibold uppercase tracking-[0.12em] text-content-muted">
        Sources
      </p>
      <ul className="space-y-2">
        {sources.map((source) => {
          if (source.kind === "upwrite_article") {
            const href =
              source.available && source.author?.username && source.slug
                ? `/articles/${source.author.username}/${source.slug}`
                : null;

            if (!href) {
              return (
                <li
                  key={source.sourceId}
                  className="flex min-h-[3rem] items-center gap-3 rounded-lg border border-subtle bg-surface-subtle/60 px-3 py-2 text-sm text-content-muted"
                >
                  <AlertCircle className="h-4 w-4 shrink-0 text-content-muted" aria-hidden="true" />
                  <div className="min-w-0 flex-1">
                    <p className="truncate font-medium text-content-secondary">Source unavailable</p>
                    <p className="text-xs text-content-muted">
                      This referenced Upwrite article is no longer publicly available.
                    </p>
                  </div>
                </li>
              );
            }

            return (
              <li key={source.sourceId}>
                <Link
                  to={href}
                  className="group flex min-h-[3rem] items-center justify-between gap-3 rounded-lg border border-subtle bg-surface-subtle/60 px-3 py-2 transition-colors duration-150 hover:border-accent hover:bg-surface-hover focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--focus-ring)]"
                >
                  <div className="flex min-w-0 items-start gap-2.5">
                    <BookOpen
                      className="mt-0.5 h-4 w-4 shrink-0 text-content-accent"
                      aria-hidden="true"
                    />
                    <div className="min-w-0">
                      <p className="truncate text-sm font-medium text-content-primary group-hover:text-content-accent">
                        {source.title}
                      </p>
                      <p className="truncate text-xs text-content-muted">
                        Upwrite article
                        {source.author?.name ? ` · by ${source.author.name}` : ""}
                        {source.readingTimeMinutes ? ` · ${source.readingTimeMinutes} min read` : ""}
                      </p>
                    </div>
                  </div>
                  <span className="shrink-0 text-xs font-medium text-content-accent">
                    Read
                  </span>
                </Link>
              </li>
            );
          }

          if (!isSafeExternalHref(source.url)) {
            return null;
          }

          return (
            <li key={source.sourceId}>
              <a
                href={source.url}
                target="_blank"
                rel="noopener noreferrer"
                referrerPolicy="no-referrer"
                className="group flex min-h-[3rem] items-center justify-between gap-3 rounded-lg border border-subtle bg-surface-subtle/60 px-3 py-2 transition-colors duration-150 hover:border-accent hover:bg-surface-hover focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--focus-ring)]"
              >
                <div className="flex min-w-0 items-start gap-2.5">
                  <Globe
                    className="mt-0.5 h-4 w-4 shrink-0 text-content-muted group-hover:text-content-accent"
                    aria-hidden="true"
                  />
                  <div className="min-w-0">
                    <p className="truncate text-sm font-medium text-content-primary group-hover:text-content-accent">
                      {source.title || source.hostname}
                    </p>
                    <p className="truncate text-xs text-content-muted">
                      {source.hostname}
                      {source.authorName ? ` · ${source.authorName}` : source.siteName && source.siteName.toLowerCase() !== source.hostname.toLowerCase() ? ` · ${source.siteName}` : ""}
                    </p>
                  </div>
                </div>
                <ExternalLink
                  className="h-3.5 w-3.5 shrink-0 text-content-muted group-hover:text-content-accent"
                  aria-hidden="true"
                />
              </a>
            </li>
          );
        })}
      </ul>
    </section>
  );
};
