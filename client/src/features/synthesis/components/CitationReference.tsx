import { useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import { AlertTriangle, BookOpen, ExternalLink, Lock, Quote, X } from "lucide-react";
import { Link } from "react-router-dom";
import { MOTION_EASE, useReducedMotionPreference } from "../../../motion/system";
import { cn } from "../../../utils/cn";
import type { PublicVerifiedCitation, SynthesisCitation } from "../synthesis.types";
import { buildArticleRoute, resolveCitationDisplayLabel } from "../utils/synthesis.utils";

type AnyCitation = SynthesisCitation | PublicVerifiedCitation;

interface CitationReferencePillProps {
  citation: AnyCitation;
  index: number;
  isPublicView?: boolean;
  onRemove?: (citationId: string) => void;
}

export function CitationReferencePill({
  citation,
  index,
  isPublicView = false,
  onRemove
}: CitationReferencePillProps) {
  const [expanded, setExpanded] = useState(false);
  const reducedMotion = useReducedMotionPreference();
  const label = resolveCitationDisplayLabel(citation, index);

  const nestedArticle = "article" in citation ? citation.article : undefined;
  const resolvedTitle = citation.articleTitle?.trim() || nestedArticle?.title?.trim();
  const resolvedAuthorName = citation.authorName?.trim() || nestedArticle?.author?.name?.trim();
  const isPrivateNote = "noteId" in citation && Boolean(citation.noteId) && !citation.highlightId;
  const articleRoute = buildArticleRoute(
    nestedArticle
      ? nestedArticle
      : (citation as { articleSlug?: string; authorUsername?: string })
  );
  const excerptAvailable =
    "excerptAvailable" in citation ? citation.excerptAvailable !== false : Boolean(citation.snapshot);
  const articleAvailable =
    "articleAvailable" in citation ? citation.articleAvailable !== false : Boolean(resolvedTitle);

  return (
    <div className="inline-flex max-w-full flex-col">
      <div
        className={cn(
          "inline-flex items-center gap-1 rounded-full border text-xs transition-all duration-150",
          !articleAvailable
            ? "border-amber-500/40 bg-amber-500/10 text-amber-300"
            : expanded
              ? "synthesis-card-selected text-content-accent"
              : "synthesis-input-clean text-content-secondary hover:text-content-primary"
        )}
      >
        <button
          type="button"
          onClick={() => setExpanded((prev) => !prev)}
          aria-expanded={expanded}
          className="inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--focus-ring)]"
        >
          {!articleAvailable ? (
            <AlertTriangle className="h-3 w-3 shrink-0" aria-hidden="true" />
          ) : isPrivateNote && !isPublicView ? (
            <Lock className="h-3 w-3 shrink-0 text-content-muted" aria-hidden="true" />
          ) : (
            <Quote className="h-3 w-3 shrink-0 text-content-accent" aria-hidden="true" />
          )}
          <span className="max-w-[14rem] truncate font-medium">{label}</span>
        </button>

        {onRemove ? (
          <button
            type="button"
            onClick={() => onRemove(citation.id)}
            aria-label={`Detach citation ${label}`}
            className="mr-1 grid h-4 w-4 place-items-center rounded-full text-content-muted transition-colors hover:bg-surface-hover hover:text-content-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--focus-ring)]"
          >
            <X className="h-3 w-3" aria-hidden="true" />
          </button>
        ) : null}
      </div>

      <AnimatePresence initial={false}>
        {expanded ? (
          <motion.div
            initial={reducedMotion ? { opacity: 0 } : { opacity: 0, height: 0, y: -4 }}
            animate={{ opacity: 1, height: "auto", y: 0 }}
            exit={reducedMotion ? { opacity: 0 } : { opacity: 0, height: 0, y: -4 }}
            transition={{ duration: reducedMotion ? 0.08 : 0.18, ease: MOTION_EASE.out }}
            className="overflow-hidden"
          >
            <div className="synthesis-card mt-2 max-w-md rounded-xl p-3 text-xs">
              <div className="flex items-start justify-between gap-2">
                <div className="min-w-0">
                  <p className="font-medium text-content-primary">
                    {resolvedTitle || "Original article unavailable"}
                  </p>
                  {resolvedAuthorName ? (
                    <p className="text-[11px] text-content-muted">by {resolvedAuthorName}</p>
                  ) : null}
                </div>
                {articleRoute && articleAvailable ? (
                  <Link
                    to={articleRoute}
                    className="inline-flex shrink-0 items-center gap-1 rounded-full border border-subtle px-2 py-0.5 text-[11px] font-medium text-content-accent transition-colors hover:border-accent"
                  >
                    Open source
                    <ExternalLink className="h-3 w-3" aria-hidden="true" />
                  </Link>
                ) : null}
              </div>

              {excerptAvailable && citation.snapshot ? (
                <blockquote className="mt-2 border-l-2 border-accent pl-2.5 italic leading-relaxed text-content-secondary">
                  “{citation.snapshot}”
                </blockquote>
              ) : (
                <p className="mt-2 flex items-center gap-1.5 text-[11px] text-content-muted">
                  <BookOpen className="h-3.5 w-3.5" aria-hidden="true" />
                  {isPublicView
                    ? "Attributed to source record (passage excerpt omitted or from private notes)."
                    : "Original passage snapshot unavailable."}
                </p>
              )}
            </div>
          </motion.div>
        ) : null}
      </AnimatePresence>
    </div>
  );
}

interface CitationListProps {
  citations: AnyCitation[];
  citationIds: string[];
  allCitationsLookup?: AnyCitation[];
  isPublicView?: boolean;
  onRemoveCitation?: (citationId: string) => void;
}

export function CitationList({
  citations,
  citationIds,
  allCitationsLookup,
  isPublicView = false,
  onRemoveCitation
}: CitationListProps) {
  const lookup = allCitationsLookup ?? citations;
  const matched = citationIds
    .map((id) => {
      const idx = lookup.findIndex((c) => c.id === id);
      if (idx === -1) return null;
      return { citation: lookup[idx], index: idx };
    })
    .filter((entry): entry is { citation: AnyCitation; index: number } => Boolean(entry));

  if (matched.length === 0) return null;

  return (
    <div className="flex flex-wrap items-start gap-2 pt-1.5">
      {matched.map(({ citation, index }) => (
        <CitationReferencePill
          key={citation.id}
          citation={citation}
          index={index}
          isPublicView={isPublicView}
          onRemove={onRemoveCitation}
        />
      ))}
    </div>
  );
}
