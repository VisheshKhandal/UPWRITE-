import { BookMarked, CheckCircle2, ExternalLink, HelpCircle, PenLine, Sparkles } from "lucide-react";
import { Link } from "react-router-dom";
import { ReaderMarkdown } from "../../../components/article/ReaderMarkdown";
import { Avatar } from "../../../components/ui/Avatar";
import { Badge } from "../../../components/ui/Badge";
import type { ImageAsset } from "../../../types/models";
import { getImageSrc } from "../../../utils/image";
import type { PublicSynthesisDocument } from "../synthesis.types";
import { CONTENT_ORIGIN_LABELS } from "../utils/synthesis.utils";
import { CitationList, CitationReferencePill } from "./CitationReference";

interface SynthesisPreviewProps {
  document: PublicSynthesisDocument;
  compactHeader?: boolean;
  headerRight?: React.ReactNode;
}

export function SynthesisPreview({
  document,
  compactHeader = false,
  headerRight
}: SynthesisPreviewProps) {
  return (
    <article className="mx-auto w-full max-w-[44rem] space-y-9">
      <header className="space-y-4 border-b border-subtle pb-7">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-2 text-xs text-content-muted">
            <span className="synthesis-card-selected inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 font-medium text-content-accent">
              <Sparkles className="h-3 w-3" aria-hidden="true" />
              Synthesis Document
            </span>
            {document.publishedAt ? (
              <span>
                Published{" "}
                {new Date(document.publishedAt).toLocaleDateString(undefined, {
                  month: "short",
                  day: "numeric",
                  year: "numeric"
                })}
              </span>
            ) : null}
          </div>
          {headerRight}
        </div>

        <h1
          className={
            compactHeader
              ? "font-editorial text-2xl font-semibold leading-tight tracking-tight text-content-primary"
              : "font-editorial text-3xl font-semibold leading-[1.12] tracking-tight text-content-primary sm:text-[2.6rem]"
          }
        >
          {document.title || "Untitled Synthesis"}
        </h1>

        {document.description ? (
          <p className="text-[1.0625rem] leading-relaxed text-content-secondary">
            {document.description}
          </p>
        ) : null}

        <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
          {document.author ? (
            <div className="flex items-center gap-2.5">
              <Avatar
                src={
                  typeof document.author.avatar === "string"
                    ? document.author.avatar
                    : getImageSrc(document.author.avatar as ImageAsset | undefined)
                }
                name={document.author.name}
                size="sm"
              />
              <div className="text-xs">
                {document.author.username ? (
                  <Link
                    to={`/profile/${document.author.username}`}
                    className="font-medium text-content-primary hover:text-content-accent"
                  >
                    {document.author.name}
                  </Link>
                ) : (
                  <p className="font-medium text-content-primary">{document.author.name}</p>
                )}
                {document.author.username ? (
                  <p className="text-[11px] text-content-muted">@{document.author.username}</p>
                ) : null}
              </div>
            </div>
          ) : null}

          {document.tags.length > 0 ? (
            <div className="flex flex-wrap gap-1.5">
              {document.tags.map((tag) => (
                <Badge key={tag} className="text-[11px]">
                  #{tag}
                </Badge>
              ))}
            </div>
          ) : null}
        </div>
      </header>

      {/* Key Concepts */}
      {document.concepts.length > 0 ? (
        <section aria-label="Connected concepts" className="space-y-3">
          <h2 className="text-[11px] font-semibold uppercase tracking-[0.16em] text-content-muted">
            Connected Concepts
          </h2>
          <div className="flex flex-wrap gap-2">
            {document.concepts.map((concept) => (
              <div
                key={concept.id}
                className="synthesis-card rounded-xl px-3.5 py-2.5 text-xs"
              >
                <p className="font-semibold text-content-primary">{concept.name}</p>
                {concept.description ? (
                  <p className="mt-0.5 text-[11px] text-content-muted">{concept.description}</p>
                ) : null}
              </div>
            ))}
          </div>
        </section>
      ) : null}

      {/* Sections */}
      <section className="space-y-8">
        {document.sections.map((section, idx) => (
          <div key={section.id} className="space-y-3 border-t border-subtle pt-6 first:border-t-0 first:pt-0">
            <div className="flex flex-wrap items-baseline justify-between gap-2">
              <h2 className="font-editorial text-xl font-semibold tracking-tight text-content-primary sm:text-[1.45rem]">
                <span className="mr-2 font-mono text-xs text-content-accent">
                  {String(idx + 1).padStart(2, "0")}
                </span>
                {section.heading}
              </h2>
              <span className="text-[11px] text-content-muted">
                {CONTENT_ORIGIN_LABELS[section.contentOrigin]}
              </span>
            </div>

            <div className="reading-prose text-[15.5px] leading-[1.78] text-content-primary">
              <ReaderMarkdown content={section.content} />
            </div>

            {section.citationIds.length > 0 ? (
              <CitationList
                citations={document.citations}
                citationIds={section.citationIds}
                isPublicView
              />
            ) : null}
          </div>
        ))}
      </section>

      {/* Takeaways & Open Questions */}
      {document.takeaways.length > 0 || document.openQuestions.length > 0 ? (
        <section className="space-y-6 border-t border-subtle pt-7">
          {document.takeaways.length > 0 ? (
            <div className="space-y-2.5">
              <h3 className="flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-[0.16em] text-content-muted">
                <CheckCircle2 className="h-3.5 w-3.5 text-content-accent" aria-hidden="true" />
                Key Takeaways
              </h3>
              <ul className="space-y-2 text-[15px] leading-relaxed text-content-secondary">
                {document.takeaways.map((item, idx) => (
                  <li key={idx} className="flex gap-2.5">
                    <span className="font-mono text-xs text-content-accent pt-1">{idx + 1}.</span>
                    <span>{item}</span>
                  </li>
                ))}
              </ul>
            </div>
          ) : null}

          {document.openQuestions.length > 0 ? (
            <div className="space-y-2.5">
              <h3 className="flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-[0.16em] text-content-muted">
                <HelpCircle className="h-3.5 w-3.5 text-content-accent" aria-hidden="true" />
                Open Questions
              </h3>
              <ul className="space-y-2 text-[15px] leading-relaxed text-content-secondary">
                {document.openQuestions.map((item, idx) => (
                  <li key={idx} className="flex gap-2.5">
                    <span className="font-mono text-xs text-content-muted pt-1">?</span>
                    <span>{item}</span>
                  </li>
                ))}
              </ul>
            </div>
          ) : null}
        </section>
      ) : null}

      {/* Reflection */}
      {document.reflection ? (
        <section className="synthesis-reflection-panel rounded-2xl p-6 space-y-2">
          <h3 className="flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-[0.16em] text-content-accent">
            <PenLine className="h-3.5 w-3.5" aria-hidden="true" />
            Author Reflection
          </h3>
          <p className="whitespace-pre-wrap text-[15px] leading-[1.75] text-content-primary">
            {document.reflection}
          </p>
        </section>
      ) : null}

      {/* Verified Source Bibliography */}
      {document.citations.length > 0 ? (
        <footer className="space-y-3 border-t border-subtle pt-7">
          <h3 className="flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-[0.16em] text-content-muted">
            <BookMarked className="h-3.5 w-3.5 text-content-accent" aria-hidden="true" />
            Referenced Sources ({document.citations.length})
          </h3>
          <div className="flex flex-wrap gap-2">
            {document.citations.map((citation, idx) => (
              <CitationReferencePill
                key={citation.id}
                citation={citation}
                index={idx}
                isPublicView
              />
            ))}
          </div>
        </footer>
      ) : (document.referencedArticles?.length ?? 0) > 0 ? (
        <footer className="space-y-3 border-t border-subtle pt-7">
          <h3 className="flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-[0.16em] text-content-muted">
            <BookMarked className="h-3.5 w-3.5 text-content-accent" aria-hidden="true" />
            Referenced Sources ({document.referencedArticles!.length})
          </h3>
          <div className="flex flex-wrap gap-2">
            {document.referencedArticles!.map((article) => (
              <Link
                key={article._id}
                to={
                  article.author?.username && article.slug
                    ? `/articles/${article.author.username}/${article.slug}`
                    : "/read"
                }
                className="synthesis-card inline-flex items-center gap-1.5 rounded-full px-3 py-1.5 text-xs font-medium text-content-secondary transition-colors hover:border-accent hover:text-content-accent"
              >
                <span>{article.title}</span>
                <ExternalLink className="h-3 w-3 shrink-0" aria-hidden="true" />
              </Link>
            ))}
          </div>
        </footer>
      ) : null}
    </article>
  );
}
