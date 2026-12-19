import { BookOpen, Clock, Heart, Users } from "lucide-react";
import { Link, useLocation } from "react-router-dom";
import { motion } from "framer-motion";
import { useEffect, useRef, useState, type ReactNode } from "react";
import { articlesApi } from "../../features/articles/articlesApi";
import { useToggleLikeMutation } from "../../features/likes/likesApi";
import { matchesResumedContentAction } from "../../features/auth/authIntent";
import { pushToast } from "../../features/ui/uiSlice";
import { useArticleLinkActivation } from "../../motion/useArticleLinkProps";
import type { Article } from "../../types/models";
import { formatDate } from "../../utils/formatDate";
import { getErrorMessage } from "../../utils/errors";
import { getImageSrc } from "../../utils/image";
import { Avatar } from "../ui/Avatar";
import { Badge } from "../ui/Badge";
import { Button } from "../ui/Button";
import { SaveToCollectionButton } from "../saved/SaveToCollectionButton";
import { cn } from "../../utils/cn";
import { useAppDispatch, useAppSelector } from "../../app/hooks";
import { AuthPrompt } from "../auth/AuthPrompt";
import { ShareButton } from "../common/ShareMenu";
import { buildArticleShareUrl } from "../../utils/share";

export const ArticleCard = ({
  article,
  actions,
  onTagClick,
  className
}: {
  article: Article;
  actions?: ReactNode;
  onTagClick?: (tag: string) => void;
  className?: string;
}) => {
  const dispatch = useAppDispatch();
  const location = useLocation();
  const resumedLikeRef = useRef(false);
  const [toggleLike, { isLoading: liking }] = useToggleLikeMutation();
  const prefetchArticle = articlesApi.usePrefetch("articleBySlug");
  const user = useAppSelector((state) => state.auth.user);
  const hasValidRoute = Boolean(article.author?.username && article.slug);
  const articleUrl = hasValidRoute ? `/articles/${article.author.username}/${article.slug}` : "/read";
  const coverSrc = getImageSrc(article.coverImage);
  const [coverFailed, setCoverFailed] = useState(false);
  const [liked, setLiked] = useState(Boolean(article.viewerLiked));
  const [likesCount, setLikesCount] = useState(article.stats?.likesCount ?? 0);
  const [justLiked, setJustLiked] = useState(false);
  const [authOpen, setAuthOpen] = useState(false);

  useEffect(() => {
    setCoverFailed(false);
  }, [coverSrc]);

  useEffect(() => {
    setLiked(Boolean(article.viewerLiked));
  }, [article.viewerLiked, user?._id]);

  useEffect(() => {
    setLikesCount(article.stats?.likesCount ?? 0);
  }, [article.stats?.likesCount]);

  const handlePrefetch = () => {
    const authorUsername = article.author?.username;
    if (!authorUsername || !article.slug) return;
    prefetchArticle(
      { username: authorUsername, slug: article.slug },
      { ifOlderThan: 60 }
    );
    void import("../../pages/articles/ArticleDetailPage");
  };

  const activation = useArticleLinkActivation({
    slug: article.slug || article._id,
    to: articleUrl,
    mode: "open",
    state: hasValidRoute ? { initialArticle: article } : undefined,
    onIntent: handlePrefetch
  });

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
      window.setTimeout(() => setJustLiked(false), 160);
    }
    try {
      const result = await toggleLike({ contentType: "article", contentId: article._id }).unwrap();
      setLiked(result.liked);
      if (typeof result.likesCount === "number") {
        setLikesCount(Math.max(0, result.likesCount));
      } else {
        setLikesCount((count) => Math.max(0, count + (result.liked === nextLiked ? 0 : result.liked ? 1 : -1)));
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

  const showCoverImage = Boolean(coverSrc && !coverFailed);
  const visibleTags = (article.tags ?? []).slice(0, 3);
  const hiddenTagCount = Math.max(0, (article.tags?.length ?? 0) - visibleTags.length);
  const primaryTopic = article.tags?.[0];

  return (
    <motion.article
      className={cn(
        "surface glass-card-interactive group flex h-full min-w-0 flex-col overflow-hidden rounded-2xl transition-[border-color,background-color,box-shadow,transform] duration-200",
        activation.isActivating && "border-accent bg-surface-active/60",
        className
      )}
    >
      <Link
        to={articleUrl}
        state={hasValidRoute ? { initialArticle: article } : undefined}
        onMouseEnter={handlePrefetch}
        onFocus={handlePrefetch}
        onTouchStart={handlePrefetch}
        onPointerDown={activation.handlePointerDown}
        onPointerUp={activation.clearActivating}
        onPointerLeave={activation.clearActivating}
        onPointerCancel={activation.clearActivating}
        onClick={activation.handleClick}
        className="block shrink-0 overflow-hidden bg-surface-subtle"
        aria-label={`Read ${article.title}`}
      >
        <div
          ref={(node) => {
            activation.thumbRef.current = node;
          }}
          className="relative aspect-[16/9] w-full overflow-hidden"
        >
          {showCoverImage ? (
            <img
              src={coverSrc}
              alt={article.title}
              loading="lazy"
              onError={() => setCoverFailed(true)}
              className="h-full w-full object-cover transition-transform duration-500 ease-out group-hover:scale-[1.03] motion-reduce:transition-none motion-reduce:group-hover:scale-100"
            />
          ) : (
            <div
              className="relative flex h-full w-full flex-col justify-between overflow-hidden p-5 transition-colors duration-300"
              style={{
                background:
                  "radial-gradient(circle at 82% 18%, color-mix(in srgb, var(--accent-primary) 22%, transparent) 0%, transparent 56%), radial-gradient(circle at 12% 88%, color-mix(in srgb, var(--accent-primary) 12%, transparent) 0%, transparent 55%), linear-gradient(135deg, color-mix(in srgb, var(--bg-surface-elevated) 92%, transparent) 0%, color-mix(in srgb, var(--bg-surface-subtle) 85%, transparent) 100%)"
              }}
              role="img"
              aria-label={article.title}
            >
              <div className="flex items-center justify-between gap-2">
                <span className="inline-flex items-center gap-1.5 rounded-full border border-subtle bg-surface/80 px-2.5 py-0.5 text-[11px] font-medium text-content-accent backdrop-blur-sm">
                  <BookOpen className="h-3 w-3" aria-hidden="true" />
                  {primaryTopic ?? "Editorial"}
                </span>
                <span className="text-[11px] font-medium text-content-muted tabular-nums">
                  {article.readingTimeMinutes} min
                </span>
              </div>
              <p className="line-clamp-2 text-base font-semibold leading-snug tracking-tight text-content-primary/90">
                {article.title}
              </p>
            </div>
          )}
          <div
            className="pointer-events-none absolute inset-x-0 bottom-0 h-12 bg-gradient-to-t from-black/20 to-transparent opacity-0 transition-opacity duration-200 group-hover:opacity-100"
            aria-hidden="true"
          />
        </div>
      </Link>

      <div className="flex min-w-0 flex-1 flex-col p-5">
        {/* Top Meta Strip */}
        <div className="flex items-center justify-between gap-2">
          <div className="flex min-w-0 flex-wrap items-center gap-1.5">
            <Badge className="border-accent/40 bg-accent-subtle text-[11px] font-medium text-content-accent">
              Article
            </Badge>
            {article.visibility === "followers" ? (
              <Badge className="gap-1 text-[11px]">
                <Users className="h-3 w-3" aria-hidden="true" />
                Followers only
              </Badge>
            ) : null}
          </div>
          <span
            className="type-meta inline-flex shrink-0 items-center gap-1 text-xs text-content-muted tabular-nums"
            data-pref="reading-time"
          >
            <Clock className="h-3.5 w-3.5" aria-hidden="true" />
            {article.readingTimeMinutes} min read
          </span>
        </div>

        {/* Title & Summary */}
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
          className="mt-3 block transition-opacity duration-100 active:opacity-85"
        >
          <h2
            title={article.title}
            className={cn(
              "line-clamp-2 break-words text-lg font-semibold leading-snug tracking-tight text-content-primary transition-colors group-hover:text-content-accent sm:text-[1.22rem]",
              activation.isActivating && "text-content-accent"
            )}
          >
            {article.title}
          </h2>
        </Link>

        {article.excerpt ? (
          <p className="mt-2 line-clamp-2 break-words text-sm leading-relaxed text-content-secondary">
            {article.excerpt}
          </p>
        ) : null}

        {/* Bottom Anchor Group: keeps sibling grid rows optically aligned */}
        <div className="mt-auto space-y-3.5 pt-4">
          {visibleTags.length ? (
            <div className="flex flex-wrap items-center gap-1.5">
              {visibleTags.map((tag) =>
                onTagClick ? (
                  <button
                    key={tag}
                    type="button"
                    onClick={() => onTagClick(tag)}
                    className="rounded-md border border-subtle bg-surface-subtle/80 px-2 py-0.5 text-[11px] font-medium text-content-secondary transition-colors hover:border-accent/50 hover:text-content-accent focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--focus-ring)]"
                  >
                    #{tag}
                  </button>
                ) : (
                  <Badge key={tag} className="px-2 py-0.5 text-[11px]">
                    {tag}
                  </Badge>
                )
              )}
              {hiddenTagCount > 0 ? (
                <span className="px-1 text-[11px] font-medium text-content-muted tabular-nums">
                  +{hiddenTagCount}
                </span>
              ) : null}
            </div>
          ) : null}

          <div className="flex items-center justify-between gap-2 border-t border-subtle/60 pt-3">
            <div className="flex min-w-0 items-center gap-2.5">
              {article.author?.username ? (
                <Link to={`/profile/${article.author.username}`} className="shrink-0">
                  <Avatar size="sm" src={getImageSrc(article.author?.avatar)} name={article.author?.name} />
                </Link>
              ) : (
                <Avatar size="sm" src={getImageSrc(article.author?.avatar)} name={article.author?.name} />
              )}
              <div className="min-w-0">
                {article.author?.username ? (
                  <Link
                    to={`/profile/${article.author.username}`}
                    className="block truncate text-xs font-medium text-content-primary hover:underline"
                  >
                    {article.author?.name ?? "Upwrite writer"}
                  </Link>
                ) : (
                  <span className="block truncate text-xs font-medium text-content-primary">
                    {article.author?.name ?? "Upwrite writer"}
                  </span>
                )}
                <p className="truncate text-[11px] text-content-muted tabular-nums">
                  {formatDate(article.publishedAt ?? article.createdAt)} ·{" "}
                  <span data-pref="like-counts">
                    {likesCount} {likesCount === 1 ? "like" : "likes"}
                  </span>
                </p>
              </div>
            </div>

            <div className="flex shrink-0 items-center gap-0.5">
              <Button
                variant="ghost"
                size="sm"
                disabled={liking}
                onClick={onLike}
                aria-pressed={liked}
                className={cn("h-8 px-2 text-xs", liked ? "text-red-500 hover:text-red-500" : undefined)}
              >
                <Heart
                  className={cn(
                    "h-3.5 w-3.5 transition-transform duration-150 motion-reduce:scale-100",
                    liked && "fill-current",
                    justLiked && "scale-125"
                  )}
                />
                <span className="hidden sm:inline">{liked ? "Liked" : "Like"}</span>
              </Button>
              <SaveToCollectionButton
                contentType="article"
                contentId={article._id}
                initialSaved={article.viewerSaved}
              />
              <ShareButton
                size="sm"
                quiet
                target={{
                  kind: "article",
                  id: article._id,
                  title: article.title,
                  authorName: article.author?.name ?? article.author?.username,
                  readingTimeMinutes: article.readingTimeMinutes,
                  imageUrl: getImageSrc(article.coverImage),
                  url: buildArticleShareUrl(article.author?.username, article.slug)
                }}
              />
            </div>
          </div>

          {actions ? <div className="flex flex-wrap gap-2">{actions}</div> : null}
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
    </motion.article>
  );
};
