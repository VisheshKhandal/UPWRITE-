import type { ApiErrorShape } from "../../../types/api";
import type {
  HydratedSourceArticle,
  HydratedSourceItem,
  PublicVerifiedCitation,
  SynthesisAssistAction,
  SynthesisCitation,
  SynthesisConcept,
  SynthesisConnectionRelationship,
  SynthesisContentOrigin,
  SynthesisDocument,
  SynthesisSection,
  SynthesisSourceItem,
  SynthesisStatus,
  SynthesisTone
} from "../synthesis.types";

export const SYNTHESIS_MAX_SOURCE_ITEMS = 60;
export const SYNTHESIS_MAX_CONCEPTS = 30;
export const SYNTHESIS_MAX_SECTIONS = 25;

export const SYNTHESIS_REFLECTION_PROMPTS: Array<{ id: string; question: string; hint: string }> = [
  {
    id: "understanding",
    question: "What is your understanding of this topic?",
    hint: "Summarize the central thesis in plain words as if explaining the big picture."
  },
  {
    id: "new-insight",
    question: "What did you learn that you didn't know before?",
    hint: "Capture surprising mechanisms, edge cases, or distinctions across sources."
  },
  {
    id: "mind-shift",
    question: "Which ideas changed your previous understanding?",
    hint: "Note assumptions you revised after connecting these passages."
  },
  {
    id: "agreement",
    question: "Do you agree with the conclusions from the sources?",
    hint: "Where does evidence look strong, conditional, or incomplete?"
  },
  {
    id: "teach-back",
    question: "How would you explain this concept to someone else?",
    hint: "Draft a crisp analogy or mental model worth remembering."
  },
  {
    id: "application",
    question: "Where could you apply this knowledge?",
    hint: "Identify concrete decisions, codebases, or workflows to test next."
  }
];

export const SYNTHESIS_TONE_OPTIONS: Array<{
  value: SynthesisTone;
  label: string;
  description: string;
}> = [
  {
    value: "analytical",
    label: "Analytical",
    description: "Structured argument with tradeoffs, evidence, and open tensions."
  },
  {
    value: "explanatory",
    label: "Explanatory",
    description: "Clear concept-by-concept breakdown prioritizing mental models."
  },
  {
    value: "concise",
    label: "Concise Brief",
    description: "Compact high-signal synthesis focused on essential claims."
  }
];

export const SYNTHESIS_ASSIST_OPTIONS: Array<{
  action: SynthesisAssistAction;
  label: string;
  description: string;
  requiresSection?: boolean;
  requiresSecondSection?: boolean;
}> = [
  {
    action: "explain-concept",
    label: "Explain concept",
    description: "Clarify how this idea works based on your attached sources.",
    requiresSection: true
  },
  {
    action: "connect-sections",
    label: "Connect two sections",
    description: "Draft a bridge showing how two ideas reinforce or constrain each other.",
    requiresSection: true,
    requiresSecondSection: true
  },
  {
    action: "find-repetition",
    label: "Find repetition",
    description: "Spot overlapping points or redundant explanations across sections."
  },
  {
    action: "improve-clarity",
    label: "Improve clarity",
    description: "Tighten prose structure without altering your meaning.",
    requiresSection: true
  },
  {
    action: "suggest-example",
    label: "Suggest example",
    description: "Propose a grounded scenario illustrating the section claim.",
    requiresSection: true
  },
  {
    action: "check-unsupported",
    label: "Check unsupported claims",
    description: "Audit claims against attached highlights and flag missing evidence."
  },
  {
    action: "suggest-questions",
    label: "Suggest open questions",
    description: "Surface productive next questions exposed by source gaps."
  }
];

export const CONNECTION_RELATIONSHIP_LABELS: Record<SynthesisConnectionRelationship, string> = {
  related: "Related",
  similar: "Similar",
  supporting: "Supports",
  complementary: "Complements",
  contradiction: "Contrasts",
  dependency: "Depends on"
};

export const STATUS_LABELS: Record<SynthesisStatus, string> = {
  draft: "Draft",
  published: "Published",
  archived: "Archived"
};

export const CONTENT_ORIGIN_LABELS: Record<SynthesisContentOrigin, string> = {
  user: "Written by you",
  ai: "AI-assisted draft",
  mixed: "AI + your edits"
};

export interface SourceGroupByArticle {
  sourceId: string;
  article?: HydratedSourceArticle;
  title: string;
  items: HydratedSourceItem[];
  highlightsCount: number;
  notesCount: number;
  unavailableCount: number;
}

export const getSourceItemKey = (item: Pick<SynthesisSourceItem, "itemType" | "itemId">) =>
  `${item.itemType}:${item.itemId}`;

export const getSourceItemPreviewText = (item: HydratedSourceItem): string => {
  if (item.itemType === "highlight") {
    return item.text?.trim() || "Highlighted passage unavailable";
  }
  return item.body?.trim() || "Private note content unavailable";
};

export const groupSourcesByArticle = (items: HydratedSourceItem[]): SourceGroupByArticle[] => {
  const groups = new Map<string, SourceGroupByArticle>();

  for (const item of items) {
    const sourceId = item.sourceId || item.article?._id || "unknown";
    const existing = groups.get(sourceId);
    if (!existing) {
      groups.set(sourceId, {
        sourceId,
        article: item.article,
        title: item.article?.title ?? "Original article unavailable",
        items: [item],
        highlightsCount: item.itemType === "highlight" ? 1 : 0,
        notesCount: item.itemType === "note" ? 1 : 0,
        unavailableCount: item.available ? 0 : 1
      });
      continue;
    }

    existing.items.push(item);
    if (item.itemType === "highlight") existing.highlightsCount += 1;
    if (item.itemType === "note") existing.notesCount += 1;
    if (!item.available) existing.unavailableCount += 1;
    if (!existing.article && item.article) {
      existing.article = item.article;
      existing.title = item.article.title;
    }
  }

  return Array.from(groups.values());
};

export const buildArticleRoute = (
  article?: { slug?: string; author?: { username?: string } } | { articleSlug?: string; authorUsername?: string }
): string | null => {
  if (!article) return null;
  if ("slug" in article && article.slug && article.author?.username) {
    return `/articles/${article.author.username}/${article.slug}`;
  }
  if ("articleSlug" in article && article.articleSlug && article.authorUsername) {
    return `/articles/${article.authorUsername}/${article.articleSlug}`;
  }
  return null;
};

export const createLocalId = (prefix: string) =>
  `${prefix}_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 7)}`;

export const makeCitationIdForSourceItem = (itemType: "highlight" | "note", itemId: string) =>
  `cit_${itemType}_${itemId}`;

export const ensureCitationForSourceItem = (
  citations: SynthesisCitation[],
  sourceItem: HydratedSourceItem
): { citations: SynthesisCitation[]; citationId: string } => {
  const existing = citations.find((citation) =>
    sourceItem.itemType === "highlight"
      ? citation.highlightId === sourceItem.itemId
      : citation.noteId === sourceItem.itemId
  );

  if (existing) {
    return { citations, citationId: existing.id };
  }

  const citationId = makeCitationIdForSourceItem(sourceItem.itemType, sourceItem.itemId);
  const newCitation: SynthesisCitation = {
    id: citationId,
    sourceType: "article",
    sourceId: sourceItem.sourceId,
    highlightId: sourceItem.itemType === "highlight" ? sourceItem.itemId : undefined,
    noteId: sourceItem.itemType === "note" ? sourceItem.itemId : undefined,
    passagePosition: sourceItem.passagePosition,
    snapshot: getSourceItemPreviewText(sourceItem).slice(0, 600),
    articleTitle: sourceItem.article?.title,
    articleSlug: sourceItem.article?.slug,
    authorName: sourceItem.article?.author?.name
  };

  return {
    citations: [...citations, newCitation],
    citationId
  };
};

export const getConceptStats = (concepts: SynthesisConcept[]) => {
  const visible = concepts.filter((concept) => concept.status !== "rejected");
  const suggested = visible.filter((concept) => concept.status === "suggested").length;
  const accepted = visible.filter(
    (concept) => concept.status === "accepted" || concept.origin === "user"
  ).length;
  return { visible, suggested, accepted };
};

export const getSynthesisWordCount = (
  sections: Pick<SynthesisSection, "heading" | "content">[],
  description?: string,
  reflection?: string
) => {
  const joined = [
    description ?? "",
    ...sections.map((section) => `${section.heading} ${section.content}`),
    reflection ?? ""
  ]
    .join(" ")
    .trim();

  if (!joined) return 0;
  return joined.split(/\s+/).filter(Boolean).length;
};

export const formatRelativeSavedTime = (isoDate?: string): string => {
  if (!isoDate) return "";
  const date = new Date(isoDate);
  if (Number.isNaN(date.getTime())) return "";
  const diffSeconds = Math.round((Date.now() - date.getTime()) / 1000);
  if (diffSeconds < 10) return "Just now";
  if (diffSeconds < 60) return `${diffSeconds}s ago`;
  const diffMinutes = Math.round(diffSeconds / 60);
  if (diffMinutes < 60) return `${diffMinutes}m ago`;
  const diffHours = Math.round(diffMinutes / 60);
  if (diffHours < 24) return `${diffHours}h ago`;
  return date.toLocaleDateString(undefined, { month: "short", day: "numeric" });
};

export interface RevisionConflictInfo {
  isConflict: boolean;
  currentRevision?: number;
  message?: string;
}

export const extractRevisionConflict = (error: unknown): RevisionConflictInfo => {
  const apiError = error as ApiErrorShape & {
    data?: { details?: { code?: string; currentRevision?: number } };
  };
  const details = apiError?.data?.details;
  const isConflict =
    apiError?.status === 409 &&
    details?.code === "SYNTHESIS_REVISION_CONFLICT";

  if (!isConflict) {
    return { isConflict: false };
  }

  return {
    isConflict: true,
    currentRevision: typeof details?.currentRevision === "number" ? details.currentRevision : undefined,
    message: apiError?.data?.message ?? "This Synthesis was modified in another tab or session."
  };
};

const DRAFT_BACKUP_PREFIX = "upwrite:synthesis-recovery:";

export interface SynthesisLocalBackup {
  synthesisId: string;
  baseRevision: number;
  savedAt: string;
  payload: Pick<
    SynthesisDocument,
    | "title"
    | "description"
    | "concepts"
    | "connections"
    | "sections"
    | "citations"
    | "takeaways"
    | "openQuestions"
    | "contradictions"
    | "missingContext"
    | "tags"
    | "reflection"
    | "reflectionPublic"
    | "reflectionAnswers"
  >;
}

export const saveLocalSynthesisBackup = (backup: SynthesisLocalBackup) => {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.setItem(
      `${DRAFT_BACKUP_PREFIX}${backup.synthesisId}`,
      JSON.stringify(backup)
    );
  } catch {
    // Ignore storage quota or private-mode restrictions.
  }
};

export const loadLocalSynthesisBackup = (synthesisId: string): SynthesisLocalBackup | null => {
  if (typeof window === "undefined") return null;
  try {
    const raw = window.localStorage.getItem(`${DRAFT_BACKUP_PREFIX}${synthesisId}`);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as SynthesisLocalBackup;
    if (!parsed || parsed.synthesisId !== synthesisId || !parsed.payload) return null;
    return parsed;
  } catch {
    return null;
  }
};

export const clearLocalSynthesisBackup = (synthesisId: string) => {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.removeItem(`${DRAFT_BACKUP_PREFIX}${synthesisId}`);
  } catch {
    // Ignore storage failures.
  }
};

export const resolveCitationDisplayLabel = (
  citation: SynthesisCitation | PublicVerifiedCitation,
  index: number
) => {
  const nestedTitle =
    "article" in citation ? citation.article?.title?.trim() : undefined;
  const baseTitle = citation.articleTitle?.trim() || nestedTitle || "Referenced source";
  const prefix = baseTitle.length > 32 ? `${baseTitle.slice(0, 31).trimEnd()}…` : baseTitle;
  return `[${index + 1}] ${prefix}`;
};
