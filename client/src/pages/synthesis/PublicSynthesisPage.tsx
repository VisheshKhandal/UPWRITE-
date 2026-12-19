import { ArrowLeft, PenLine } from "lucide-react";
import { Link, useNavigate, useParams } from "react-router-dom";
import { useAppSelector } from "../../app/hooks";
import { ShareButton } from "../../components/common/ShareMenu";
import { Button } from "../../components/ui/Button";
import { getPublicOrigin } from "../../utils/share";
import { getErrorMessage } from "../../utils/errors";
import { SynthesisErrorBoundary } from "../../features/synthesis/components/SynthesisErrorBoundary";
import { SynthesisPreview } from "../../features/synthesis/components/SynthesisPreview";
import { usePublicSynthesisByIdQuery } from "../../features/synthesis/synthesisApi";

export function PublicSynthesisPage() {
  const { id = "" } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const viewer = useAppSelector((state) => state.auth.user);

  const { data: document, isLoading, isError, error, refetch } = usePublicSynthesisByIdQuery(
    id,
    { skip: !id }
  );

  if (isLoading) {
    return (
      <div className="synthesis-workspace app-fluid-page mx-auto w-full max-w-[44rem] space-y-6">
        <div className="h-10 w-36 animate-pulse rounded-lg bg-surface-subtle" />
        <div className="h-28 animate-pulse rounded-2xl bg-surface-subtle" />
        <div className="h-72 animate-pulse rounded-2xl bg-surface-subtle" />
      </div>
    );
  }

  if (isError || !document) {
    return (
      <div className="synthesis-workspace app-fluid-page mx-auto w-full max-w-xl py-16 text-center">
        <h1 className="font-editorial text-2xl font-semibold text-content-primary">
          Synthesis document unavailable
        </h1>
        <p className="mt-2 text-sm text-content-muted">
          {getErrorMessage(error, "This Synthesis may be private or no longer published.")}
        </p>
        <div className="mt-5 flex justify-center gap-2">
          <Button variant="secondary" onClick={() => navigate("/read")}>
            Explore Upwrite Read
          </Button>
          <Button onClick={() => void refetch()}>Retry</Button>
        </div>
      </div>
    );
  }

  const isAuthor = Boolean(viewer?._id && document.author?._id === viewer._id);
  const shareUrl = `${getPublicOrigin()}/synthesis/public/${document._id}`;

  return (
    <SynthesisErrorBoundary>
      <div className="synthesis-workspace app-fluid-page mx-auto w-full pb-4">
        <div className="mx-auto mb-6 flex max-w-3xl flex-wrap items-center justify-between gap-2">
          <Link
            to={document.author?.username ? `/profile/${document.author.username}` : "/read"}
            className="inline-flex items-center gap-1.5 text-xs font-medium text-content-secondary hover:text-content-primary"
          >
            <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
            {document.author?.username ? `@${document.author.username}` : "Back to Read"}
          </Link>

          {isAuthor ? (
            <Button
              size="sm"
              variant="secondary"
              onClick={() => navigate(`/synthesis/${document._id}`)}
              className="gap-1.5 rounded-xl"
            >
              <PenLine className="h-3.5 w-3.5" aria-hidden="true" />
              Edit in Workspace
            </Button>
          ) : null}
        </div>

        <SynthesisPreview
          document={document}
          headerRight={
            <ShareButton
              size="sm"
              variant="ghost"
              className="rounded-full"
              target={{
                kind: "page",
                id: document._id,
                title: document.title,
                subtitle: document.description || "Knowledge Synthesis on Upwrite",
                authorName: document.author?.name,
                url: shareUrl
              }}
            />
          }
        />
      </div>
    </SynthesisErrorBoundary>
  );
}

export default PublicSynthesisPage;
