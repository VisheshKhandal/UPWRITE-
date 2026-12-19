import { Link, useLocation, useNavigate } from "react-router-dom";
import { motion } from "framer-motion";
import {
  BookOpen,
  Clock,
  FileText,
  Folder,
  Highlighter,
  Layers3,
  MessageSquareText,
  Sparkles
} from "lucide-react";
import { articlesApi } from "../../features/articles/articlesApi";
import { recordArticleActivation } from "../../motion/articleTransition";
import { MOTION_EASE, useReducedMotionPreference } from "../../motion/system";
import { useArticleLinkActivation } from "../../motion/useArticleLinkProps";
import type { Article, Post, SavedItem } from "../../types/models";
import { cn } from "../../utils/cn";
import { formatDate, formatRelative } from "../../utils/formatDate";
import { getImageSrc } from "../../utils/image";
import { buildArticleShareUrl, buildProfileShareUrl } from "../../utils/share";
import { ShareButton } from "../common/ShareMenu";
import { Avatar } from "../ui/Avatar";
import { Button } from "../ui/Button";
import { SafeImage } from "../ui/SafeImage";

interface SavedKnowledgeCardProps {
  savedItem: SavedItem;
  collectionLabel: string;
  viewMode: "list" | "grid";
  index: number;
  progressPercent?: number;
  completed?: boolean;
  highlightsCount?: number;
  notesCount?: number;
  flashcardsCount?: number;
  onSummarize: () => void;
  onGenerateFlashcards: () => void;
  onMove: () => void;
}

export function SavedKnowledgeCard({
  savedItem,
  collectionLabel,
  viewMode,
  index,
  progressPercent = 0,
  completed = false,
  highlightsCount = 0,
  notesCount = 0,
  flashcardsCount = 0,
  onSummarize,
  onGenerateFlashcards,
  onMove
}: SavedKnowledgeCardProps) {
  const navigate = useNavigate();
  const location = useLocation();
  const reducedMotion = useReducedMotionPreference();
  const prefetchArticle = articlesApi.usePrefetch("articleBySlug");

  const isArticle = savedItem.contentType === "article";
  const article = isArticle && savedItem.item && "slug" in savedItem.item ? (savedItem.item as Article) : null;
  const post = !isArticle && savedItem.item && "body" in savedItem.item ? (savedItem.item as Post) : null;
  const content = article ?? post;

  const hasValidArticleRoute = Boolean(article?.author?.username && article?.slug);
  const articleUrl = hasValidArticleRoute && article
    ? `/articles/${article.author.username}/${article.slug}`
    : "/read";
  const instanceId = `library-card-${savedItem._id}`;

  const handlePrefetch = () => {
    if (!article?.author?.username || !article?.slug) return;
    prefetchArticle({ username: article.author.username, slug: article.slug }, { ifOlderThan: 60 });
    void import("../../pages/articles/ArticleDetailPage");
  };

  const activation = useArticleLinkActivation({
    slug: article?.slug || savedItem._id,
    to: articleUrl,
    mode: progressPercent > 0 ? "continue" : "open",
    state: hasValidArticleRoute && article ? { initialArticle: article } : undefined,
    onIntent: handlePrefetch
  });

  if (!content) return null;

  const coverUrl = article
    ? getImageSrc(article.coverImage)
    : getImageSrc(post?.media?.[0]);
  const title = article
    ? article.title
    : post?.title?.trim() || "Learning log";
  const summaryText = article
    ? article.excerpt?.trim() || ""
    : post?.body?.trim() || "";
  const author = content.author;
  const tags = (content.tags ?? []).slice(0, 3);
  const dateLabel = article
    ? formatDate(article.publishedAt ?? article.createdAt)
    : formatRelative(post?.createdAt ?? savedItem.createdAt);

  const shareTarget = article
    ? {
        kind: "article" as const,
        id: article._id,
        title: article.title,
        authorName: author?.name ?? author?.username,
        readingTimeMinutes: article.readingTimeMinutes,
        imageUrl: coverUrl,
        url: buildArticleShareUrl(author?.username, article.slug)
      }
    : {
        kind: "post" as const,
        id: post?._id,
        title: post?.title || post?.body?.slice(0, 80) || "Learning log on Upwrite",
        authorName: author?.name ?? author?.username,
        url: buildProfileShareUrl(author?.username)
      };

  const openLogWriter = () => {
    if (article) {
      navigate(`/write?mode=log&sourceArticle=${encodeURIComponent(article._id)}`, {
        state: {
          sourceArticlePreview: {
            articleId: article._id,
            title: article.title,
            slug: article.slug,
            readingTimeMinutes: article.readingTimeMinutes,
            author: article.author
              ? {
                  _id: article.author._id,
                  name: article.author.name,
                  username: article.author.username,
                  avatar: article.author.avatar
                }
              : undefined
          }
        }
      });
    } else {
      navigate("/write?mode=log");
    }
  };

  const hasDistilledSignals = highlightsCount > 0 || notesCount > 0 || flashcardsCount > 0;
  const clampedProgress = Math.max(0, Math.min(100, Math.round(progressPercent)));

  return (
    <motion.article
      data-article-instance={instanceId}
      initial={reducedMotion ? false : { opacity: 0, y: 10 }}
      animate={{ opacity: 1, y: 0 }}
      transition={
        reducedMotion
          ? { duration: 0 }
          : { duration: 0.22, delay: Math.min(index * 0.03, 0.22), ease: MOTION_EASE.out }
      }
      className="glass-card glass-card-interactive group flex flex-col overflow-hidden rounded-2xl"
    >
      {/* Grid top visual header when image exists */}
      {viewMode === "grid" && coverUrl ? (
        <Link
          to={article ? articleUrl : author?.username ? `/profile/${author.username}` : "/read"}
          state={hasValidArticleRoute && article ? { initialArticle: article } : undefined}
          onMouseEnter={handlePrefetch}
          onFocus={handlePrefetch}
          onPointerDown={article ? activation.handlePointerDown : undefined}
          onPointerUp={article ? activation.clearActivating : undefined}
          onPointerLeave={article ? activation.clearActivating : undefined}
          onClick={article ? activation.handleClick : undefined}
          className="block h-36 w-full overflow-hidden border-b border-subtle/60 bg-surface-subtle"
        >
          <div
            ref={(node) => {
              activation.thumbRef.current = node;
            }}
            className="h-full w-full"
          >
            <SafeImage
              src={coverUrl}
              alt={title}
              className="h-full w-full object-cover transition-transform duration-300 group-hover:scale-[1.03]"
            />
          </div>
        </Link>
      ) : null}

      {/* Card Core Content */}
      <div className="flex flex-1 flex-col p-4 sm:p-5">
        <div className={cn("flex gap-4", viewMode === "list" && coverUrl && "items-start justify-between")}>
          <div className="min-w-0 flex-1 space-y-2">
            {/* Eyebrow Metadata Row */}
            <div className="flex flex-wrap items-center gap-2 text-xs text-content-muted">
              <span className="inline-flex items-center gap-1 rounded-full border border-subtle/80 bg-[color-mix(in_srgb,var(--bg-surface-subtle)_72%,transparent)] px-2 py-0.5 text-[11px] font-medium text-content-secondary">
                {article ? "Article" : "Learning log"}
              </span>

              <button
                type="button"
                onClick={onMove}
                title="Move to collection"
                className={cn(
                  "inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-[11px] font-medium transition-colors duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--focus-ring)]",
                  collectionLabel === "Inbox"
                    ? "border-accent/35 bg-accent-subtle text-content-accent hover:bg-accent/15"
                    : "border-subtle/80 bg-[color-mix(in_srgb,var(--bg-surface-subtle)_72%,transparent)] text-content-secondary hover:border-accent/45 hover:text-content-primary"
                )}
              >
                <Folder className="h-3 w-3" aria-hidden="true" />
                <span>{collectionLabel}</span>
              </button>

              {article?.readingTimeMinutes ? (
                <span data-pref="reading-time" className="inline-flex items-center gap-1 tabular-nums">
                  <Clock className="h-3 w-3" aria-hidden="true" />
                  {article.readingTimeMinutes} min read
                </span>
              ) : null}

              {clampedProgress > 0 ? (
                <span className="rounded-full bg-accent-subtle/80 px-2 py-0.5 text-[11px] font-medium text-content-accent tabular-nums">
                  {completed ? "Completed" : `${clampedProgress}% read`}
                </span>
              ) : null}
            </div>

            {/* Title */}
            {article ? (
              <h3 className="text-base font-semibold leading-snug tracking-tight text-content-primary sm:text-lg">
                <Link
                  to={articleUrl}
                  state={hasValidArticleRoute ? { initialArticle: article } : undefined}
                  onMouseEnter={handlePrefetch}
                  onFocus={handlePrefetch}
                  onPointerDown={activation.handlePointerDown}
                  onPointerUp={activation.clearActivating}
                  onPointerLeave={activation.clearActivating}
                  onKeyDown={activation.handleKeyDown}
                  onClick={activation.handleClick}
                  className="line-clamp-2 transition-colors hover:text-content-accent focus-visible:outline-none focus-visible:underline"
                >
                  {title}
                </Link>
              </h3>
            ) : (
              <h3 className="line-clamp-2 text-base font-semibold leading-snug tracking-tight text-content-primary">
                {title}
              </h3>
            )}

            {/* Excerpt / Post snippet */}
            {summaryText ? (
              <p className={cn("text-sm leading-6 text-content-muted", viewMode === "grid" ? "line-clamp-2" : "line-clamp-2")}>
                {summaryText}
              </p>
            ) : null}

            {/* Author + Date + Tags + Distilled Counts */}
            <div className="flex flex-wrap items-center gap-x-3 gap-y-1.5 pt-1 text-xs text-content-muted">
              {author ? (
                <span className="inline-flex items-center gap-1.5 font-medium text-content-secondary">
                  <Avatar src={getImageSrc(author.avatar)} name={author.name} size="xs" />
                  <span>{author.name ?? author.username}</span>
                </span>
              ) : null}
              <span>{dateLabel}</span>

              {hasDistilledSignals ? (
                <div className="flex flex-wrap items-center gap-2 text-[11px] font-medium text-content-secondary">
                  {highlightsCount > 0 ? (
                    <span className="inline-flex items-center gap-1">
                      <Highlighter className="h-3 w-3 text-content-accent" aria-hidden="true" />
                      {highlightsCount}
                    </span>
                  ) : null}
                  {notesCount > 0 ? (
                    <span className="inline-flex items-center gap-1">
                      <MessageSquareText className="h-3 w-3 text-content-accent" aria-hidden="true" />
                      {notesCount}
                    </span>
                  ) : null}
                  {flashcardsCount > 0 ? (
                    <span className="inline-flex items-center gap-1">
                      <Layers3 className="h-3 w-3 text-content-accent" aria-hidden="true" />
                      {flashcardsCount} cards
                    </span>
                  ) : null}
                </div>
              ) : null}

              {tags.length ? (
                <div className="flex flex-wrap items-center gap-1">
                  {tags.map((tag) => (
                    <span
                      key={tag}
                      className="rounded-full bg-[color-mix(in_srgb,var(--bg-surface-subtle)_76%,transparent)] px-2 py-0.5 text-[11px] text-content-muted"
                    >
                      #{tag}
                    </span>
                  ))}
                </div>
              ) : null}
            </div>
          </div>

          {/* List Mode Compact Thumbnail */}
          {viewMode === "list" && coverUrl ? (
            <Link
              to={article ? articleUrl : author?.username ? `/profile/${author.username}` : "/read"}
              state={hasValidArticleRoute && article ? { initialArticle: article } : undefined}
              onMouseEnter={handlePrefetch}
              onFocus={handlePrefetch}
              onPointerDown={article ? activation.handlePointerDown : undefined}
              onPointerUp={article ? activation.clearActivating : undefined}
              onPointerLeave={article ? activation.clearActivating : undefined}
              onClick={article ? activation.handleClick : undefined}
              tabIndex={-1}
              aria-hidden="true"
              className="hidden h-24 w-36 shrink-0 overflow-hidden rounded-xl border border-subtle/75 bg-surface-subtle sm:block"
            >
              <div
                ref={(node) => {
                  activation.thumbRef.current = node;
                }}
                className="h-full w-full"
              >
                <SafeImage
                  src={coverUrl}
                  alt=""
                  className="h-full w-full object-cover transition-transform duration-300 group-hover:scale-[1.04]"
                />
              </div>
            </Link>
          ) : null}
        </div>

        {/* Reading Progress Bar when partially read */}
        {clampedProgress > 0 && !completed ? (
          <div className="mt-3 h-1 w-full overflow-hidden rounded-full bg-[color-mix(in_srgb,var(--bg-surface-subtle)_85%,transparent)]">
            <div
              className="h-full origin-left rounded-full bg-accent transition-transform duration-300"
              style={{ transform: `scaleX(${clampedProgress / 100})` }}
            />
          </div>
        ) : null}
      </div>

      {/* Unified Integrated Action Bar (Single clean strip inside card) */}
      <div className="flex flex-wrap items-center justify-between gap-2 border-t border-subtle/60 bg-[color-mix(in_srgb,var(--bg-surface-subtle)_44%,transparent)] px-3 py-2 sm:px-4">
        <div className="flex flex-wrap items-center gap-1">
          {article ? (
            <Button
              size="sm"
              variant="secondary"
              className="h-8 rounded-lg px-2.5 text-xs"
              onClick={() => {
                if (article.slug) {
                  recordArticleActivation({
                    slug: article.slug,
                    instanceId,
                    mode: clampedProgress > 0 ? "continue" : "open",
                    sourcePath: `${location.pathname}${location.search}`,
                    sourceScrollY: window.scrollY
                  });
                }
                navigate(articleUrl, hasValidArticleRoute ? { state: { initialArticle: article } } : undefined);
              }}
            >
              <BookOpen className="h-3.5 w-3.5 text-content-accent" aria-hidden="true" />
              <span>{clampedProgress > 0 && !completed ? "Continue" : "Read"}</span>
            </Button>
          ) : null}

          <Button size="sm" variant="ghost" className="h-8 rounded-lg px-2.5 text-xs" onClick={onSummarize}>
            <Sparkles className="h-3.5 w-3.5 text-content-accent" aria-hidden="true" />
            <span>Summarize</span>
          </Button>

          <Button size="sm" variant="ghost" className="h-8 rounded-lg px-2.5 text-xs" onClick={onGenerateFlashcards}>
            <Layers3 className="h-3.5 w-3.5" aria-hidden="true" />
            <span>{flashcardsCount > 0 ? `Flashcards (${flashcardsCount})` : "Flashcards"}</span>
          </Button>

          <Button
            size="sm"
            variant="ghost"
            className="h-8 rounded-lg px-2.5 text-xs"
            onClick={openLogWriter}
            aria-label="Write learning log"
            title="Write learning log"
          >
            <FileText className="h-3.5 w-3.5" aria-hidden="true" />
            {viewMode === "list" ? <span>Reflect</span> : null}
          </Button>
        </div>

        <div className="flex items-center gap-1">
          <Button size="sm" variant="ghost" className="h-8 rounded-lg px-2.5 text-xs" onClick={onMove}>
            <Folder className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Move</span>
          </Button>
          <ShareButton size="sm" quiet target={shareTarget} />
        </div>
      </div>
    </motion.article>
  );
}
