import { useEffect, useRef, useState } from "react";
import { useLocation } from "react-router-dom";
import { useAppDispatch, useAppSelector } from "../../app/hooks";
import { articlesApi } from "../../features/articles/articlesApi";
import { matchesResumedContentAction } from "../../features/auth/authIntent";
import { useToggleLikeMutation } from "../../features/likes/likesApi";
import { pushToast } from "../../features/ui/uiSlice";
import { useArticleLinkActivation } from "../../motion/useArticleLinkProps";
import type { Article } from "../../types/models";
import { getErrorMessage } from "../../utils/errors";
import { getImageSrc } from "../../utils/image";
import { getArticleHref, hasArticleRoute } from "./readUtils";

export function useReadArticleInteractions(article: Article, instancePrefix = "read") {
  const dispatch = useAppDispatch();
  const location = useLocation();
  const resumedLikeRef = useRef(false);
  const [toggleLike, { isLoading: liking }] = useToggleLikeMutation();
  const prefetchArticle = articlesApi.usePrefetch("articleBySlug");
  const user = useAppSelector((state) => state.auth.user);

  const authorUsername = article.author?.username?.trim();
  const hasValidRoute = hasArticleRoute(article);
  const articleUrl = getArticleHref(article);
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
    if (!authorUsername || !article.slug) return;
    prefetchArticle({ username: authorUsername, slug: article.slug }, { ifOlderThan: 60 });
    void import("../../pages/articles/ArticleDetailPage");
  };

  const activation = useArticleLinkActivation({
    slug: article.slug?.trim() || article._id,
    to: articleUrl,
    mode: "open",
    instanceId: `${instancePrefix}:${article.slug?.trim() || article._id}`,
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

  return {
    authorUsername,
    authorProfileUrl: authorUsername ? `/profile/${authorUsername}` : undefined,
    hasValidRoute,
    articleUrl,
    showCover: Boolean(coverSrc && !coverFailed),
    coverSrc,
    onCoverError: () => setCoverFailed(true),
    handlePrefetch,
    activation,
    liked,
    likesCount,
    justLiked,
    liking,
    onLike,
    authOpen,
    setAuthOpen
  };
}
