
import { useMemo, useState } from "react";
import { Link, useLocation, useNavigate, useParams } from "react-router-dom";
import { motion } from "framer-motion";
import { ArticleCard } from "../../components/article/ArticleCard";
import { EmptyState } from "../../components/common/EmptyState";
import { ErrorState } from "../../components/common/ErrorState";
import { LearningLoopStrip } from "../../components/common/LearningLoopStrip";
import { ProfileHeader } from "../../components/profile/ProfileHeader";
import { FollowConnectionsModal, type FollowConnectionsTab } from "../../components/profile/FollowConnectionsModal";
import { PostCard } from "../../components/feed/PostCard";
import { FeedSkeleton } from "../../components/ui/Skeleton";
import { Tabs } from "../../components/ui/Tabs";
import { Button } from "../../components/ui/Button";
import { Card } from "../../components/ui/Card";
import { useAppDispatch, useAppSelector } from "../../app/hooks";
import { useArticlesQuery, useDeleteArticleMutation, useMyArticlesQuery } from "../../features/articles/articlesApi";
import { usePostsQuery } from "../../features/posts/postsApi";
import { useProfileQuery } from "../../features/profiles/profilesApi";
import { usePublicSynthesesQuery } from "../../features/synthesis/synthesisApi";
import { formatRelativeSavedTime } from "../../features/synthesis/utils/synthesis.utils";
import { pushToast } from "../../features/ui/uiSlice";
import { recordArticleActivation } from "../../motion/articleTransition";
import { getLocalRevealTransition, useReducedMotionPreference } from "../../motion/system";
import { getErrorMessage } from "../../utils/errors";
import { formatDate } from "../../utils/formatDate";

type ProfileTab = "articles" | "posts" | "syntheses" | "drafts" | "activity";

export default function ProfilePage() {
  const { username = "" } = useParams();
  const navigate = useNavigate();
  const location = useLocation();
  const dispatch = useAppDispatch();
  const currentUser = useAppSelector((state) => state.auth.user);
  const reducedMotion = useReducedMotionPreference();
  const localReveal = getLocalRevealTransition(reducedMotion);
  const isOwnProfile = currentUser?.username === username;
  const profile = useProfileQuery(username, { skip: !username });
  const articles = useArticlesQuery(
    { limit: 12, author: profile.data?.username },
    { skip: !profile.data?.username }
  );
  const posts = usePostsQuery(
    { limit: 12, author: profile.data?.username },
    { skip: !profile.data?.username }
  );
  const publicSyntheses = usePublicSynthesesQuery(
    { limit: 12, author: profile.data?.username },
    { skip: !profile.data?.username }
  );
  const drafts = useMyArticlesQuery({ status: "draft", limit: 20 }, { skip: !isOwnProfile });
  const [deleteArticle, deleteState] = useDeleteArticleMutation();
  const [deletingId, setDeletingId] = useState<string | null>(null);
  const [activeTab, setActiveTab] = useState<ProfileTab>("articles");
  const [connectionsModal, setConnectionsModal] = useState<{ open: boolean; tab: FollowConnectionsTab }>({
    open: false,
    tab: "followers"
  });

  const openConnections = (tab: FollowConnectionsTab) => setConnectionsModal({ open: true, tab });

  const isLoading = profile.isLoading || articles.isLoading || posts.isLoading;

  const tabs = useMemo(() => {
    const items: Array<{ value: ProfileTab; label: string }> = [
      { value: "articles", label: "Articles" },
      { value: "posts", label: "Learning Logs" },
      { value: "syntheses", label: "Syntheses" },
      { value: "activity", label: "Activity" }
    ];

    if (isOwnProfile) {
      items.splice(2, 0, { value: "drafts", label: "Drafts" });
    }

    return items;
  }, [isOwnProfile]);

  const handleContinue = (draftId: string) => navigate(`/write/${draftId}`);

  const handleDelete = async (draftId: string) => {
    try {
      setDeletingId(draftId);
      await deleteArticle(draftId).unwrap();
      dispatch(pushToast({ title: "Draft deleted", tone: "success" }));
    } catch (error) {
      dispatch(pushToast({ title: getErrorMessage(error, "Could not delete draft"), tone: "error" }));
    } finally {
      setDeletingId(null);
    }
  };

if (profile.isLoading) return <FeedSkeleton />;
if (profile.error || !profile.data) {
  const status = (profile.error as { status?: number } | undefined)?.status;
  if (status === 403) {
    return (
      <div className="app-fluid-page mx-auto w-full">
        <EmptyState
          title="This profile is private"
          description={`@${username} has limited who can view their profile details.`}
        />
      </div>
    );
  }
  return <ErrorState error={profile.error} />;
}

  const completionScore = [
    profile.data.name,
    profile.data.username,
    profile.data.interests?.length,
    profile.data.skills?.length,
    (articles.data?.length ?? 0) + (posts.data?.length ?? 0)
  ].filter(Boolean).length;
  const profileStrength = Math.round((completionScore / 5) * 100);
  const featuredArticle = articles.data?.[0] ?? null;
  const totalReads = articles.data?.reduce((sum, article) => sum + (article.stats?.viewsCount ?? 0), 0) ?? 0;
  const totalLikes = profile.data?.likesReceived ?? articles.data?.reduce((sum, article) => sum + (article.stats?.likesCount ?? 0), 0) ?? 0;
  const learningTopics = Array.from(new Set([
    ...(profile.data?.interests ?? []),
    ...(profile.data?.skills ?? []),
    ...(articles.data ?? []).flatMap((article) => article.tags ?? []),
    ...(posts.data ?? []).flatMap((post) => post.tags ?? [])
  ])).slice(0, 8);
  const latestLearningItems = [
    ...(posts.data ?? []).map((post) => ({ id: post._id, label: "Learning log", title: post.title || post.body.slice(0, 80), date: post.createdAt })),
    ...(articles.data ?? []).map((article) => ({ id: article._id, label: "Article", title: article.title, date: article.publishedAt ?? article.createdAt }))
  ].sort((a, b) => new Date(b.date).getTime() - new Date(a.date).getTime()).slice(0, 4);

  const stats: Array<{ label: string; value: number; onClick?: () => void }> = [
    { label: "Articles", value: profile.data?.stats?.articlesCount ?? 0 },
    { label: "Learning Logs", value: profile.data?.stats?.postsCount ?? 0 },
    { label: "Total reads", value: totalReads },
    { label: "Total likes", value: totalLikes },
    { label: "Followers", value: profile.data?.stats?.followersCount ?? 0, onClick: () => openConnections("followers") },
    { label: "Following", value: profile.data?.stats?.followingCount ?? 0, onClick: () => openConnections("following") }
  ];

  const pinnedInstanceId = featuredArticle ? `profile-pinned-${featuredArticle._id}` : "profile-pinned";

  return (
    <div className="app-fluid-page mx-auto w-full space-y-6">
      <ProfileHeader
        profile={profile.data}
        isOwnProfile={isOwnProfile}
        onEdit={() => navigate("/settings/profile")}
        onOpenConnections={openConnections}
      />

      <Card className="overflow-hidden rounded-2xl border-ink-200/80 p-0 dark:border-ink-800/80">
        <div className="grid grid-cols-2 divide-x divide-y divide-ink-200/70 dark:divide-ink-800/70 sm:grid-cols-3 lg:grid-cols-6 lg:divide-y-0">
          {stats.map((item) =>
            item.onClick ? (
              <button
                key={item.label}
                type="button"
                onClick={item.onClick}
                className="flex flex-col items-start justify-center px-5 py-4 text-left transition hover:bg-ink-50/80 dark:hover:bg-ink-900/60"
              >
                <span className="text-2xl font-semibold text-ink-950 tabular-nums dark:text-ink-50">{item.value}</span>
                <span className="mt-1 text-xs font-medium text-ink-500">{item.label}</span>
              </button>
            ) : (
              <div key={item.label} className="flex flex-col items-start justify-center px-5 py-4">
                <span className="text-2xl font-semibold text-ink-950 tabular-nums dark:text-ink-50">{item.value}</span>
                <span className="mt-1 text-xs font-medium text-ink-500">{item.label}</span>
              </div>
            )
          )}
        </div>
      </Card>

      {isOwnProfile && profileStrength < 100 ? (
        <div className="flex flex-col gap-3 rounded-2xl border border-ink-200/80 bg-white/80 px-5 py-3.5 dark:border-ink-800/80 dark:bg-ink-900/50 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex items-center gap-3">
            <span className="inline-flex h-8 min-w-12 items-center justify-center rounded-full bg-accent-500/10 px-2.5 text-xs font-semibold text-accent-700 tabular-nums dark:bg-accent-400/15 dark:text-accent-300">
              {profileStrength}%
            </span>
            <p className="text-sm text-ink-600 dark:text-ink-300">
              Complete your bio, topics, and links to strengthen your creator profile.
            </p>
          </div>
          <Button variant="secondary" size="sm" onClick={() => navigate("/settings/profile")} className="shrink-0 rounded-full">
            Complete profile
          </Button>
        </div>
      ) : null}

      <section className="grid gap-4 lg:grid-cols-[1.25fr_0.95fr]">
        <Card className="flex flex-col justify-between rounded-2xl border-ink-200/80 p-6 dark:border-ink-800/80">
          <div>
            <p className="text-xs font-semibold uppercase tracking-[0.16em] text-accent-700 dark:text-accent-300">Featured work</p>
            <h2 className="mt-1.5 text-xl font-semibold text-ink-950 dark:text-ink-50">
              {isOwnProfile ? "Spotlight your best work" : `${profile.data.name}'s latest feature`}
            </h2>
          </div>
          {featuredArticle ? (
            <div data-article-instance={pinnedInstanceId} className="mt-4 rounded-2xl border border-ink-200/80 bg-ink-50/70 p-5 dark:border-ink-800 dark:bg-ink-950/60">
              <h3 className="text-lg font-semibold leading-snug text-ink-950 dark:text-ink-50">{featuredArticle.title}</h3>
              <p className="mt-2 line-clamp-3 text-sm text-ink-600 dark:text-ink-400">{featuredArticle.excerpt}</p>
              <div className="mt-4 flex items-center justify-between gap-3">
                <span className="rounded-full bg-ink-200/70 px-2.5 py-1 text-[11px] font-medium text-ink-700 dark:bg-ink-800 dark:text-ink-300">
                  {featuredArticle.readingTimeMinutes} min read
                </span>
                <Button
                  size="sm"
                  variant="secondary"
                  className="rounded-full"
                  onClick={() => {
                    recordArticleActivation({
                      slug: featuredArticle.slug,
                      instanceId: pinnedInstanceId,
                      mode: "open",
                      sourcePath: `${location.pathname}${location.search}`,
                      sourceScrollY: window.scrollY
                    });
                    navigate(`/articles/${profile.data?.username}/${featuredArticle.slug}`, {
                      state: { initialArticle: featuredArticle }
                    });
                  }}
                >
                  Read article
                </Button>
              </div>
            </div>
          ) : (
            <div className="mt-4 rounded-2xl border border-dashed border-ink-200 bg-ink-50/60 p-6 text-center text-sm text-ink-500 dark:border-ink-800 dark:bg-ink-950/50 dark:text-ink-400">
              No featured article yet.
              {isOwnProfile ? (
                <div className="mt-3">
                  <Button variant="secondary" size="sm" className="rounded-full" onClick={() => navigate("/write")}>
                    Write your next feature
                  </Button>
                </div>
              ) : null}
            </div>
          )}
        </Card>

        <Card className="rounded-2xl border-ink-200/80 p-6 dark:border-ink-800/80">
          <p className="text-xs font-semibold uppercase tracking-[0.16em] text-accent-700 dark:text-accent-300">Learning topics</p>
          <h2 className="mt-1.5 text-xl font-semibold text-ink-950 dark:text-ink-50">Public knowledge identity</h2>
          <div className="mt-4 flex flex-wrap gap-2">
            {learningTopics.map((topic) => (
              <span key={topic} className="rounded-full border border-ink-200/80 bg-ink-50 px-3 py-1.5 text-xs font-medium text-ink-700 dark:border-ink-800 dark:bg-ink-950 dark:text-ink-200">
                {topic}
              </span>
            ))}
            {!learningTopics.length ? (
              <p className="text-sm text-ink-500">Add interests, skills, or tags to highlight what you write and learn about.</p>
            ) : null}
          </div>
          <div className="mt-5 border-t border-ink-200/70 pt-4 dark:border-ink-800/70">
            <p className="text-xs font-semibold uppercase tracking-[0.16em] text-ink-500">Recent timeline</p>
            <div className="mt-3 space-y-2.5">
              {latestLearningItems.slice(0, 3).map((item) => (
                <div key={`${item.label}-${item.id}`} className="flex items-start justify-between gap-3 rounded-xl bg-ink-50/80 px-3.5 py-2.5 dark:bg-ink-950/60">
                  <div className="min-w-0">
                    <p className="text-[11px] font-semibold uppercase tracking-[0.12em] text-accent-700 dark:text-accent-300">{item.label}</p>
                    <p className="mt-0.5 truncate text-sm font-medium text-ink-900 dark:text-ink-100">{item.title}</p>
                  </div>
                  <span className="shrink-0 text-[11px] text-ink-500">{formatDate(item.date)}</span>
                </div>
              ))}
              {!latestLearningItems.length ? (
                <p className="text-xs text-ink-500">Published articles and learning logs will appear here.</p>
              ) : null}
            </div>
          </div>
        </Card>
      </section>

      <LearningLoopStrip current="Publish" next="Keep learning in public" />

      <section className="space-y-5">
        <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <p className="text-sm uppercase tracking-[0.16em] text-accent-700 dark:text-accent-300">Creator dashboard</p>
            <h1 className="text-3xl font-semibold text-ink-950 dark:text-ink-50">{profile.data.name}&apos;s content</h1>
          </div>
          <Tabs value={activeTab} onChange={setActiveTab} items={tabs} />
        </div>

        <motion.div
          key={activeTab}
          initial={localReveal.initial}
          animate={localReveal.animate}
          transition={localReveal.transition}
        >
        {activeTab === "articles" ? (
          isLoading ? (
            <FeedSkeleton />
          ) : articles.data?.length ? (
            <div className="grid gap-4 md:grid-cols-2">
              {articles.data.map((article) => <ArticleCard key={article._id} article={article} />)}
            </div>
          ) : (
            <EmptyState title="No articles yet" description="This creator has not published any articles yet." />
          )
        ) : activeTab === "posts" ? (
          isLoading ? (
            <FeedSkeleton />
          ) : posts.data?.length ? (
            <div className="grid gap-4">
              {posts.data.map((post) => <PostCard key={post._id} post={post} />)}
            </div>
          ) : (
            <EmptyState title="No posts yet" description="This creator has not shared any posts yet." />
          )
        ) : activeTab === "syntheses" ? (
          publicSyntheses.isLoading ? (
            <FeedSkeleton />
          ) : publicSyntheses.data?.items?.length ? (
            <div className="grid gap-4 md:grid-cols-2">
              {publicSyntheses.data.items.map((item) => (
                <Card key={item._id} className="flex flex-col justify-between p-5">
                  <div>
                    <div className="flex items-center justify-between gap-2 text-xs text-content-muted">
                      <span className="font-medium text-content-accent">Synthesis</span>
                      <span>
                        {item.publishedAt ? `Published ${formatRelativeSavedTime(item.publishedAt)}` : ""}
                      </span>
                    </div>
                    <h3 className="mt-2 font-editorial text-xl font-semibold text-content-primary">
                      {item.title}
                    </h3>
                    {item.description ? (
                      <p className="mt-1.5 line-clamp-2 text-sm text-content-secondary">
                        {item.description}
                      </p>
                    ) : null}
                  </div>
                  <div className="mt-4 flex items-center justify-between border-t border-subtle pt-3 text-xs text-content-muted">
                    <span>
                      {item.sourcesCount} {item.sourcesCount === 1 ? "source" : "sources"} ·{" "}
                      {item.sectionsCount} {item.sectionsCount === 1 ? "section" : "sections"}
                    </span>
                    <Button
                      size="sm"
                      variant="secondary"
                      onClick={() => navigate(`/synthesis/public/${item._id}`)}
                    >
                      Read Synthesis
                    </Button>
                  </div>
                </Card>
              ))}
            </div>
          ) : (
            <EmptyState
              title="No published syntheses yet"
              description={
                isOwnProfile
                  ? "Publish a Synthesis document to showcase how you connect ideas across your reading."
                  : "This creator has not published any Synthesis documents yet."
              }
              action={
                isOwnProfile ? (
                  <Button variant="secondary" onClick={() => navigate("/synthesis")}>
                    Open Synthesis
                  </Button>
                ) : undefined
              }
            />
          )
        ) : activeTab === "drafts" ? (
          isOwnProfile ? (
            drafts.isLoading ? (
              <FeedSkeleton />
            ) : drafts.error ? (
              <ErrorState error={drafts.error} />
            ) : drafts.data?.length ? (
              <div className="grid gap-4">
                {drafts.data.map((draft) => (
                  <Card key={draft._id} className="p-5">
                    <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
                      <div>
                        <p className="text-sm font-medium uppercase tracking-[0.16em] text-ink-500 dark:text-ink-400">Draft</p>
                        <h3 className="mt-2 text-xl font-semibold text-ink-950 dark:text-ink-50">{draft.title || "Untitled draft"}</h3>
                        <div className="mt-2 flex flex-wrap gap-2 text-sm text-ink-600 dark:text-ink-400">
                          <span>Last updated {formatDate(draft.updatedAt ?? draft.createdAt)}</span>
                          <span className="capitalize">Status: {draft.status}</span>
                        </div>
                      </div>
                      <div className="flex flex-wrap gap-2">
                        <Button variant="secondary" size="sm" onClick={() => handleContinue(draft._id)}>
                          Continue editing
                        </Button>
                        <Button
                          variant="danger"
                          size="sm"
                          loading={deleteState.isLoading && deletingId === draft._id}
                          onClick={() => handleDelete(draft._id)}
                        >
                          Delete draft
                        </Button>
                      </div>
                    </div>
                  </Card>
                ))}
              </div>
            ) : (
              <EmptyState
                title="No drafts yet"
                description="Save a draft from the writing page and it will appear here for easy access."
                action={<Button onClick={() => navigate("/write")}>Create first draft</Button>}
              />
            )
          ) : (
            <EmptyState title="Drafts are private" description="Drafts are only visible to the profile owner." />
          )
        ) : (
          <div className="grid gap-4 xl:grid-cols-[1.2fr_0.8fr]">
            <Card className="p-5">
              <h2 className="text-xl font-semibold text-ink-950 dark:text-ink-50">Activity overview</h2>
              <p className="mt-2 text-sm text-ink-600 dark:text-ink-400">
                Stay on top of your creator momentum and see how your work is resonating.
              </p>
              <div className="mt-6 grid gap-4 sm:grid-cols-2">
                <Card className="rounded-xl p-5">
                  <p className="text-sm text-ink-500">Published articles</p>
                  <p className="mt-3 text-3xl font-semibold text-ink-950 dark:text-ink-50">{profile.data.stats?.articlesCount ?? 0}</p>
                </Card>
                <Card className="rounded-xl p-5">
                  <p className="text-sm text-ink-500">Published posts</p>
                  <p className="mt-3 text-3xl font-semibold text-ink-950 dark:text-ink-50">{profile.data.stats?.postsCount ?? 0}</p>
                </Card>
                <Card className="rounded-xl p-5">
                  <p className="text-sm text-ink-500">Likes received</p>
                  <p className="mt-3 text-3xl font-semibold text-ink-950 dark:text-ink-50">{profile.data.likesReceived ?? 0}</p>
                </Card>
                <Card className="rounded-xl p-0 transition hover:border-accent-500/60">
                  <button type="button" onClick={() => openConnections("followers")} className="block w-full p-5 text-left">
                    <p className="text-sm text-ink-500">Followers</p>
                    <p className="mt-3 text-3xl font-semibold text-ink-950 dark:text-ink-50">{profile.data.stats?.followersCount ?? 0}</p>
                  </button>
                </Card>
                <Card className="rounded-xl p-0 transition hover:border-accent-500/60">
                  <button type="button" onClick={() => openConnections("following")} className="block w-full p-5 text-left">
                    <p className="text-sm text-ink-500">Following</p>
                    <p className="mt-3 text-3xl font-semibold text-ink-950 dark:text-ink-50">{profile.data.stats?.followingCount ?? 0}</p>
                  </button>
                </Card>
              </div>
            </Card>
            <Card className="p-5">
              <h2 className="text-xl font-semibold text-ink-950 dark:text-ink-50">What&apos;s next</h2>
              <p className="mt-2 text-sm text-ink-600 dark:text-ink-400">Use this space to publish more content, grow your audience, and keep your profile in sync.</p>
              <div className="mt-5 flex flex-col gap-3">
                <Button variant="secondary" onClick={() => navigate("/write")}>Write a new article</Button>
                <Button variant="secondary" onClick={() => navigate("/write")}>Share an update</Button>
                <Button variant="ghost" onClick={() => navigate("/notifications")}>Review notifications</Button>
              </div>
            </Card>
          </div>
        )}
        </motion.div>
      </section>

      <FollowConnectionsModal
        open={connectionsModal.open}
        onClose={() => setConnectionsModal((prev) => ({ ...prev, open: false }))}
        userId={profile.data._id}
        profileName={profile.data.name}
        activeTab={connectionsModal.tab}
        onTabChange={(tab) => setConnectionsModal((prev) => ({ ...prev, tab }))}
        followersCount={profile.data.stats?.followersCount ?? 0}
        followingCount={profile.data.stats?.followingCount ?? 0}
      />
    </div>
  );
}
