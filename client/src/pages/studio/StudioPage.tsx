import { useEffect, useMemo, useState, type ReactNode } from "react";
import { Link, useLocation, useNavigate, useSearchParams } from "react-router-dom";
import { AnimatePresence, motion } from "framer-motion";
import {
  ArrowRight,
  Clock,
  Eye,
  Flame,
  Heart,
  MessageSquare,
  PenLine,
  Pencil,
  Send,
  Share2,
  Trash2,
  Users
} from "lucide-react";
import { useAppDispatch, useAppSelector } from "../../app/hooks";
import { ShareButton } from "../../components/common/ShareMenu";
import {
  computeStudioMetrics,
  countArticleWords,
  estimateReadMinutes,
  selectTopResonatingArticle,
  sortPublishedArticles,
  type StudioPublishedSort
} from "../../components/studio/studioUtils";
import { Avatar } from "../../components/ui/Avatar";
import { Button } from "../../components/ui/Button";
import { useDeleteArticleMutation, useMyArticlesQuery } from "../../features/articles/articlesApi";
import { useCreateCommentMutation, useCreatorCommentsQuery } from "../../features/comments/commentsApi";
import { usePostsQuery } from "../../features/posts/postsApi";
import { pushToast } from "../../features/ui/uiSlice";
import { recordArticleActivation } from "../../motion/articleTransition";
import { ModalDialog } from "../../motion/overlays";
import {
  getLocalRevealTransition,
  MOTION_DURATION,
  MOTION_EASE,
  MOTION_EXIT_EASE,
  MOTION_SPRING,
  useReducedMotionPreference
} from "../../motion/system";
import type { Article } from "../../types/models";
import { cn } from "../../utils/cn";
import { getErrorMessage } from "../../utils/errors";
import { formatDate, formatRelative } from "../../utils/formatDate";
import { getImageSrc } from "../../utils/image";
import { buildArticleShareUrl } from "../../utils/share";

type StudioTab = "overview" | "drafts" | "published" | "comments";

const isValidTab = (value: string | null): value is StudioTab =>
  value === "overview" || value === "drafts" || value === "published" || value === "comments";

const formatCompactNumber = (value: number): string =>
  new Intl.NumberFormat(undefined, { notation: value >= 10_000 ? "compact" : "standard" }).format(value);

export default function StudioPage() {
  const dispatch = useAppDispatch();
  const navigate = useNavigate();
  const location = useLocation();
  const [params, setParams] = useSearchParams();
  const rawTab = params.get("tab");
  const [tab, setTab] = useState<StudioTab>(isValidTab(rawTab) ? rawTab : "overview");
  const [publishedSort, setPublishedSort] = useState<StudioPublishedSort>("latest");
  const [replyingTo, setReplyingTo] = useState<string | null>(null);
  const [replyDraft, setReplyDraft] = useState("");
  const [deleteTarget, setDeleteTarget] = useState<Article | null>(null);

  const user = useAppSelector((state) => state.auth.user);
  const reducedMotion = useReducedMotionPreference();
  const localReveal = getLocalRevealTransition(reducedMotion);

  const { data: drafts = [], isLoading: draftsLoading } = useMyArticlesQuery({ status: "draft", limit: 20 });
  const { data: published = [], isLoading: publishedLoading } = useMyArticlesQuery({ status: "published", limit: 50 });
  const { data: comments = [], isLoading: commentsLoading } = useCreatorCommentsQuery({ limit: 30 });
  const { data: myPosts = [] } = usePostsQuery(
    { authorId: user?._id, limit: 20 },
    { skip: !user?._id }
  );

  const [createComment, replyState] = useCreateCommentMutation();
  const [deleteArticle, deleteState] = useDeleteArticleMutation();

  useEffect(() => {
    if (isValidTab(rawTab) && rawTab !== tab) {
      setTab(rawTab);
    }
  }, [rawTab, tab]);

  const selectTab = (next: StudioTab) => {
    setTab(next);
    const updated = new URLSearchParams(params);
    if (next === "overview") updated.delete("tab");
    else updated.set("tab", next);
    setParams(updated, { replace: true });
  };

  const metrics = useMemo(
    () =>
      computeStudioMetrics({
        published,
        drafts,
        inboxCount: comments.length,
        followersCount: user?.stats?.followersCount ?? 0
      }),
    [published, drafts, comments.length, user?.stats?.followersCount]
  );

  const topArticle = useMemo(() => selectTopResonatingArticle(published), [published]);
  const sortedPublished = useMemo(
    () => sortPublishedArticles(published, publishedSort),
    [published, publishedSort]
  );
  const maxViews = useMemo(
    () => Math.max(1, ...published.map((item) => item.stats?.viewsCount ?? 0)),
    [published]
  );

  const firstName = user?.name?.trim().split(/\s+/)[0] || user?.username?.trim() || "Creator";
  const initialStatsLoading = draftsLoading || publishedLoading;

  const openPublishedArticle = (article: Article, instanceId: string) => {
    recordArticleActivation({
      slug: article.slug,
      instanceId,
      mode: "open",
      sourcePath: `${location.pathname}${location.search}`,
      sourceScrollY: window.scrollY
    });
    navigate(`/articles/${article.author?.username ?? user?.username}/${article.slug}`, {
      state: { initialArticle: article }
    });
  };

  const confirmDelete = async () => {
    if (!deleteTarget || deleteState.isLoading) return;
    const isDraft = deleteTarget.status === "draft";
    try {
      await deleteArticle(deleteTarget._id).unwrap();
      dispatch(
        pushToast({
          title: isDraft ? "Draft deleted" : "Article deleted",
          tone: "success"
        })
      );
      setDeleteTarget(null);
    } catch (error) {
      dispatch(pushToast({ title: getErrorMessage(error, "Could not delete article."), tone: "error" }));
    }
  };

  const tabItems: Array<{
    value: StudioTab;
    label: string;
    count?: number;
    highlight?: boolean;
  }> = [
    { value: "overview", label: "Overview" },
    { value: "drafts", label: "Drafts", count: drafts.length || undefined },
    { value: "published", label: "Published", count: published.length || undefined },
    {
      value: "comments",
      label: "Comments",
      count: comments.length || undefined,
      highlight: comments.length > 0
    }
  ];

  return (
    <div className="studio-workspace app-fluid-page mx-auto w-full space-y-6">
      {/* Studio Command Header */}
      <header className="flex flex-wrap items-end justify-between gap-4">
        <div className="min-w-0">
          <p className="text-xs font-semibold uppercase tracking-[0.14em] text-content-accent">
            Creator studio
          </p>
          <h1 className="mt-1.5 text-2xl font-semibold tracking-[-0.025em] text-content-primary sm:text-[1.75rem]">
            {firstName}&apos;s Studio
          </h1>
          <p className="mt-1 text-sm text-content-muted tabular-nums">
            {published.length} published · {drafts.length} {drafts.length === 1 ? "draft" : "drafts"} · {myPosts.length} learning {myPosts.length === 1 ? "log" : "logs"}
          </p>
        </div>
      </header>

      {/* Spring-Animated Tab Navigation with Live Counts */}
      <div className="border-b border-subtle pb-4">
        <div
          role="tablist"
          aria-label="Studio sections"
          className="inline-flex max-w-full flex-wrap items-center gap-1 rounded-md border border-subtle bg-surface p-1"
        >
          {tabItems.map((item) => {
            const active = tab === item.value;
            return (
              <motion.button
                key={item.value}
                type="button"
                role="tab"
                aria-selected={active}
                whileTap={reducedMotion ? undefined : { scale: 0.97 }}
                transition={{ duration: MOTION_DURATION.press }}
                onClick={() => selectTab(item.value)}
                className={cn(
                  "relative isolate inline-flex h-8 items-center gap-2 rounded-sm px-3 text-xs font-semibold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--focus-ring)]",
                  active
                    ? "text-content-primary"
                    : "text-content-muted hover:text-content-primary"
                )}
              >
                {active ? (
                  <motion.span
                    layoutId={reducedMotion ? undefined : "studio-active-tab"}
                    transition={reducedMotion ? { duration: 0 } : MOTION_SPRING.indicator}
                    className="pointer-events-none absolute inset-0 rounded-sm border border-accent/40 bg-surface-elevated shadow-xs"
                    aria-hidden="true"
                  />
                ) : null}
                <span className="relative z-10">{item.label}</span>
                {item.count !== undefined ? (
                  <span
                    className={cn(
                      "relative z-10 inline-flex items-center gap-1 rounded-full px-1.5 py-0.5 text-[10px] font-semibold tabular-nums",
                      item.highlight
                        ? "bg-accent-subtle text-content-accent"
                        : "bg-surface-subtle text-content-muted"
                    )}
                  >
                    {item.highlight ? (
                      <span className="h-1.5 w-1.5 rounded-full bg-accent" aria-hidden="true" />
                    ) : null}
                    {item.count}
                  </span>
                ) : null}
              </motion.button>
            );
          })}
        </div>
      </div>

      {/* Tab Panels */}
      <AnimatePresence mode="wait">
        <motion.div
          key={tab}
          initial={localReveal.initial}
          animate={localReveal.animate}
          exit={reducedMotion ? { opacity: 0 } : { opacity: 0, y: -4, transition: { duration: 0.12, ease: MOTION_EXIT_EASE } }}
          transition={localReveal.transition}
          className="space-y-6"
        >
          {tab === "overview" ? (
            <>
              {/* 4-Card Creator KPI Strip */}
              <section aria-label="Creator metrics" className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
                {initialStatsLoading ? (
                  [0, 1, 2, 3].map((idx) => (
                    <div
                      key={idx}
                      aria-hidden="true"
                      className="h-[7.75rem] animate-pulse rounded-lg border border-subtle bg-surface p-5"
                    />
                  ))
                ) : (
                  <>
                    <KpiCard
                      index={0}
                      reducedMotion={reducedMotion}
                      icon={<Eye className="h-4 w-4" aria-hidden="true" />}
                      label="Total reads"
                      value={formatCompactNumber(metrics.totalReads)}
                      detail={`Across ${metrics.publishedCount} published ${metrics.publishedCount === 1 ? "article" : "articles"}`}
                      onClick={() => {
                        setPublishedSort("most-read");
                        selectTab("published");
                      }}
                    />
                    <KpiCard
                      index={1}
                      reducedMotion={reducedMotion}
                      icon={<Heart className="h-4 w-4" aria-hidden="true" />}
                      label="Engagement"
                      value={formatCompactNumber(metrics.totalEngagement)}
                      detail={`${metrics.totalLikes} likes · ${metrics.totalShares} shares · ${metrics.totalComments} comments`}
                      onClick={() => selectTab("published")}
                    />
                    <KpiCard
                      index={2}
                      reducedMotion={reducedMotion}
                      icon={<Users className="h-4 w-4" aria-hidden="true" />}
                      label="Followers"
                      value={formatCompactNumber(metrics.followersCount)}
                      detail="View your public profile"
                      onClick={() => navigate(user?.username ? `/profile/${user.username}` : "/settings/profile")}
                    />
                    <KpiCard
                      index={3}
                      reducedMotion={reducedMotion}
                      icon={<MessageSquare className="h-4 w-4" aria-hidden="true" />}
                      label="Reader inbox"
                      value={formatCompactNumber(metrics.inboxCount)}
                      detail={metrics.inboxCount > 0 ? "Waiting for your reply" : "All comments answered"}
                      accent={metrics.inboxCount > 0}
                      onClick={() => selectTab("comments")}
                    />
                  </>
                )}
              </section>

              {/* Overview Main Split: Draft Bench (left) + Top Article Spotlight & Quick Launch (right) */}
              <section className="grid gap-6 lg:grid-cols-[minmax(0,1.45fr)_minmax(19rem,1fr)] lg:items-start">
                <div className="rounded-lg border border-subtle bg-surface p-5">
                  <div className="flex items-center justify-between gap-3">
                    <div>
                      <h2 className="text-base font-semibold text-content-primary">Draft bench</h2>
                      <p className="mt-0.5 text-xs text-content-muted">
                        Pick up an unfinished piece or start something fresh.
                      </p>
                    </div>
                    {drafts.length > 0 ? (
                      <button
                        type="button"
                        onClick={() => selectTab("drafts")}
                        className="inline-flex items-center gap-1 rounded-xs text-xs font-medium text-content-accent hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--focus-ring)]"
                      >
                        <span>All drafts ({drafts.length})</span>
                        <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
                      </button>
                    ) : null}
                  </div>

                  {draftsLoading ? (
                    <div className="mt-4 space-y-3" aria-hidden="true">
                      {[0, 1].map((idx) => (
                        <div key={idx} className="h-20 animate-pulse rounded-lg bg-surface-subtle" />
                      ))}
                    </div>
                  ) : (
                    <DraftList
                      drafts={drafts.slice(0, 4)}
                      reducedMotion={reducedMotion}
                      onEdit={(draftId) => navigate(`/write/${draftId}`)}
                      onNewDraft={() => navigate("/write?mode=article")}
                    />
                  )}
                </div>

                {/* Top Resonating Article Spotlight */}
                <section
                  aria-label="Top performing article"
                  className="today-elevated-card rounded-lg border border-accent/35 bg-surface-elevated p-5 transition-[border-color] duration-150 hover:border-accent/60"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-content-accent">
                      <Flame className="h-3.5 w-3.5" aria-hidden="true" />
                      Top resonating article
                    </span>
                    {topArticle ? (
                      <span className="rounded-full bg-accent-subtle px-2 py-0.5 text-[11px] font-semibold text-content-accent tabular-nums">
                        {topArticle.stats?.viewsCount ?? 0} reads
                      </span>
                    ) : null}
                  </div>

                  {publishedLoading ? (
                    <div className="mt-4 space-y-2.5" aria-hidden="true">
                      <div className="h-4 w-4/5 animate-pulse rounded-xs bg-surface" />
                      <div className="h-3 w-1/2 animate-pulse rounded-xs bg-surface" />
                      <div className="h-2 w-full animate-pulse rounded-full bg-surface" />
                    </div>
                  ) : topArticle ? (
                    <div className="mt-3 space-y-3.5">
                      <div className="flex items-start gap-3">
                        {getImageSrc(topArticle.coverImage) ? (
                          <img
                            src={getImageSrc(topArticle.coverImage)}
                            alt=""
                            className="aspect-[16/10] w-16 shrink-0 rounded-md border border-subtle object-cover"
                          />
                        ) : null}
                        <div className="min-w-0 flex-1">
                          <h3 className="line-clamp-2 text-sm font-semibold leading-snug text-content-primary">
                            {topArticle.title}
                          </h3>
                          <p className="mt-1 text-xs text-content-muted tabular-nums">
                            {topArticle.stats?.likesCount ?? 0} likes · {topArticle.stats?.sharesCount ?? 0} shares · {topArticle.stats?.commentsCount ?? 0} comments
                          </p>
                        </div>
                      </div>

                      <div className="h-1.5 w-full overflow-hidden rounded-full bg-surface">
                        <motion.div
                          initial={reducedMotion ? false : { scaleX: 0 }}
                          animate={{ scaleX: 1 }}
                          transition={reducedMotion ? { duration: 0 } : { duration: 0.5, ease: MOTION_EASE }}
                          className="h-full w-full origin-left rounded-full bg-accent"
                        />
                      </div>

                      <div className="flex flex-wrap items-center gap-2 pt-0.5">
                        <Button
                          size="sm"
                          variant="secondary"
                          onClick={() => openPublishedArticle(topArticle, `studio-top-${topArticle._id}`)}
                          className="h-8 text-xs"
                        >
                          <Eye className="h-3.5 w-3.5" aria-hidden="true" />
                          <span>View</span>
                        </Button>
                        <Button
                          size="sm"
                          variant="ghost"
                          onClick={() => navigate(`/write/${topArticle._id}`)}
                          className="h-8 text-xs"
                        >
                          <Pencil className="h-3.5 w-3.5" aria-hidden="true" />
                          <span>Edit</span>
                        </Button>
                        <ShareButton
                          size="sm"
                          quiet
                          target={{
                            kind: "article",
                            id: topArticle._id,
                            title: topArticle.title,
                            authorName: topArticle.author?.name ?? user?.name ?? user?.username,
                            readingTimeMinutes: topArticle.readingTimeMinutes,
                            imageUrl: getImageSrc(topArticle.coverImage),
                            url: buildArticleShareUrl(
                              topArticle.author?.username ?? user?.username,
                              topArticle.slug
                            )
                          }}
                        />
                      </div>
                    </div>
                  ) : (
                    <div className="mt-3 space-y-3">
                      <p className="text-xs leading-5 text-content-muted">
                        Publish your first article to unlock reach, engagement, and reader insights here.
                      </p>
                      <Button
                        size="sm"
                        onClick={() => navigate("/write?mode=article")}
                        className="h-8 text-xs"
                      >
                        <PenLine className="h-3.5 w-3.5" aria-hidden="true" />
                        <span>Start writing</span>
                      </Button>
                    </div>
                  )}
                </section>
              </section>
            </>
          ) : null}

          {tab === "drafts" ? (
            <section className="rounded-lg border border-subtle bg-surface p-5">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <h2 className="text-base font-semibold text-content-primary">Drafts</h2>
                  <p className="mt-0.5 text-xs text-content-muted">
                    Shape works-in-progress at your own pace before publishing.
                  </p>
                </div>
                <Button size="sm" onClick={() => navigate("/write?mode=article")}>
                  <PenLine className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>New draft</span>
                </Button>
              </div>

              {draftsLoading ? (
                <div className="mt-4 space-y-3" aria-hidden="true">
                  {[0, 1, 2].map((idx) => (
                    <div key={idx} className="h-24 animate-pulse rounded-lg bg-surface-subtle" />
                  ))}
                </div>
              ) : (
                <DraftList
                  drafts={drafts}
                  detailed
                  reducedMotion={reducedMotion}
                  onEdit={(draftId) => navigate(`/write/${draftId}`)}
                  onDelete={(draft) => setDeleteTarget(draft)}
                  onNewDraft={() => navigate("/write?mode=article")}
                />
              )}
            </section>
          ) : null}

          {tab === "published" ? (
            <section className="rounded-lg border border-subtle bg-surface p-5">
              <div className="flex flex-wrap items-center justify-between gap-3 border-b border-subtle pb-4">
                <div>
                  <h2 className="text-base font-semibold text-content-primary">Published articles</h2>
                  <p className="mt-0.5 text-xs text-content-muted">
                    Track reach, share directly, or refine published work.
                  </p>
                </div>

                {published.length > 1 ? (
                  <div
                    role="group"
                    aria-label="Sort published articles"
                    className="inline-flex rounded-md border border-subtle bg-surface-subtle p-0.5"
                  >
                    <button
                      type="button"
                      onClick={() => setPublishedSort("latest")}
                      aria-pressed={publishedSort === "latest"}
                      className={cn(
                        "inline-flex h-7 items-center gap-1.5 rounded-sm px-2.5 text-xs font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--focus-ring)]",
                        publishedSort === "latest"
                          ? "bg-surface-elevated text-content-primary shadow-xs"
                          : "text-content-muted hover:text-content-primary"
                      )}
                    >
                      <Clock className="h-3 w-3" aria-hidden="true" />
                      <span>Latest</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => setPublishedSort("most-read")}
                      aria-pressed={publishedSort === "most-read"}
                      className={cn(
                        "inline-flex h-7 items-center gap-1.5 rounded-sm px-2.5 text-xs font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--focus-ring)]",
                        publishedSort === "most-read"
                          ? "bg-surface-elevated text-content-accent shadow-xs"
                          : "text-content-muted hover:text-content-primary"
                      )}
                    >
                      <Flame className="h-3 w-3" aria-hidden="true" />
                      <span>Most read</span>
                    </button>
                  </div>
                ) : null}
              </div>

              {publishedLoading ? (
                <div className="mt-4 space-y-3" aria-hidden="true">
                  {[0, 1, 2].map((idx) => (
                    <div key={idx} className="h-28 animate-pulse rounded-lg bg-surface-subtle" />
                  ))}
                </div>
              ) : (
                <div className="mt-4 space-y-3">
                  {sortedPublished.length ? (
                    sortedPublished.map((article, index) => {
                      const instanceId = `studio-published-${article._id}`;
                      const views = article.stats?.viewsCount ?? 0;
                      const likes = article.stats?.likesCount ?? 0;
                      const commentsCount = article.stats?.commentsCount ?? 0;
                      const shares = article.stats?.sharesCount ?? 0;
                      const reachRatio = Math.max(0.04, Math.min(1, views / maxViews));
                      const coverSrc = getImageSrc(article.coverImage);
                      const authorUsername = article.author?.username ?? user?.username;

                      return (
                        <motion.article
                          key={article._id}
                          data-article-instance={instanceId}
                          initial={reducedMotion ? false : { opacity: 0, y: 6 }}
                          animate={{ opacity: 1, y: 0 }}
                          transition={
                            reducedMotion
                              ? { duration: 0 }
                              : {
                                  duration: MOTION_DURATION.reveal,
                                  delay: Math.min(index, 6) * 0.025,
                                  ease: MOTION_EASE
                                }
                          }
                          className="rounded-lg border border-subtle bg-surface-subtle/40 p-4 transition-[border-color,background-color] duration-150 hover:border-strong hover:bg-surface-elevated/40"
                        >
                          <div className="flex flex-col gap-4 md:flex-row md:items-start md:justify-between">
                            <div className="flex min-w-0 flex-1 items-start gap-3.5">
                              {coverSrc ? (
                                <img
                                  src={coverSrc}
                                  alt=""
                                  className="hidden aspect-[16/10] w-24 shrink-0 rounded-md border border-subtle object-cover sm:block"
                                />
                              ) : null}

                              <div className="min-w-0 flex-1">
                                <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-content-muted">
                                  <span>{formatDate(article.publishedAt ?? article.createdAt)}</span>
                                  {article.readingTimeMinutes ? (
                                    <>
                                      <span aria-hidden="true">·</span>
                                      <span>{article.readingTimeMinutes} min read</span>
                                    </>
                                  ) : null}
                                  {article.tags?.slice(0, 2).map((tag) => (
                                    <span
                                      key={tag}
                                      className="rounded-sm border border-subtle bg-surface px-1.5 py-0.5 text-[10px] font-medium text-content-muted"
                                    >
                                      {tag}
                                    </span>
                                  ))}
                                </div>

                                <button
                                  type="button"
                                  onClick={() => openPublishedArticle(article, instanceId)}
                                  className="mt-1.5 block text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--focus-ring)] rounded-xs"
                                >
                                  <h3 className="text-base font-semibold leading-snug text-content-primary transition-colors hover:text-content-accent">
                                    {article.title}
                                  </h3>
                                </button>

                                <div className="mt-2.5 flex flex-wrap items-center gap-x-4 gap-y-1.5 text-xs text-content-secondary tabular-nums">
                                  <span className="inline-flex items-center gap-1">
                                    <Eye className="h-3.5 w-3.5 text-content-muted" aria-hidden="true" />
                                    {views} reads
                                  </span>
                                  <span className="inline-flex items-center gap-1">
                                    <Heart className="h-3.5 w-3.5 text-content-muted" aria-hidden="true" />
                                    {likes} likes
                                  </span>
                                  <span className="inline-flex items-center gap-1">
                                    <MessageSquare className="h-3.5 w-3.5 text-content-muted" aria-hidden="true" />
                                    {commentsCount} comments
                                  </span>
                                  <span className="inline-flex items-center gap-1">
                                    <Share2 className="h-3.5 w-3.5 text-content-muted" aria-hidden="true" />
                                    {shares} shares
                                  </span>
                                </div>

                                {/* Subtle relative reach indicator */}
                                <div className="mt-2.5 h-1 w-full max-w-xs overflow-hidden rounded-full bg-surface">
                                  <motion.div
                                    initial={reducedMotion ? false : { scaleX: 0 }}
                                    animate={{ scaleX: reachRatio }}
                                    transition={reducedMotion ? { duration: 0 } : { duration: 0.45, ease: MOTION_EASE }}
                                    className="h-full w-full origin-left rounded-full bg-accent/80"
                                  />
                                </div>
                              </div>
                            </div>

                            <div className="flex shrink-0 flex-wrap items-center gap-1.5 self-start">
                              <Button
                                size="sm"
                                variant="secondary"
                                onClick={() => openPublishedArticle(article, instanceId)}
                                className="h-8 text-xs"
                              >
                                <Eye className="h-3.5 w-3.5" aria-hidden="true" />
                                <span>View</span>
                              </Button>
                              <Button
                                size="sm"
                                variant="ghost"
                                onClick={() => navigate(`/write/${article._id}`)}
                                className="h-8 text-xs"
                              >
                                <Pencil className="h-3.5 w-3.5" aria-hidden="true" />
                                <span>Edit</span>
                              </Button>
                              <ShareButton
                                size="sm"
                                quiet
                                className="h-8 px-2.5"
                                target={{
                                  kind: "article",
                                  id: article._id,
                                  title: article.title,
                                  authorName: article.author?.name ?? user?.name ?? user?.username,
                                  readingTimeMinutes: article.readingTimeMinutes,
                                  imageUrl: coverSrc,
                                  url: buildArticleShareUrl(authorUsername, article.slug)
                                }}
                              />
                              <Button
                                size="icon"
                                variant="ghost"
                                aria-label={`Delete ${article.title}`}
                                title="Delete article"
                                onClick={() => setDeleteTarget(article)}
                                className="h-8 w-8 text-content-muted hover:text-red-500"
                              >
                                <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                              </Button>
                            </div>
                          </div>
                        </motion.article>
                      );
                    })
                  ) : (
                    <div className="rounded-lg border border-dashed border-subtle p-8 text-center">
                      <p className="text-sm font-medium text-content-primary">No published articles yet</p>
                      <p className="mt-1 text-xs text-content-muted">
                        When you publish an article, reads, engagement, and sharing controls appear here.
                      </p>
                      <Button size="sm" className="mt-4" onClick={() => navigate("/write?mode=article")}>
                        <PenLine className="h-3.5 w-3.5" aria-hidden="true" />
                        <span>Write your first article</span>
                      </Button>
                    </div>
                  )}
                </div>
              )}
            </section>
          ) : null}

          {tab === "comments" ? (
            <section className="rounded-lg border border-subtle bg-surface p-5">
              <div>
                <h2 className="text-base font-semibold text-content-primary">Reader inbox</h2>
                <p className="mt-0.5 text-xs text-content-muted">
                  Comments on your articles waiting for a response.
                </p>
              </div>

              {commentsLoading ? (
                <div className="mt-4 space-y-3" aria-hidden="true">
                  {[0, 1].map((idx) => (
                    <div key={idx} className="h-28 animate-pulse rounded-lg bg-surface-subtle" />
                  ))}
                </div>
              ) : (
                <div className="mt-4 space-y-3">
                  {comments.length ? (
                    comments.map((comment, index) => (
                      <motion.div
                        key={comment._id}
                        initial={reducedMotion ? false : { opacity: 0, y: 6 }}
                        animate={{ opacity: 1, y: 0 }}
                        transition={
                          reducedMotion
                            ? { duration: 0 }
                            : {
                                duration: MOTION_DURATION.reveal,
                                delay: Math.min(index, 6) * 0.025,
                                ease: MOTION_EASE
                              }
                        }
                        className="rounded-lg border border-subtle bg-surface-subtle/40 p-4"
                      >
                        <div className="flex flex-wrap items-start justify-between gap-3">
                          <div className="flex min-w-0 items-center gap-2.5">
                            <Avatar
                              size="sm"
                              src={getImageSrc(comment.author?.avatar)}
                              name={comment.author?.name}
                            />
                            <div className="min-w-0">
                              <p className="truncate text-sm font-medium text-content-primary">
                                {comment.author?.name ?? "Reader"}
                              </p>
                              <p className="mt-0.5 truncate text-xs text-content-muted">
                                on{" "}
                                {comment.article?.slug && user?.username ? (
                                  <Link
                                    to={`/articles/${user.username}/${comment.article.slug}#discussion`}
                                    className="font-medium text-content-secondary hover:text-content-accent hover:underline"
                                  >
                                    {comment.article.title}
                                  </Link>
                                ) : (
                                  <span>{comment.article?.title ?? "your article"}</span>
                                )}
                                {" · "}
                                {formatRelative(comment.createdAt)}
                              </p>
                            </div>
                          </div>

                          <Button
                            size="sm"
                            variant={replyingTo === comment._id ? "ghost" : "secondary"}
                            onClick={() => {
                              setReplyingTo(replyingTo === comment._id ? null : comment._id);
                              setReplyDraft("");
                            }}
                            className="h-8 text-xs"
                          >
                            {replyingTo === comment._id ? "Close" : "Reply"}
                          </Button>
                        </div>

                        <p className="mt-3 text-sm leading-6 text-content-secondary">{comment.body}</p>

                        <AnimatePresence initial={false}>
                          {replyingTo === comment._id ? (
                            <motion.div
                              key="reply-box"
                              initial={reducedMotion ? { opacity: 0 } : { opacity: 0, y: -4 }}
                              animate={{
                                opacity: 1,
                                y: 0,
                                transition: { duration: reducedMotion ? 0.08 : 0.16, ease: MOTION_EASE }
                              }}
                              exit={
                                reducedMotion
                                  ? { opacity: 0 }
                                  : { opacity: 0, y: -4, transition: { duration: 0.12, ease: MOTION_EXIT_EASE } }
                              }
                              className="mt-3 grid gap-2"
                            >
                              <textarea
                                value={replyDraft}
                                onChange={(event) => setReplyDraft(event.target.value)}
                                placeholder="Write a thoughtful reply..."
                                className="min-h-24 w-full rounded-md border border-subtle bg-surface p-3 text-sm text-content-primary placeholder:text-content-muted focus:border-accent focus:outline-none focus:ring-2 focus:ring-[var(--focus-ring)]"
                              />
                              <div className="flex justify-end gap-2">
                                <Button
                                  size="sm"
                                  variant="ghost"
                                  onClick={() => {
                                    setReplyingTo(null);
                                    setReplyDraft("");
                                  }}
                                >
                                  Cancel
                                </Button>
                                <Button
                                  size="sm"
                                  loading={replyState.isLoading}
                                  disabled={!replyDraft.trim()}
                                  onClick={async () => {
                                    try {
                                      await createComment({
                                        contentType: "article",
                                        contentId: comment.contentId,
                                        body: replyDraft.trim(),
                                        parentComment: comment._id
                                      }).unwrap();
                                      dispatch(pushToast({ title: "Reply sent", tone: "success" }));
                                      setReplyingTo(null);
                                      setReplyDraft("");
                                    } catch (error) {
                                      dispatch(
                                        pushToast({
                                          title: getErrorMessage(error, "Could not send reply."),
                                          tone: "error"
                                        })
                                      );
                                    }
                                  }}
                                >
                                  <Send className="h-3.5 w-3.5" aria-hidden="true" />
                                  <span>Send reply</span>
                                </Button>
                              </div>
                            </motion.div>
                          ) : null}
                        </AnimatePresence>
                      </motion.div>
                    ))
                  ) : (
                    <div className="rounded-lg border border-dashed border-subtle p-8 text-center">
                      <p className="text-sm font-medium text-content-primary">Inbox is clear</p>
                      <p className="mt-1 text-xs text-content-muted">
                        New reader comments on your articles will show up here for quick replies.
                      </p>
                    </div>
                  )}
                </div>
              )}
            </section>
          ) : null}
        </motion.div>
      </AnimatePresence>

      {/* Safe Delete Confirmation Dialog */}
      <ModalDialog
        open={Boolean(deleteTarget)}
        onClose={() => {
          if (!deleteState.isLoading) setDeleteTarget(null);
        }}
        title={deleteTarget?.status === "draft" ? "Delete draft?" : "Delete published article?"}
        description={
          deleteTarget?.status === "draft"
            ? `This permanently removes "${deleteTarget?.title || "Untitled"}" from your drafts.`
            : `This permanently deletes "${deleteTarget?.title || "this article"}" and removes it from readers.`
        }
        maxWidthClassName="max-w-md"
      >
        <div className="flex justify-end gap-2 pt-2">
          <Button
            variant="ghost"
            disabled={deleteState.isLoading}
            onClick={() => setDeleteTarget(null)}
          >
            Cancel
          </Button>
          <Button
            variant="danger"
            loading={deleteState.isLoading}
            onClick={() => void confirmDelete()}
          >
            Delete
          </Button>
        </div>
      </ModalDialog>
    </div>
  );
}

function KpiCard({
  index,
  reducedMotion,
  icon,
  label,
  value,
  detail,
  accent = false,
  onClick
}: {
  index: number;
  reducedMotion: boolean;
  icon: ReactNode;
  label: string;
  value: string;
  detail: string;
  accent?: boolean;
  onClick: () => void;
}) {
  return (
    <motion.button
      type="button"
      onClick={onClick}
      initial={reducedMotion ? false : { opacity: 0, y: 8 }}
      animate={{ opacity: 1, y: 0 }}
      transition={
        reducedMotion
          ? { duration: 0 }
          : { duration: MOTION_DURATION.reveal, delay: index * 0.03, ease: MOTION_EASE }
      }
      whileTap={reducedMotion ? undefined : { scale: 0.985 }}
      className={cn(
        "group relative flex h-full flex-col justify-between rounded-lg border p-4 text-left transition-[border-color,background-color] duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--focus-ring)]",
        accent
          ? "today-elevated-card border-accent/40 bg-surface-elevated hover:border-accent/70"
          : "border-subtle bg-surface hover:border-strong hover:bg-surface-elevated/40"
      )}
    >
      <div className="flex items-center justify-between gap-2">
        <span className="inline-flex items-center gap-1.5 text-xs font-medium text-content-muted">
          <span className={cn(accent ? "text-content-accent" : "text-content-muted group-hover:text-content-accent", "transition-colors")}>
            {icon}
          </span>
          <span>{label}</span>
        </span>
        <ArrowRight
          className="h-3.5 w-3.5 text-content-muted opacity-0 transition-[opacity,transform] duration-150 group-hover:translate-x-0.5 group-hover:opacity-100"
          aria-hidden="true"
        />
      </div>

      <div className="mt-3">
        <p className="text-2xl font-semibold tracking-tight text-content-primary tabular-nums sm:text-[1.75rem]">
          {value}
        </p>
        <p className="mt-1 truncate text-xs text-content-muted">{detail}</p>
      </div>
    </motion.button>
  );
}

function DraftList({
  drafts,
  detailed = false,
  reducedMotion,
  onEdit,
  onDelete,
  onNewDraft
}: {
  drafts: Article[];
  detailed?: boolean;
  reducedMotion: boolean;
  onEdit: (id: string) => void;
  onDelete?: (draft: Article) => void;
  onNewDraft: () => void;
}) {
  if (!drafts.length) {
    return (
      <div className="mt-4 rounded-lg border border-dashed border-subtle p-6 text-center">
        <p className="text-sm font-medium text-content-primary">No drafts in progress</p>
        <p className="mt-1 text-xs text-content-muted">
          Start an article whenever an idea is ready to explore.
        </p>
        <Button size="sm" variant="secondary" className="mt-4" onClick={onNewDraft}>
          <PenLine className="h-3.5 w-3.5 text-content-accent" aria-hidden="true" />
          <span>Start a draft</span>
        </Button>
      </div>
    );
  }

  return (
    <div className="mt-4 space-y-2.5">
      {drafts.map((draft, index) => {
        const words = countArticleWords(draft.content);
        const readMins = estimateReadMinutes(words);
        return (
          <motion.div
            key={draft._id}
            initial={reducedMotion ? false : { opacity: 0, y: 6 }}
            animate={{ opacity: 1, y: 0 }}
            transition={
              reducedMotion
                ? { duration: 0 }
                : {
                    duration: MOTION_DURATION.reveal,
                    delay: Math.min(index, 5) * 0.025,
                    ease: MOTION_EASE
                  }
            }
            className="group flex flex-col gap-3 rounded-lg border border-subtle bg-surface-subtle/40 p-4 transition-[border-color,background-color] duration-150 hover:border-strong hover:bg-surface-elevated/40 sm:flex-row sm:items-center sm:justify-between"
          >
            <button
              type="button"
              onClick={() => onEdit(draft._id)}
              className="min-w-0 flex-1 text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--focus-ring)] rounded-xs"
            >
              <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
                <h3 className="truncate text-sm font-semibold text-content-primary transition-colors group-hover:text-content-accent">
                  {draft.title || "Untitled draft"}
                </h3>
                <span className="rounded-sm border border-subtle bg-surface px-1.5 py-0.5 text-[10px] font-medium text-content-muted tabular-nums">
                  {words} words · {readMins} min
                </span>
              </div>
              <p className="mt-1 line-clamp-2 text-xs leading-5 text-content-secondary">
                {draft.excerpt || "No excerpt yet — open to keep shaping your draft."}
              </p>
              <p className="mt-1.5 text-[11px] text-content-muted">
                Edited {formatRelative(draft.updatedAt ?? draft.createdAt)}
              </p>
            </button>

            <div className="flex shrink-0 items-center gap-1.5 self-start sm:self-center">
              <Button
                size="sm"
                variant="secondary"
                onClick={() => onEdit(draft._id)}
                className="group/btn h-8 text-xs active:scale-[0.97]"
              >
                <span>{detailed ? "Continue writing" : "Resume"}</span>
                <ArrowRight className="h-3.5 w-3.5 transition-transform duration-150 group-hover/btn:translate-x-0.5" aria-hidden="true" />
              </Button>
              {onDelete ? (
                <Button
                  size="icon"
                  variant="ghost"
                  aria-label={`Delete ${draft.title || "draft"}`}
                  title="Delete draft"
                  onClick={() => onDelete(draft)}
                  className="h-8 w-8 text-content-muted hover:text-red-500"
                >
                  <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                </Button>
              ) : null}
            </div>
          </motion.div>
        );
      })}
    </div>
  );
}
