import { ArrowUpRight, Bookmark, Clock, Flame } from "lucide-react";
import { Link } from "react-router-dom";
import { articlesApi } from "../../features/articles/articlesApi";
import { useArticleLinkActivation } from "../../motion/useArticleLinkProps";
import type { Article } from "../../types/models";

interface ReadingQueueModuleProps {
  title: string;
  mode: "queue" | "top";
  articles: Article[];
  isLoading?: boolean;
}

const QueueArticleItem = ({ article }: { article: Article }) => {
  const prefetchArticle = articlesApi.usePrefetch("articleBySlug");
  const authorUsername = article.author?.username?.trim();
  const slug = article.slug?.trim();
  const href = authorUsername && slug ? `/articles/${authorUsername}/${slug}` : "/read";

  const handlePrefetch = () => {
    if (!authorUsername || !slug) return;
    prefetchArticle({ username: authorUsername, slug }, { ifOlderThan: 60 });
    void import("../../pages/articles/ArticleDetailPage");
  };

  const activation = useArticleLinkActivation({
    slug: slug || article._id,
    to: href,
    mode: "open",
    instanceId: `today-queue:${slug || article._id}`,
    state: authorUsername && slug ? { initialArticle: article } : undefined,
    onIntent: handlePrefetch
  });

  return (
    <li
      data-article-card-instance={activation.instanceId}
      data-vt-article-slug={slug || article._id}
      className="py-2 first:pt-1 last:pb-0.5"
    >
      <Link
        to={href}
        state={authorUsername && slug ? { initialArticle: article } : undefined}
        {...activation.linkAttributes}
        onMouseEnter={handlePrefetch}
        onFocus={handlePrefetch}
        onTouchStart={handlePrefetch}
        onPointerDown={activation.handlePointerDown}
        onPointerUp={activation.clearActivating}
        onPointerLeave={activation.clearActivating}
        onPointerCancel={activation.clearActivating}
        onKeyDown={activation.handleKeyDown}
        onBlur={activation.clearActivating}
        onClick={activation.handleClick}
        className="group block rounded-md focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--focus-ring)]"
      >
        <div className="flex items-start justify-between gap-2">
          <p
            ref={(node) => {
              activation.titleRef.current = node;
            }}
            data-vt-target="title"
            className="w-fit line-clamp-1 text-xs font-semibold leading-snug text-content-primary transition-colors group-hover:text-content-accent"
          >
            {article.title}
          </p>
          <ArrowUpRight
            className="mt-0.5 h-3.5 w-3.5 shrink-0 text-content-muted opacity-50 transition-[opacity,transform] duration-150 group-hover:translate-x-0.5 group-hover:-translate-y-0.5 group-hover:text-content-accent group-hover:opacity-100"
            aria-hidden="true"
          />
        </div>
        <div className="mt-0.5 flex items-center gap-1.5 text-[11px] text-content-muted">
          <span className="truncate">{article.author?.name ?? authorUsername ?? "Upwrite"}</span>
          {article.readingTimeMinutes ? (
            <>
              <span aria-hidden="true" data-pref="reading-time">·</span>
              <span className="inline-flex shrink-0 items-center gap-1 tabular-nums" data-pref="reading-time">
                <Clock className="h-2.5 w-2.5" aria-hidden="true" />
                {article.readingTimeMinutes}m
              </span>
            </>
          ) : null}
        </div>
      </Link>
    </li>
  );
};

export const ReadingQueueModule = ({
  title,
  mode,
  articles,
  isLoading = false
}: ReadingQueueModuleProps) => {
  if (isLoading) {
    return (
      <section
        aria-label={title}
        aria-busy="true"
        className="rounded-lg border border-subtle bg-surface p-3.5"
      >
        <div className="h-3.5 w-24 animate-pulse rounded-xs bg-surface-subtle" />
        <div className="mt-2.5 space-y-2.5">
          {[0, 1].map((idx) => (
            <div key={idx} className="space-y-1">
              <div className="h-3.5 w-4/5 animate-pulse rounded-xs bg-surface-subtle" />
              <div className="h-3 w-1/2 animate-pulse rounded-xs bg-surface-subtle" />
            </div>
          ))}
        </div>
      </section>
    );
  }

  if (!articles.length) return null;

  const Icon = mode === "queue" ? Bookmark : Flame;

  return (
    <section
      aria-label={title}
      className="rounded-lg border border-subtle bg-surface p-3.5 transition-colors hover:border-default/60"
    >
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-1.5 text-xs font-semibold text-content-secondary">
          <Icon className="h-3.5 w-3.5 text-content-accent" aria-hidden="true" />
          <h2>{title}</h2>
        </div>
        <Link
          to={mode === "queue" ? "/library" : "/read?sort=popular"}
          className="inline-flex items-center gap-0.5 rounded-xs text-[11px] font-medium text-content-muted transition-colors hover:text-content-accent focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--focus-ring)]"
        >
          <span>{mode === "queue" ? "Queue" : "More"}</span>
          <ArrowUpRight className="h-3 w-3" aria-hidden="true" />
        </Link>
      </div>

      <ul className="mt-2 divide-y divide-[var(--border-subtle)]/70">
        {articles.slice(0, 3).map((article) => (
          <QueueArticleItem key={article._id} article={article} />
        ))}
      </ul>
    </section>
  );
};
