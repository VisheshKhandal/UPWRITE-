import { BookOpen, Calendar, ExternalLink, Sparkles } from "lucide-react";
import { Link } from "react-router-dom";
import { EmptyState } from "../common/EmptyState";
import { ErrorState } from "../common/ErrorState";
import { Button } from "../ui/Button";
import { Card } from "../ui/Card";
import { FeedSkeleton } from "../ui/Skeleton";
import type {
  PublicPortfolioArtifact,
  PublicPortfolioResponse
} from "../../features/profiles/profilesApi";
import { formatDate } from "../../utils/formatDate";

const buildArtifactHref = (artifact: PublicPortfolioArtifact) =>
  artifact.kind === "article"
    ? `/articles/${artifact.authorUsername}/${artifact.slug ?? artifact._id}`
    : `/synthesis/public/${artifact._id}`;

function ArtifactLinkRow({ artifact }: { artifact: PublicPortfolioArtifact }) {
  return (
    <Link
      to={buildArtifactHref(artifact)}
      className="group flex flex-wrap items-start justify-between gap-3 rounded-xl border border-subtle bg-surface-subtle/40 px-3.5 py-2.5 transition-colors hover:border-strong hover:bg-surface-hover focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--focus-ring)]"
    >
      <div className="min-w-0 flex-1 space-y-1">
        <div className="flex flex-wrap items-center gap-2 text-[11px] text-content-muted">
          <span className="inline-flex items-center gap-1 rounded-full bg-surface px-2 py-0.5 font-medium text-content-accent">
            {artifact.kind === "article" ? (
              <BookOpen className="h-3 w-3" aria-hidden="true" />
            ) : (
              <Sparkles className="h-3 w-3" aria-hidden="true" />
            )}
            {artifact.kind === "article" ? "Article" : "Synthesis"}
          </span>
          {artifact.publishedAt ? (
            <span className="inline-flex items-center gap-1">
              <Calendar className="h-3 w-3" aria-hidden="true" />
              {formatDate(artifact.publishedAt)}
            </span>
          ) : null}
        </div>
        <p className="font-editorial text-sm font-semibold text-content-primary group-hover:text-content-accent">
          {artifact.title}
        </p>
        {artifact.summary ? (
          <p className="line-clamp-2 text-xs text-content-secondary">{artifact.summary}</p>
        ) : null}
      </div>
      <ExternalLink
        className="mt-1 h-3.5 w-3.5 shrink-0 text-content-muted transition-colors group-hover:text-content-accent"
        aria-hidden="true"
      />
    </Link>
  );
}

interface KnowledgePortfolioSectionProps {
  portfolio?: PublicPortfolioResponse;
  isLoading?: boolean;
  isError?: boolean;
  onRetry?: () => void;
  isOwnProfile?: boolean;
  ownerName?: string;
}

export function KnowledgePortfolioSection({
  portfolio,
  isLoading = false,
  isError = false,
  onRetry,
  isOwnProfile = false,
  ownerName
}: KnowledgePortfolioSectionProps) {
  if (isLoading) return <FeedSkeleton />;

  if (isError) {
    return (
      <ErrorState
        error={new Error("Could not load knowledge portfolio.")}
        onRetry={onRetry}
      />
    );
  }

  if (!portfolio || !portfolio.enabled) {
    return (
      <EmptyState
        title={isOwnProfile ? "Knowledge portfolio is hidden" : "No public knowledge portfolio"}
        description={
          isOwnProfile
            ? "Enable your Living Knowledge Portfolio in Settings to share selected topics and supporting public work."
            : `${ownerName ?? "This writer"} has not enabled a public knowledge portfolio.`
        }
        action={
          isOwnProfile ? (
            <Link to="/settings/profile">
              <Button size="sm">Configure in Settings</Button>
            </Link>
          ) : undefined
        }
      />
    );
  }

  const hasTopics = portfolio.topics.length > 0;
  const hasFeatured = portfolio.featured.length > 0;
  const hasRecent = portfolio.recentArtifacts.length > 0;

  return (
    <div className="space-y-6">
      {/* Intro & Author-authored description */}
      <Card className="space-y-2 p-5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <p className="text-[11px] font-semibold uppercase tracking-[0.14em] text-content-accent">
              Living Knowledge Portfolio
            </p>
            <h2 className="font-editorial text-lg font-semibold text-content-primary">
              Selected focus & public evidence
            </h2>
          </div>
          {isOwnProfile ? (
            <Link to="/settings/profile">
              <Button size="sm" variant="secondary">
                Edit portfolio
              </Button>
            </Link>
          ) : null}
        </div>
        {portfolio.description ? (
          <p className="text-sm leading-relaxed text-content-secondary">{portfolio.description}</p>
        ) : (
          <p className="text-xs text-content-muted">
            Topics below are selected by the author; linked items are published public articles and syntheses.
          </p>
        )}
      </Card>

      {/* Featured Public Work */}
      {hasFeatured ? (
        <section aria-label="Featured public work" className="space-y-3">
          <h3 className="text-xs font-semibold uppercase tracking-[0.14em] text-content-muted">
            Featured work
          </h3>
          <div className="grid gap-3 sm:grid-cols-2">
            {portfolio.featured.map((artifact) => (
              <ArtifactLinkRow key={`feat-${artifact.kind}-${artifact._id}`} artifact={artifact} />
            ))}
          </div>
        </section>
      ) : null}

      {/* Selected Topics & Supporting Public Evidence */}
      <section aria-label="Selected topics and public evidence" className="space-y-3">
        <div className="flex flex-wrap items-baseline justify-between gap-2">
          <h3 className="text-xs font-semibold uppercase tracking-[0.14em] text-content-muted">
            Selected topics ({portfolio.topics.length})
          </h3>
          <span className="text-[11px] text-content-muted">
            Evidence comes only from published public work tagged with each topic
          </span>
        </div>

        {!hasTopics ? (
          <EmptyState
            title="No topics selected yet"
            description={
              isOwnProfile
                ? "Add topics in Settings to organize your public writing and syntheses."
                : "No topics have been added to this portfolio yet."
            }
          />
        ) : (
          <div className="grid gap-4 md:grid-cols-2">
            {portfolio.topicEvidence.map((group) => (
              <Card key={group.topic} className="space-y-3 p-4">
                <div className="flex items-center justify-between gap-2">
                  <span className="inline-flex items-center rounded-full bg-accent-subtle px-2.5 py-0.5 text-xs font-semibold text-content-accent">
                    #{group.topic}
                  </span>
                  <span className="text-[11px] text-content-muted tabular-nums">
                    {group.artifacts.length}{" "}
                    {group.artifacts.length === 1 ? "public item" : "public items"}
                  </span>
                </div>

                {group.artifacts.length === 0 ? (
                  <p className="text-xs text-content-muted">
                    No published public articles or syntheses tagged #{group.topic} yet.
                  </p>
                ) : (
                  <div className="space-y-2">
                    {group.artifacts.map((artifact) => (
                      <ArtifactLinkRow
                        key={`topic-${group.topic}-${artifact.kind}-${artifact._id}`}
                        artifact={artifact}
                      />
                    ))}
                  </div>
                )}
              </Card>
            ))}
          </div>
        )}
      </section>

      {/* Recent Public Artifacts Timeline */}
      <section aria-label="Recent public work" className="space-y-3">
        <h3 className="text-xs font-semibold uppercase tracking-[0.14em] text-content-muted">
          Recent public work
        </h3>
        {!hasRecent ? (
          <EmptyState
            title="No published public work yet"
            description="Published public articles and syntheses will appear here automatically."
          />
        ) : (
          <div className="space-y-2">
            {portfolio.recentArtifacts.map((artifact) => (
              <ArtifactLinkRow
                key={`recent-${artifact.kind}-${artifact._id}`}
                artifact={artifact}
              />
            ))}
          </div>
        )}
      </section>
    </div>
  );
}
