import { Heart } from "lucide-react";
import type { Article } from "../../types/models";
import { cn } from "../../utils/cn";
import { buildArticleShareUrl } from "../../utils/share";
import { AuthPrompt } from "../auth/AuthPrompt";
import { ShareButton } from "../common/ShareMenu";
import { SaveToCollectionButton } from "../saved/SaveToCollectionButton";

interface ReadArticleActionsProps {
  article: Article;
  liked: boolean;
  likesCount: number;
  justLiked: boolean;
  liking: boolean;
  onLike: () => void;
  authOpen: boolean;
  onCloseAuth: () => void;
  coverSrc?: string;
  quietOnDesktop?: boolean;
  className?: string;
}

export const ReadArticleActions = ({
  article,
  liked,
  likesCount,
  justLiked,
  liking,
  onLike,
  authOpen,
  onCloseAuth,
  coverSrc,
  quietOnDesktop = true,
  className
}: ReadArticleActionsProps) => {
  const authorUsername = article.author?.username?.trim();
  const hasActiveState = Boolean(liked || article.viewerSaved);

  return (
    <>
      <div
        data-active={hasActiveState ? "true" : undefined}
        className={cn(
          "inline-flex shrink-0 items-center gap-0.5",
          quietOnDesktop && "read-row-quiet-action",
          className
        )}
      >
        <button
          type="button"
          disabled={liking}
          onClick={(event) => {
            event.stopPropagation();
            void onLike();
          }}
          aria-pressed={liked}
          aria-label={liked ? `Unlike ${article.title}` : `Like ${article.title}`}
          title={liked ? "Unlike" : "Like"}
          className={cn(
            "inline-flex h-9 items-center gap-1.5 rounded-md px-2 text-xs font-medium transition-[background-color,color,transform] duration-150 hover:bg-surface-hover active:scale-95 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--focus-ring)] disabled:opacity-60 sm:h-8",
            liked ? "text-red-500" : "text-content-muted hover:text-content-primary"
          )}
        >
          <Heart
            className={cn(
              "h-4 w-4 transition-transform duration-150 motion-reduce:scale-100 sm:h-3.5 sm:w-3.5",
              liked && "fill-current",
              justLiked && "scale-125"
            )}
            aria-hidden="true"
          />
          {likesCount > 0 ? (
            <span className="tabular-nums text-content-muted" data-pref="like-counts">
              {likesCount}
            </span>
          ) : null}
        </button>

        <SaveToCollectionButton
          contentType="article"
          contentId={article._id}
          initialSaved={article.viewerSaved}
          compact
          quiet
          className="h-9 w-9 rounded-md px-0 sm:h-8 sm:w-8 [&_svg]:h-4 [&_svg]:w-4 sm:[&_svg]:h-3.5 sm:[&_svg]:w-3.5"
        />

        <ShareButton
          compact
          quiet
          align="right"
          ariaLabel={`Share ${article.title}`}
          className="h-9 w-9 rounded-md px-0 sm:h-8 sm:w-8 [&_svg]:h-4 [&_svg]:w-4 sm:[&_svg]:h-3.5 sm:[&_svg]:w-3.5"
          target={{
            kind: "article",
            id: article._id,
            title: article.title,
            authorName: article.author?.name ?? authorUsername,
            readingTimeMinutes: article.readingTimeMinutes,
            imageUrl: coverSrc,
            url: buildArticleShareUrl(authorUsername, article.slug)
          }}
        />
      </div>

      <AuthPrompt
        open={authOpen}
        message="Sign in to like this article."
        action="like"
        contentType="article"
        contentId={article._id}
        onClose={onCloseAuth}
      />
    </>
  );
};
