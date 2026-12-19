import { Clock, Heart } from "lucide-react";
import { motion } from "framer-motion";
import { useEffect, useRef, useState } from "react";
import { Link, useLocation } from "react-router-dom";
import { useAppDispatch, useAppSelector } from "../../app/hooks";
import { articlesApi } from "../../features/articles/articlesApi";
import { matchesResumedContentAction } from "../../features/auth/authIntent";
import { useToggleLikeMutation } from "../../features/likes/likesApi";
import { pushToast } from "../../features/ui/uiSlice";
import {
  ARTICLE_RETURN_SETTLE_EVENT,
  isArticleReturningHighlightActive
} from "../../motion/articleTransition";
import { MOTION_EASE, useReducedMotionPreference } from "../../motion/system";
import { useArticleLinkActivation } from "../../motion/useArticleLinkProps";
import type { Article } from "../../types/models";
import { cn } from "../../utils/cn";
import { getErrorMessage } from "../../utils/errors";
import { formatDate } from "../../utils/formatDate";
import { getImageSrc } from "../../utils/image";
import { AuthPrompt } from "../auth/AuthPrompt";
import { SaveToCollectionButton } from "../saved/SaveToCollectionButton";
import { Avatar } from "../ui/Avatar";
import { ShareButton } from "../common/ShareMenu";
import { buildArticleShareUrl } from "../../utils/share";

export interface ArticleRowProps {
  article: Article;
  priority?: boolean;
  className?: string;
}

export const ArticleRow = ({ article, priority = false, className }: ArticleRowProps) => {
  const dispatch = useAppDispatch();
  const location = useLocation();
  const reducedMotion = useReducedMotionPreference();
  const resumedLikeRef = useRef(false);
  const [toggleLike, { isLoading: liking }] = useToggleLikeMutation();
  const prefetchArticle = articlesApi.usePrefetch("articleBySlug");
  const user = useAppSelector((state) => state.auth.user);

  const authorUsername = article.author?.username?.trim();
  const cleanSlug = article.slug?.trim() ?? "";
  const hasValidRoute = Boolean(authorUsername && cleanSlug);
  const articleUrl = hasValidRoute ? `/articles/${authorUsername}/${cleanSlug}` : "/read";
  const authorProfileUrl = authorUsername ? `/profile/${authorUsername}` : undefined;

  const rawCoverUrl = getImageSrc(article.coverImage);
  const [coverFailed, setCoverFailed] = useState(false);
  const showCover = Boolean(rawCoverUrl && !coverFailed);

  const [liked, setLiked] = useState(Boolean(article.viewerLiked));
  const [likesCount, setLikesCount] = useState(article.stats?.likesCount ?? 0);
  const [justLiked, setJustLiked] = useState(false);
  const [authOpen, setAuthOpen] = useState(false);
  const [returningHighlight, setReturningHighlight] = useState(false);

  useEffect(() => {
    setCoverFailed(false);
  }, [rawCoverUrl]);

  useEffect(() => {
    setLiked(Boolean(article.viewerLiked));
  }, [article.viewerLiked, user?._id]);

  useEffect(() => {
    setLikesCount(article.stats?.likesCount ?? 0);
  }, [article.stats?.likesCount]);

  const handlePrefetch = () => {
    if (!authorUsername || !article.slug) return;
    prefetchArticle(
      { username: authorUsername, slug: article.slug },
      { ifOlderThan: 60 }
    );
    void import("../../pages/articles/ArticleDetailPage");
  };

  const activation = useArticleLinkActivation({
    slug: cleanSlug || article._id,
    articleId: article._id,
    instanceId: `today-article:${article._id}`,
    to: articleUrl,
    mode: "open",
    state: hasValidRoute ? { initialArticle: article } : undefined,
    onIntent: handlePrefetch
  });

  useEffect(() => {
    let timer = 0;
    const activateSettle = () => {
      setReturningHighlight(true);
      if (timer) window.clearTimeout(timer);
      timer = window.setTimeout(() => setReturningHighlight(false), 1200);
    };

    if (isArticleReturningHighlightActive(activation.instanceId, cleanSlug || article._id)) {
      activateSettle();
    }

    const onReturnSettle = (event: Event) => {
      const detail = (event as CustomEvent<{ instanceId?: string; slug?: string }>).detail;
      if (!detail) return;
      const matchesInstance = detail.instanceId && detail.instanceId === activation.instanceId;
      const matchesSlug = !detail.instanceId && detail.slug && detail.slug === (cleanSlug || article._id);
      if (matchesInstance || matchesSlug) {
        activateSettle();
      }
    };

    window.addEventListener(ARTICLE_RETURN_SETTLE_EVENT, onReturnSettle);
    return () => {
      window.removeEventListener(ARTICLE_RETURN_SETTLE_EVENT, onReturnSettle);
      if (timer) window.clearTimeout(timer);
    };
  }, [activation.instanceId, article._id, cleanSlug]);

  const onLike = async () => {
    if (liking) return;
    if (!user) {
      setAuthOpen(true);
      return;
    }
    const previousLiked = liked;
    const previousCount = likesCount;
    const nextLiked = !previousLiked;
    setLiked(nextLiked);
    setLikesCount((count) => Math.max(0, count + (nextLiked ? 1 : -1)));
    if (nextLiked) {
      setJustLiked(true);
      window.setTimeout(() => setJustLiked(false), 260);
    }
    try {
      const result = await toggleLike({ contentType: "article", contentId: article._id }).unwrap();
      setLiked(result.liked);
      if (typeof result.likesCount === "number") {
        setLikesCount(Math.max(0, result.likesCount));
      } else {
        setLikesCount((count) =>
          Math.max(0, count + (result.liked === nextLiked ? 0 : result.liked ? 1 : -1))
        );
      }
    } catch (error) {
      setLiked(previousLiked);
      setLikesCount(previousCount);
      dispatch(pushToast({ title: getErrorMessage(error, "Could not update like."), tone: "error" }));
    }
  };

  useEffect(() => {
    if (!user || resumedLikeRef.current) return;
    if (!matchesResumedContentAction(location.state, "like", "article", article._id)) return;
    const resumeKey = `upwrite.resumedLike.article.${article._id}.${window.location.pathname}${window.location.search}`;
    if (sessionStorage.getItem(resumeKey)) return;
    resumedLikeRef.current = true;
    sessionStorage.setItem(resumeKey, "true");
    if (!liked) {
      void onLike();
    }
  }, [article._id, liked, location.state, user]);

  const visibleTags = (article.tags ?? []).filter(Boolean).slice(0, 2);

  return (
    <article
      data-article-card-instance={activation.instanceId}
      data-vt-article-slug={cleanSlug || article._id}
      data-vt-returned={returningHighlight ? "true" : undefined}
      className={cn(
        "group relative -mx-2 rounded-lg px-2 py-6 transition-[background-color,box-shadow,transform] duration-200 hover:bg-surface/45 sm:-mx-3 sm:px-3",
        activation.isActivating && "bg-surface-active/60",
        activation.isActivating && "-translate-y-0.5 scale-[0.997] shadow-lg shadow-black/5",
        className
      )}
    >
      <div className="flex items-start justify-between gap-4 sm:gap-6">
        <div className="min-w-0 flex-1">
          {/* 1. Author, publish date & reading time metadata */}
          <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-[0.8125rem] leading-[1.45] text-content-muted">
            {authorProfileUrl ? (
              <Link
                to={authorProfileUrl}
                className="inline-flex min-w-0 items-center gap-2 rounded-xs font-medium text-content-secondary transition-colors hover:text-content-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--focus-ring)]"
              >
                <Avatar size="xs" src={getImageSrc(article.author?.avatar)} name={article.author?.name} />
                <span className="truncate">{article.author?.name ?? authorUsername}</span>
              </Link>
            ) : (
              <span className="inline-flex min-w-0 items-center gap-2 font-medium text-content-secondary">
                <Avatar size="xs" src={getImageSrc(article.author?.avatar)} name={article.author?.name} />
                <span className="truncate">{article.author?.name ?? "Upwrite writer"}</span>
              </span>
            )}

            <span aria-hidden="true">·</span>
            <time dateTime={article.publishedAt ?? article.createdAt}>
              {formatDate(article.publishedAt ?? article.createdAt)}
            </time>

            {article.readingTimeMinutes ? (
              <>
                <span aria-hidden="true" data-pref="reading-time">·</span>
                <span className="inline-flex items-center gap-1" data-pref="reading-time">
                  <Clock className="h-3.5 w-3.5" aria-hidden="true" />
                  {article.readingTimeMinutes} min read
                </span>
              </>
            ) : null}
          </div>

          {/* 2 & 3. Prominent article title + 2-line editorial excerpt */}
          <Link
            to={articleUrl}
            state={hasValidRoute ? { initialArticle: article } : undefined}
            data-article-primary-link="true"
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
            className="mt-2 block rounded-xs transition-[opacity,transform] duration-100 active:scale-[0.996] active:opacity-85 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--focus-ring)]"
          >
            <h3
              ref={(node) => {
                activation.titleRef.current = node;
              }}
              data-vt-target="title"
              className={cn(
                "w-fit text-[1.25rem] font-semibold leading-[1.32] tracking-tight text-content-primary transition-colors duration-150 group-hover:text-content-accent sm:text-[1.375rem]",
                activation.isActivating && "text-content-accent"
              )}
            >
              {article.title}
            </h3>
            {article.excerpt ? (
              <p className="mt-2 line-clamp-2 text-[0.9375rem] leading-6 text-content-secondary sm:text-base sm:leading-6">
                {article.excerpt}
              </p>
            ) : null}
          </Link>
        </div>

        {/* 5. Uniform 16:10 thumbnail — omitted cleanly if missing or failed */}
        {showCover ? (
          <Link
            to={articleUrl}
            state={hasValidRoute ? { initialArticle: article } : undefined}
            tabIndex={-1}
            aria-hidden="true"
            onMouseEnter={handlePrefetch}
            onTouchStart={handlePrefetch}
            onPointerDown={activation.handlePointerDown}
            onPointerUp={activation.clearActivating}
            onPointerLeave={activation.clearActivating}
            onPointerCancel={activation.clearActivating}
            onClick={activation.handleClick}
            className="mt-1 shrink-0 overflow-hidden rounded-lg border border-subtle bg-surface ring-1 ring-inset ring-black/5 dark:ring-white/5"
          >
            <img
              ref={(node) => {
                activation.thumbRef.current = node;
              }}
              data-vt-target="thumb"
              src={rawCoverUrl}
              alt=""
              width={160}
              height={100}
              loading={priority ? "eager" : "lazy"}
              fetchPriority={priority ? "high" : "auto"}
              decoding="async"
              onError={() => setCoverFailed(true)}
              className="aspect-[16/10] w-24 object-cover transition-transform duration-200 ease-[var(--ease-out-smooth)] group-hover:scale-[1.03] motion-reduce:group-hover:scale-100 sm:w-36 md:w-40"
            />
          </Link>
        ) : null}
      </div>

      {/* 4. Full-width footer: tags anchored left, separated Like / Save / Share strip anchored right */}
      <div className="mt-4 flex flex-wrap items-center justify-between gap-3">
        <div className="flex min-w-0 flex-wrap items-center gap-2">
          {visibleTags.map((tag) => (
            <Link
              key={tag}
              to={`/read?tag=${encodeURIComponent(tag)}`}
              className="inline-flex h-6 items-center rounded-sm border border-subtle bg-surface px-2 text-[11px] font-medium text-content-muted transition-[border-color,color,transform] duration-150 hover:-translate-y-px hover:border-accent/50 hover:text-content-primary active:scale-95 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--focus-ring)]"
            >
              {tag}
            </Link>
          ))}
        </div>

        <div className="ml-auto inline-flex shrink-0 items-center rounded-md border border-subtle/80 bg-surface/75 p-0.5">
          <button
            type="button"
            disabled={liking}
            onClick={onLike}
            aria-pressed={liked}
            aria-label={liked ? `Unlike ${article.title}` : `Like ${article.title}`}
            title={liked ? "Unlike article" : "Like article"}
            className={cn(
              "inline-flex h-7 items-center gap-1.5 rounded-sm px-2.5 text-xs font-medium transition-[background-color,color,transform] duration-150 hover:bg-surface-hover active:scale-95 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--focus-ring)] disabled:opacity-60",
              liked ? "text-red-500" : "text-content-muted hover:text-content-primary"
            )}
          >
            <motion.span
              animate={
                justLiked && !reducedMotion
                  ? { scale: [1, 1.32, 0.94, 1] }
                  : { scale: 1 }
              }
              transition={{ duration: 0.26, ease: MOTION_EASE }}
              className="inline-flex items-center justify-center"
            >
              <Heart
                className={cn("h-3.5 w-3.5", liked && "fill-current")}
                aria-hidden="true"
              />
            </motion.span>
            <span>{liked ? "Liked" : "Like"}</span>
            {likesCount > 0 ? (
              <span className="tabular-nums text-content-muted" data-pref="like-counts">
                {likesCount}
              </span>
            ) : null}
          </button>

          <span className="mx-0.5 h-3.5 w-px bg-[var(--border-subtle)]" aria-hidden="true" />

          <SaveToCollectionButton
            contentType="article"
            contentId={article._id}
            initialSaved={article.viewerSaved}
            quiet
            className="h-7 rounded-sm px-2.5"
          />

          <span className="mx-0.5 h-3.5 w-px bg-[var(--border-subtle)]" aria-hidden="true" />

          <ShareButton
            quiet
            className="h-7 rounded-sm px-2.5"
            target={{
              kind: "article",
              id: article._id,
              title: article.title,
              authorName: article.author?.name ?? article.author?.username,
              readingTimeMinutes: article.readingTimeMinutes,
              imageUrl: rawCoverUrl,
              url: buildArticleShareUrl(authorUsername, article.slug)
            }}
          />
        </div>
      </div>

      <AuthPrompt
        open={authOpen}
        message="Sign in to like this article."
        action="like"
        contentType="article"
        contentId={article._id}
        onClose={() => setAuthOpen(false)}
      />
    </article>
  );
};
