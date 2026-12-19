import { FormEvent, useCallback, useEffect, useMemo, useRef, useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import { Check, ChevronDown, FileText, Image, MoreHorizontal, Send, Sparkles, Trash2, Wand2, X } from "lucide-react";
import ReactMarkdown from "react-markdown";
import remarkGfm from "remark-gfm";
import { useLocation, useNavigate, useParams, useSearchParams } from "react-router-dom";
import { ArticleEditor } from "../../components/article/ArticleEditor";
import { resolveWriteTab, type WriteTab } from "../../components/today/todayUtils";
import { Button } from "../../components/ui/Button";
import { Tabs } from "../../components/ui/Tabs";
import { SafeImage } from "../../components/ui/SafeImage";
import { FloatingDropdown } from "../../components/ui/FloatingDropdown";
import { AudienceSelector } from "../../components/write/AudienceSelector";
import { LearningLogSourcesPanel } from "../../components/write/LearningLogSourcesPanel";
import { useAppDispatch, useAppSelector } from "../../app/hooks";
import { useCreateArticleMutation, useMyArticleQuery, useUpdateArticleMutation } from "../../features/articles/articlesApi";
import {
  POST_BODY_MAX_LENGTH,
  POST_MAX_SOURCES,
  POST_TITLE_MAX_LENGTH,
  type CreatePostSourceInput,
  useCreatePostMutation,
  useLazyResolveArticleSourceQuery,
  usePreviewPostSourceMutation
} from "../../features/posts/postsApi";
import { useGenerateLearningResponseMutation, type AiAction } from "../../features/ai/aiApi";
import { pushToast } from "../../features/ui/uiSlice";
import { useUploadImageMutation } from "../../features/uploads/uploadsApi";
import { ModalDialog } from "../../motion/overlays";
import { MOTION_DURATION, MOTION_EASE, useReducedMotionPreference } from "../../motion/system";
import { getImageSrc } from "../../utils/image";
import type { ContentVisibility, ImageAsset, PostType } from "../../types/models";
import { getErrorMessage } from "../../utils/errors";
import { consumePromotedNote, noteToArticleContent, storePromotedNote } from "../../utils/promoteNoteToArticle";
import {
  clearLearningLogDraft,
  clearRecoverablePreviousDraft,
  consumeGuestDraftTransferForUser,
  createDraftSourceId,
  createEmptyLearningLogDraft,
  findDuplicateSource,
  getLearningLogDraftScope,
  isLearningLogDraftNonEmpty,
  loadLearningLogDraft,
  loadRecoverablePreviousDraft,
  markGuestDraftTransferForAuth,
  saveLearningLogDraft,
  saveRecoverablePreviousDraft,
  type LearningLogDraft,
  type LearningLogDraftExternalSource,
  type LearningLogDraftSource,
  type LearningLogDraftUpwriteSource
} from "../../utils/learningLogDraft";
import {
  classifySourceInput,
  ClientSourceUrlError,
  extractSinglePastedUrl
} from "../../utils/sourceUrl";
import { cn } from "../../utils/cn";
import { AuthPrompt } from "../../components/auth/AuthPrompt";

const LEARNING_LOG_WORD_LIMIT = 1000;

interface RouteSourceArticlePreview {
  articleId: string;
  title?: string;
  slug?: string;
  readingTimeMinutes?: number;
  author?: {
    _id: string;
    name: string;
    username: string;
    avatar?: ImageAsset;
  };
}

interface ConflictPromptState {
  articleId: string;
  incomingSource: LearningLogDraftUpwriteSource;
}

const countWords = (value: string) => value.trim().split(/\s+/).filter(Boolean).length;

const clampBodyInput = (value: string) => {
  const matches = value.match(/\S+\s*/g);
  const wordClamped = !matches || matches.length <= LEARNING_LOG_WORD_LIMIT
    ? value
    : matches.slice(0, LEARNING_LOG_WORD_LIMIT).join("").trimEnd();
  return wordClamped.length > POST_BODY_MAX_LENGTH
    ? wordClamped.slice(0, POST_BODY_MAX_LENGTH)
    : wordClamped;
};

const getErrorStatusCode = (error: unknown): number | undefined => {
  if (!error || typeof error !== "object") return undefined;
  const status = (error as { status?: unknown }).status;
  return typeof status === "number" ? status : undefined;
};

const postTypes: { value: PostType; label: string }[] = [
  { value: "learning", label: "Learning" },
  { value: "achievement", label: "Achievement" },
  { value: "insight", label: "Insight" },
  { value: "update", label: "Update" }
];

type LearningLogAiAction = {
  label: string;
  action: AiAction;
  question?: string;
  canApply?: boolean;
};

const aiActions: LearningLogAiAction[] = [
  { label: "Improve Writing", action: "custom", question: "Improve this learning log as polished prose while preserving the author's meaning, tone, and first-person perspective.", canApply: true },
  { label: "Rewrite Clearly", action: "custom", question: "Rewrite this learning log clearly while preserving the author's meaning and voice.", canApply: true },
  { label: "Make Concise", action: "custom", question: "Make this learning log concise without losing the important meaning.", canApply: true },
  { label: "Expand Idea", action: "custom", question: "Expand this learning log into a richer, more complete reflection.", canApply: true },
  { label: "Fix Grammar", action: "custom", question: "Correct grammar, spelling, and punctuation while preserving the original intent.", canApply: true },
  { label: "Continue Writing", action: "custom", question: "Continue this learning log naturally in the same voice.", canApply: false },
  { label: "Summarize", action: "summarize", canApply: false },
  { label: "Generate Key Takeaways", action: "takeaways", canApply: false },
  { label: "Generate Flashcards", action: "generate-flashcards", canApply: false },
  { label: "Generate Quiz Questions", action: "custom", question: "Generate concise quiz questions from this learning log.", canApply: false },
  { label: "Explain Better", action: "custom", question: "Explain the core idea more clearly and simply.", canApply: true }
];

export default function WritePage() {
  const { id } = useParams();
  const [searchParams, setSearchParams] = useSearchParams();
  const navigate = useNavigate();
  const dispatch = useAppDispatch();
  const modeParam = searchParams.get("mode");

  const [tab, setTab] = useState<WriteTab>(() =>
    resolveWriteTab({
      articleId: id,
      modeParam,
      rememberedTab: localStorage.getItem("upwrite-write-tab")
    })
  );
  const [coverImage, setCoverImage] = useState<ImageAsset | undefined>();
  const [promotedDraft, setPromotedDraft] = useState<{
    title?: string;
    content?: string;
    excerpt?: string;
    tags?: string[];
    coverImage?: ImageAsset;
  } | null>(null);
  const { data: article } = useMyArticleQuery(id ?? "", { skip: !id });
  const currentUser = useAppSelector((state) => state.auth.user);
  const [authPrompt, setAuthPrompt] = useState<{ open: boolean; message: string; action?: string }>({
    open: false,
    message: "Continue with Upwrite"
  });
  const [createArticle, createState] = useCreateArticleMutation();
  const [updateArticle, updateState] = useUpdateArticleMutation();
  const [uploadImage, uploadState] = useUploadImageMutation();

  // Sync tab when route params or ?mode= query parameter changes (including Browser Back/Forward)
  useEffect(() => {
    const resolved = resolveWriteTab({
      articleId: id,
      modeParam,
      rememberedTab: localStorage.getItem("upwrite-write-tab")
    });
    setTab(resolved);
  }, [id, modeParam]);

  useEffect(() => {
    localStorage.setItem("upwrite-write-tab", tab);
  }, [tab]);

  useEffect(() => {
    const promoted = consumePromotedNote();
    if (!promoted) return;
    setPromotedDraft({
      title: promoted.title,
      content: noteToArticleContent(promoted.body),
      excerpt: promoted.body.trim().slice(0, 280),
      tags: promoted.tags,
      coverImage: promoted.cover ?? undefined
    });
    if (promoted.cover) setCoverImage(promoted.cover);
    setTab("article");
    dispatch(pushToast({ title: "Note loaded into article editor", tone: "success" }));
  }, [dispatch]);

  const handleTabChange = (nextTab: WriteTab) => {
    if (id && nextTab !== "article") {
      setTab("post");
      return;
    }
    setTab(nextTab);
    localStorage.setItem("upwrite-write-tab", nextTab);
    if (!id) {
      const nextParams = new URLSearchParams(searchParams);
      nextParams.set("mode", nextTab === "post" ? "log" : "article");
      setSearchParams(nextParams, { replace: false });
    }
  };

  const onUpload = async (file: File, context: "article_cover" | "post_media" = "article_cover") => {
    if (!currentUser) {
      setAuthPrompt({ open: true, message: "Sign in before uploading images.", action: "upload" });
      throw new Error("Authentication required");
    }
    const asset = await uploadImage({ file, context }).unwrap();
    return { url: asset.url ?? asset.secureUrl, publicId: asset.publicId, secureUrl: asset.secureUrl };
  };

  const onArticleUpload = async (file: File) => {
    try {
      setCoverImage(await onUpload(file, "article_cover"));
      dispatch(pushToast({ title: "Cover uploaded", tone: "success" }));
    } catch (error) {
      dispatch(pushToast({ title: getErrorMessage(error, "Upload failed"), tone: "error" }));
    }
  };

  const save = async (input: Parameters<typeof createArticle>[0]) => {
    if (!currentUser) {
      setAuthPrompt({ open: true, message: "Sign in before publishing your article.", action: "publish" });
      return;
    }
    try {
      const saved = id
        ? await updateArticle({ id, body: input }).unwrap()
        : await createArticle(input).unwrap();
      const toastTitle =
        input.status === "published"
          ? input.visibility === "followers"
            ? "Published to followers"
            : "Article published"
          : "Draft saved";
      dispatch(pushToast({ title: toastTitle, tone: "success" }));
      if (input.status === "published") navigate(`/articles/${saved.author?.username ?? currentUser?.username}/${saved.slug}`);
      else if (!id) navigate(`/write/${saved._id}`);
    } catch (error) {
      dispatch(pushToast({ title: getErrorMessage(error, "Sign in before publishing your article."), tone: "error" }));
      throw error;
    }
  };

  return (
    <div className="flex h-full min-h-0 flex-col gap-2">
      <section className="flex h-11 shrink-0 items-center justify-between gap-3 px-1">
        <div className="flex min-w-0 items-center gap-2.5">
          <span className="h-2 w-2 shrink-0 rounded-full bg-amber-400" aria-hidden="true" />
          <div className="min-w-0">
            <p className="truncate text-sm font-semibold text-ink-900 dark:text-ink-100">
              {tab === "post" ? "Learning log draft" : id ? (article?.title || "Article draft") : "Untitled draft"}
            </p>
            <p className="truncate text-xs text-ink-500">{id && tab === "article" ? "Saved draft" : "Saved on this device"}</p>
          </div>
        </div>
        <Tabs
          value={tab}
          onChange={handleTabChange}
          items={[
            { value: "article", label: "Article" },
            { value: "post", label: "Learning Log" }
          ]}
        />
      </section>

      {/* Keep both editors mounted so switching tabs never discards unsaved writing */}
      <div className={cn("min-h-0 flex-1", tab !== "article" && "hidden")} aria-hidden={tab !== "article"}>
        <ArticleEditor
          key={`${id ?? "new"}:${currentUser?._id ?? "guest"}`}
          initialArticle={article}
          promotedDraft={promotedDraft ?? undefined}
          coverImage={coverImage ?? article?.coverImage ?? promotedDraft?.coverImage}
          coverUploading={uploadState.isLoading}
          onCoverUpload={onArticleUpload}
          saving={createState.isLoading || updateState.isLoading}
          onSave={save}
        />
      </div>

      <div className={cn("min-h-0 flex-1", tab !== "post" && "hidden")} aria-hidden={tab !== "post"}>
        <PostWriter
          onUpload={onUpload}
          uploadLoading={uploadState.isLoading}
          onPromoteToArticle={(draft) => {
            setPromotedDraft(draft);
            if (draft.coverImage) setCoverImage(draft.coverImage);
            handleTabChange("article");
            window.setTimeout(() => setPromotedDraft(null), 0);
          }}
        />
      </div>

      <AuthPrompt
        open={authPrompt.open}
        message={authPrompt.message}
        action={authPrompt.action}
        onClose={() => setAuthPrompt((current) => ({ ...current, open: false }))}
      />
    </div>
  );
}

const PostWriter = ({
  onUpload,
  uploadLoading,
  onPromoteToArticle
}: {
  onUpload: (file: File, context: "article_cover" | "post_media") => Promise<ImageAsset>;
  uploadLoading: boolean;
  onPromoteToArticle: (draft: {
    title?: string;
    content?: string;
    excerpt?: string;
    tags?: string[];
    coverImage?: ImageAsset;
  }) => void;
}) => {
  const dispatch = useAppDispatch();
  const navigate = useNavigate();
  const location = useLocation();
  const [searchParams, setSearchParams] = useSearchParams();
  const user = useAppSelector((state) => state.auth.user);
  const scope = getLearningLogDraftScope(user?._id);

  // Resolve initial draft once on mount; consume guest handoff if authenticated on landing
  const initialMountState = useMemo(() => {
    const initialScope = getLearningLogDraftScope(user?._id);
    if (user?._id) {
      const transferred = consumeGuestDraftTransferForUser(user._id);
      if (transferred) {
        return {
          draft: transferred,
          restoredFromGuest: true,
          hasRecoverable: Boolean(loadRecoverablePreviousDraft(initialScope))
        };
      }
    }
    return {
      draft: loadLearningLogDraft(initialScope),
      restoredFromGuest: false,
      hasRecoverable: Boolean(loadRecoverablePreviousDraft(initialScope))
    };
    // Intentionally evaluated only once for initial mount hydration
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const [authPrompt, setAuthPrompt] = useState<{ open: boolean; message: string; action?: string }>({
    open: false,
    message: "Continue with Upwrite"
  });
  const [title, setTitle] = useState(initialMountState.draft.title);
  const [body, setBody] = useState(initialMountState.draft.body);
  const [type, setType] = useState<PostType>(initialMountState.draft.type);
  const [visibility, setVisibility] = useState<ContentVisibility>(initialMountState.draft.visibility ?? "public");
  const [tags, setTags] = useState(initialMountState.draft.tags);
  const [sources, setSources] = useState<LearningLogDraftSource[]>(initialMountState.draft.sources);
  const [cover, setCover] = useState<ImageAsset | null>(null);

  const [sourceFormOpen, setSourceFormOpen] = useState(false);
  const [sourceFormError, setSourceFormError] = useState("");
  const [sourceAttaching, setSourceAttaching] = useState(false);
  const [highlightedSourceId, setHighlightedSourceId] = useState<string | null>(null);
  const [conflictPrompt, setConflictPrompt] = useState<ConflictPromptState | null>(null);
  const [hasRecoverablePreviousDraft, setHasRecoverablePreviousDraft] = useState(initialMountState.hasRecoverable);
  const [pasteSuggestion, setPasteSuggestion] = useState<{
    rawUrl: string;
    labelHost: string;
    canRemoveFromBody: boolean;
  } | null>(null);

  const [toolsOpen, setToolsOpen] = useState(false);
  const [aiOpen, setAiOpen] = useState(false);
  const [aiResult, setAiResult] = useState<{ label: string; response: string; canApply: boolean; selection?: { start: number; end: number } } | null>(null);
  const [aiStatus, setAiStatus] = useState("");
  const [aiError, setAiError] = useState("");
  const reducedMotion = useReducedMotionPreference();

  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const bodyRef = useRef<HTMLTextAreaElement | null>(null);
  const aiButtonRef = useRef<HTMLButtonElement | null>(null);
  const toolsButtonRef = useRef<HTMLButtonElement | null>(null);
  const selectionRef = useRef<{ start: number; end: number; text: string } | null>(null);
  const lastAiActionRef = useRef<LearningLogAiAction | null>(null);

  const draftGenerationRef = useRef(0);
  const prevScopeRef = useRef(scope);
  const scopeRef = useRef(scope);
  const sourcesRef = useRef(sources);
  const handledRouteArticleRef = useRef<string | null>(null);
  const highlightTimerRef = useRef<number | null>(null);

  scopeRef.current = scope;
  sourcesRef.current = sources;

  const [createPost, createState] = useCreatePostMutation();
  const [previewPostSource] = usePreviewPostSourceMutation();
  const [resolveArticleSource] = useLazyResolveArticleSourceQuery();
  const [generateAi, aiState] = useGenerateLearningResponseMutation();

  const bodyWordCount = useMemo(() => countWords(body), [body]);
  const tagList = useMemo(
    () =>
      tags
        .split(",")
        .map((tag) => tag.trim().slice(0, 40))
        .filter(Boolean)
        .slice(0, 10),
    [tags]
  );

  const flashHighlightedSource = useCallback((sourceId: string) => {
    setHighlightedSourceId(sourceId);
    if (highlightTimerRef.current) window.clearTimeout(highlightTimerRef.current);
    highlightTimerRef.current = window.setTimeout(() => {
      setHighlightedSourceId((current) => (current === sourceId ? null : current));
    }, 2200);
  }, []);

  useEffect(() => {
    return () => {
      if (highlightTimerRef.current) window.clearTimeout(highlightTimerRef.current);
    };
  }, []);

  useEffect(() => {
    if (initialMountState.restoredFromGuest) {
      dispatch(pushToast({ title: "Learning log draft and sources restored", tone: "success" }));
    }
  }, [dispatch, initialMountState.restoredFromGuest]);

  const applyDraftToEditor = useCallback((draft: LearningLogDraft) => {
    sourcesRef.current = draft.sources;
    setTitle(draft.title);
    setBody(draft.body);
    setType(draft.type);
    setVisibility(draft.visibility ?? "public");
    setTags(draft.tags);
    setSources(draft.sources);
    setCover(null);
    setSourceFormError("");
    setPasteSuggestion(null);
  }, []);

  // Account-scope isolation + guest->user handoff when auth user changes live
  useEffect(() => {
    if (prevScopeRef.current === scope) return;
    prevScopeRef.current = scope;
    draftGenerationRef.current += 1;
    handledRouteArticleRef.current = null;
    setSourceFormOpen(false);
    setHighlightedSourceId(null);
    setConflictPrompt(null);

    if (user?._id) {
      const transferred = consumeGuestDraftTransferForUser(user._id);
      if (transferred) {
        applyDraftToEditor(transferred);
        setHasRecoverablePreviousDraft(Boolean(loadRecoverablePreviousDraft(scope)));
        dispatch(pushToast({ title: "Learning log draft and sources restored", tone: "success" }));
        return;
      }
    }

    const loaded = loadLearningLogDraft(scope);
    applyDraftToEditor(loaded);
    setHasRecoverablePreviousDraft(Boolean(loadRecoverablePreviousDraft(scope)));
  }, [applyDraftToEditor, dispatch, scope, user?._id]);

  // Persist unsaved learning log draft (including sources-only drafts) under active account scope
  useEffect(() => {
    saveLearningLogDraft(scope, { title, body, type, visibility, tags, sources });
  }, [body, scope, sources, tags, title, type, visibility]);

  const resolveUpwriteSourceDetails = useCallback(
    async (articleId: string, generation: number) => {
      try {
        const resolved = await resolveArticleSource({ articleId }, true).unwrap();
        if (generation !== draftGenerationRef.current) return;
        setSources((current) => {
          let changed = false;
          const next = current.map((item) => {
            if (item.kind !== "upwrite_article" || item.articleId !== articleId) return item;
            changed = true;
            if (!resolved.available) {
              return { ...item, resolutionStatus: "unavailable" as const };
            }
            return {
              ...item,
              title: resolved.title ?? item.title,
              slug: resolved.slug ?? item.slug,
              readingTimeMinutes: resolved.readingTimeMinutes ?? item.readingTimeMinutes,
              author: resolved.author ?? item.author,
              resolutionStatus: "ready" as const
            };
          });
          return changed ? next : current;
        });
      } catch (error) {
        if (generation !== draftGenerationRef.current) return;
        const status = getErrorStatusCode(error);
        if (status === 404 || status === 400) {
          setSources((current) =>
            current.map((item) =>
              item.kind === "upwrite_article" && item.articleId === articleId
                ? { ...item, resolutionStatus: "unavailable" as const }
                : item
            )
          );
        }
      }
    },
    [resolveArticleSource]
  );

  // Hydrate any loaded upwrite_article sources that are still missing resolved details
  useEffect(() => {
    const gen = draftGenerationRef.current;
    for (const source of sources) {
      if (source.kind === "upwrite_article" && source.resolutionStatus === "loading") {
        void resolveUpwriteSourceDetails(source.articleId, gen);
      }
    }
    // Only re-check when scope shifts or mounted sources arrive in loading state
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [scope]);

  const clearSourceArticleParam = useCallback(() => {
    if (!searchParams.has("sourceArticle")) return;
    const next = new URLSearchParams(searchParams);
    next.delete("sourceArticle");
    setSearchParams(next, { replace: true });
  }, [searchParams, setSearchParams]);

  // Handle ?sourceArticle=<articleId> entry from Article Reader or Saved Library
  const sourceArticleParam = searchParams.get("sourceArticle")?.trim() ?? "";

  useEffect(() => {
    if (!sourceArticleParam) {
      handledRouteArticleRef.current = null;
      return;
    }

    const requestKey = `${scope}:${sourceArticleParam}`;
    if (handledRouteArticleRef.current === requestKey) return;
    handledRouteArticleRef.current = requestKey;

    const existing = findDuplicateSource(sourcesRef.current, {
      kind: "upwrite_article",
      articleId: sourceArticleParam
    });

    const routeState = location.state as { sourceArticlePreview?: RouteSourceArticlePreview } | null;
    const preview =
      routeState?.sourceArticlePreview?.articleId === sourceArticleParam
        ? routeState.sourceArticlePreview
        : undefined;

    if (existing) {
      if (preview && existing.kind === "upwrite_article" && existing.resolutionStatus === "loading") {
        setSources((current) =>
          current.map((item) =>
            item.sourceId === existing.sourceId && item.kind === "upwrite_article"
              ? {
                  ...item,
                  title: preview.title ?? item.title,
                  slug: preview.slug ?? item.slug,
                  readingTimeMinutes: preview.readingTimeMinutes ?? item.readingTimeMinutes,
                  author: preview.author ?? item.author,
                  resolutionStatus: "ready"
                }
              : item
          )
        );
      } else if (existing.kind === "upwrite_article" && existing.resolutionStatus === "loading") {
        void resolveUpwriteSourceDetails(sourceArticleParam, draftGenerationRef.current);
      }
      return;
    }

    const incomingSource: LearningLogDraftUpwriteSource = {
      sourceId: createDraftSourceId(),
      kind: "upwrite_article",
      articleId: sourceArticleParam,
      title: preview?.title,
      slug: preview?.slug,
      readingTimeMinutes: preview?.readingTimeMinutes,
      author: preview?.author,
      resolutionStatus: preview?.title ? "ready" : "loading"
    };

    const draftNonEmpty = isLearningLogDraftNonEmpty(
      { title, body, type, tags, sources: sourcesRef.current },
      Boolean(cover)
    );

    if (draftNonEmpty) {
      setConflictPrompt({
        articleId: sourceArticleParam,
        incomingSource
      });
      return;
    }

    setSources((current) => {
      if (findDuplicateSource(current, { kind: "upwrite_article", articleId: sourceArticleParam })) {
        return current;
      }
      if (current.length >= POST_MAX_SOURCES) return current;
      return [...current, incomingSource];
    });
    if (!preview?.title) {
      void resolveUpwriteSourceDetails(sourceArticleParam, draftGenerationRef.current);
    }
  }, [
    body,
    cover,
    location.state,
    resolveUpwriteSourceDetails,
    scope,
    sourceArticleParam,
    tags,
    title,
    type
  ]);

  const handleConflictAddToCurrent = () => {
    if (!conflictPrompt) return;
    const { incomingSource, articleId } = conflictPrompt;
    if (sourcesRef.current.length >= POST_MAX_SOURCES) {
      setSourceFormError(`Maximum ${POST_MAX_SOURCES} sources per log reached.`);
      setConflictPrompt(null);
      clearSourceArticleParam();
      return;
    }

    setSources((current) => {
      if (findDuplicateSource(current, { kind: "upwrite_article", articleId })) {
        return current;
      }
      if (current.length >= POST_MAX_SOURCES) return current;
      return [...current, incomingSource];
    });
    setConflictPrompt(null);
    if (incomingSource.resolutionStatus === "loading") {
      void resolveUpwriteSourceDetails(articleId, draftGenerationRef.current);
    }
  };

  const handleConflictStartNewLog = () => {
    if (!conflictPrompt) return;
    const { incomingSource, articleId } = conflictPrompt;
    saveRecoverablePreviousDraft(scope, { title, body, type, visibility, tags, sources: sourcesRef.current });
    draftGenerationRef.current += 1;
    setTitle("");
    setBody("");
    setTags("");
    setType("learning");
    setCover(null);
    setSourceFormError("");
    setPasteSuggestion(null);
    setSources([incomingSource]);
    setHasRecoverablePreviousDraft(true);
    setConflictPrompt(null);

    if (incomingSource.resolutionStatus === "loading") {
      void resolveUpwriteSourceDetails(articleId, draftGenerationRef.current);
    }
  };

  const handleConflictCancel = () => {
    setConflictPrompt(null);
    clearSourceArticleParam();
  };

  const handleRestorePreviousDraft = () => {
    const recovered = loadRecoverablePreviousDraft(scope);
    if (!recovered) {
      setHasRecoverablePreviousDraft(false);
      return;
    }
    draftGenerationRef.current += 1;
    applyDraftToEditor(recovered);
    clearRecoverablePreviousDraft(scope);
    setHasRecoverablePreviousDraft(false);
    clearSourceArticleParam();
    for (const source of recovered.sources) {
      if (source.kind === "upwrite_article" && source.resolutionStatus === "loading") {
        void resolveUpwriteSourceDetails(source.articleId, draftGenerationRef.current);
      }
    }
    dispatch(pushToast({ title: "Previous draft restored", tone: "success" }));
  };

  const handleDismissRecoverableDraft = () => {
    clearRecoverablePreviousDraft(scope);
    setHasRecoverablePreviousDraft(false);
  };

  const triggerExternalPreview = useCallback(
    async (sourceId: string, url: string, generation: number) => {
      try {
        const preview = await previewPostSource({ url }).unwrap();
        if (generation !== draftGenerationRef.current) return;
        setSources((current) =>
          current.map((item) => {
            if (item.sourceId !== sourceId || item.kind !== "external_link" || item.url !== url) {
              return item;
            }
            return {
              ...item,
              title: item.customTitle ? item.title : preview.title || item.hostname,
              siteName: preview.siteName,
              authorName: preview.authorName,
              excerpt: preview.excerpt,
              previewStatus: preview.status,
              previewMessage: preview.message
            };
          })
        );
      } catch (error) {
        if (generation !== draftGenerationRef.current) return;
        const status = getErrorStatusCode(error);
        if (status === 400) {
          // Server rejected this URL as invalid or SSRF-blocked: do not keep an unsafe source
          setSources((current) => current.filter((item) => item.sourceId !== sourceId));
          setSourceFormError(getErrorMessage(error, "This URL cannot be attached."));
          return;
        }
        setSources((current) =>
          current.map((item) =>
            item.sourceId === sourceId && item.kind === "external_link" && item.url === url
              ? {
                  ...item,
                  previewStatus: "unavailable",
                  previewMessage: "Preview unavailable. Your source is attached."
                }
              : item
          )
        );
      }
    },
    [previewPostSource]
  );

  const handleAttachUrl = useCallback(
    async (rawUrl: string, customTitle?: string): Promise<boolean> => {
      setSourceFormError("");
      let classified;
      try {
        classified = classifySourceInput(rawUrl);
      } catch (error) {
        setSourceFormError(
          error instanceof ClientSourceUrlError
            ? error.message
            : "Enter a valid public HTTPS URL or Upwrite article link."
        );
        return false;
      }

      if (classified.kind === "upwrite_article_url") {
        if (sourcesRef.current.length >= POST_MAX_SOURCES) {
          setSourceFormError(`Maximum ${POST_MAX_SOURCES} sources per log reached.`);
          return false;
        }
        const gen = draftGenerationRef.current;
        const reqScope = scopeRef.current;
        setSourceAttaching(true);
        try {
          const resolved = await resolveArticleSource({ url: classified.url }, true).unwrap();
          if (gen !== draftGenerationRef.current || reqScope !== scopeRef.current) {
            return false;
          }
          if (!resolved?.available || !resolved.articleId) {
            setSourceFormError("That Upwrite article is unavailable or not published.");
            return false;
          }
          const dup = findDuplicateSource(sourcesRef.current, {
            kind: "upwrite_article",
            articleId: resolved.articleId
          });
          if (dup) {
            flashHighlightedSource(dup.sourceId);
            setSourceFormError("This source is already attached.");
            return false;
          }
          if (sourcesRef.current.length >= POST_MAX_SOURCES) {
            setSourceFormError(`Maximum ${POST_MAX_SOURCES} sources per log reached.`);
            return false;
          }
          const attached: LearningLogDraftUpwriteSource = {
            sourceId: createDraftSourceId(),
            kind: "upwrite_article",
            articleId: resolved.articleId,
            title: resolved.title,
            slug: resolved.slug,
            readingTimeMinutes: resolved.readingTimeMinutes,
            author: resolved.author,
            resolutionStatus: "ready"
          };
          setSources((current) =>
            current.length >= POST_MAX_SOURCES ? current : [...current, attached]
          );
          return true;
        } catch (error) {
          if (gen === draftGenerationRef.current && reqScope === scopeRef.current) {
            setSourceFormError(
              getErrorMessage(error, "That Upwrite article is unavailable or not published.")
            );
          }
          return false;
        } finally {
          setSourceAttaching(false);
        }
      }

      const duplicate = findDuplicateSource(sourcesRef.current, {
        kind: "external_link",
        dedupeKey: classified.dedupeKey
      });
      if (duplicate) {
        flashHighlightedSource(duplicate.sourceId);
        setSourceFormError("This source is already attached.");
        return false;
      }

      if (sourcesRef.current.length >= POST_MAX_SOURCES) {
        setSourceFormError(`Maximum ${POST_MAX_SOURCES} sources per log reached.`);
        return false;
      }

      const sourceId = createDraftSourceId();
      const trimmedTitle = customTitle?.trim();
      const immediateSource: LearningLogDraftExternalSource = {
        sourceId,
        kind: "external_link",
        url: classified.url,
        dedupeKey: classified.dedupeKey,
        hostname: classified.hostname,
        title: trimmedTitle || classified.hostname,
        customTitle: Boolean(trimmedTitle),
        previewStatus: "loading"
      };

      const gen = draftGenerationRef.current;
      setSources((current) =>
        current.length >= POST_MAX_SOURCES ? current : [...current, immediateSource]
      );
      void triggerExternalPreview(sourceId, classified.url, gen);
      return true;
    },
    [flashHighlightedSource, resolveArticleSource, triggerExternalPreview]
  );

  const handleRemoveSource = (sourceId: string) => {
    setSourceFormError("");
    setSources((current) => current.filter((item) => item.sourceId !== sourceId));
  };

  const handleUpdateExternalTitle = (sourceId: string, nextTitle: string) => {
    const trimmed = nextTitle.trim().slice(0, 160);
    setSources((current) =>
      current.map((item) => {
        if (item.sourceId !== sourceId || item.kind !== "external_link") return item;
        if (!trimmed) {
          return {
            ...item,
            title: item.siteName || item.hostname,
            customTitle: false
          };
        }
        return {
          ...item,
          title: trimmed,
          customTitle: true
        };
      })
    );
  };

  const handleBodyPaste = (event: React.ClipboardEvent<HTMLTextAreaElement>) => {
    const pasted = event.clipboardData?.getData("text/plain") ?? "";
    const trimmed = pasted.trim();
    if (!trimmed) return;

    const classified = extractSinglePastedUrl(trimmed);
    if (!classified) return;
    if (sourcesRef.current.length >= POST_MAX_SOURCES) return;

    if (classified.kind === "external_link") {
      if (
        findDuplicateSource(sourcesRef.current, {
          kind: "external_link",
          dedupeKey: classified.dedupeKey
        })
      ) {
        return;
      }
      setPasteSuggestion({
        rawUrl: trimmed,
        labelHost: classified.hostname,
        canRemoveFromBody: true
      });
    } else {
      setPasteSuggestion({
        rawUrl: trimmed,
        labelHost: "upwrite article",
        canRemoveFromBody: true
      });
    }
  };

  const handleAcceptPasteSuggestion = () => {
    if (!pasteSuggestion) return;
    const rawUrl = pasteSuggestion.rawUrl;
    setPasteSuggestion(null);
    void handleAttachUrl(rawUrl);
  };

  const handleRemovePastedUrlFromBody = () => {
    if (!pasteSuggestion) return;
    const target = pasteSuggestion.rawUrl;
    setBody((current) => {
      const idx = current.lastIndexOf(target);
      if (idx === -1) return current;
      const before = current.slice(0, idx);
      const after = current.slice(idx + target.length);
      if (before.endsWith(" ") && after.startsWith(" ")) {
        return `${before}${after.slice(1)}`;
      }
      return `${before}${after}`.trim();
    });
    setPasteSuggestion((current) =>
      current ? { ...current, canRemoveFromBody: false } : null
    );
  };

  const prepareExternalSourcePayload = (source: LearningLogDraftExternalSource): CreatePostSourceInput => ({
    sourceId: source.sourceId,
    kind: "external_link",
    url: source.url,
    ...(source.title && source.title !== source.hostname ? { title: source.title } : {}),
    ...(source.siteName ? { siteName: source.siteName } : {}),
    ...(source.authorName ? { authorName: source.authorName } : {}),
    ...(source.excerpt ? { excerpt: source.excerpt } : {})
  });

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    if (!title.trim() || !body.trim() || bodyWordCount > LEARNING_LOG_WORD_LIMIT || body.trim().length > POST_BODY_MAX_LENGTH) {
      return;
    }

    if (!user) {
      markGuestDraftTransferForAuth({ title, body, type, visibility, tags, sources });
      setAuthPrompt({ open: true, message: "Sign in before publishing your learning log.", action: "publish" });
      return;
    }

    const payloadSources: CreatePostSourceInput[] | undefined = sources.length
      ? sources.map((source) =>
          source.kind === "upwrite_article"
            ? {
                sourceId: source.sourceId,
                kind: "upwrite_article",
                articleId: source.articleId
              }
            : prepareExternalSourcePayload(source)
        )
      : undefined;

    try {
      await createPost({
        title: title.trim().slice(0, POST_TITLE_MAX_LENGTH),
        body: body.trim(),
        type,
        visibility,
        tags: tagList,
        media: cover ? [cover] : undefined,
        sources: payloadSources
      }).unwrap();

      draftGenerationRef.current += 1;
      clearLearningLogDraft(scope);
      clearRecoverablePreviousDraft(scope);
      setTitle("");
      setBody("");
      setTags("");
      setType("learning");
      setVisibility("public");
      setSources([]);
      setCover(null);
      setSourceFormOpen(false);
      setSourceFormError("");
      setPasteSuggestion(null);
      setHasRecoverablePreviousDraft(false);
      clearSourceArticleParam();
      dispatch(pushToast({ title: visibility === "followers" ? "Published to followers" : "Learning log published", tone: "success" }));
      navigate("/?type=logs");
    } catch (error) {
      dispatch(pushToast({ title: getErrorMessage(error, "Sign in before publishing your learning log."), tone: "error" }));
    }
  };

  const uploadCover = async (file: File) => {
    if (!user) {
      markGuestDraftTransferForAuth({ title, body, type, visibility, tags, sources });
      setAuthPrompt({ open: true, message: "Sign in before uploading images.", action: "upload" });
      return;
    }
    try {
      setCover(await onUpload(file, "post_media"));
      dispatch(pushToast({ title: "Image added", tone: "success" }));
    } catch (error) {
      dispatch(pushToast({ title: getErrorMessage(error, "Upload failed"), tone: "error" }));
    }
  };

  const rememberSelection = () => {
    const editor = bodyRef.current;
    if (!editor) return;
    const start = editor.selectionStart;
    const end = editor.selectionEnd;
    selectionRef.current = start !== end ? { start, end, text: editor.value.slice(start, end) } : null;
  };

  const openAiMenu = () => {
    rememberSelection();
    setToolsOpen(false);
    setAiOpen((open) => !open);
  };

  const runAiAction = async (item: LearningLogAiAction) => {
    if (aiState.isLoading) return;
    if (!user) {
      markGuestDraftTransferForAuth({ title, body, type, visibility, tags, sources });
      setAuthPrompt({ open: true, message: "Sign in to build your learning library.", action: "ai" });
      return;
    }
    rememberSelection();
    const selected = selectionRef.current;
    const source = selected?.text.trim() ? selected.text : body;

    if (!source.trim()) {
      dispatch(pushToast({ title: "Write something first, then AI can help.", tone: "info" }));
      return;
    }

    setAiOpen(false);
    setAiError("");
    setAiStatus(
      item.label.includes("Summarize") ? "Summarizing..."
        : item.label.includes("Rewrite") ? "Rewriting..."
          : item.label.includes("Generate") ? "Generating..."
            : item.label.includes("Improve") ? "Improving..."
              : "Thinking..."
    );
    lastAiActionRef.current = item;
    try {
      const result = await generateAi({
        action: item.action,
        articleDraft: source,
        selectedText: selected?.text,
        question: item.question,
        allowFallback: true
      }).unwrap();

      setAiResult({
        label: item.label,
        response: result.response,
        canApply: Boolean(item.canApply),
        selection: selected ? { start: selected.start, end: selected.end } : undefined
      });
    } catch (error) {
      setAiError(getErrorMessage(error, "AI could not process this learning log"));
      dispatch(pushToast({ title: getErrorMessage(error, "AI could not process this learning log"), tone: "error" }));
    } finally {
      setAiStatus("");
    }
  };

  const retryAiAction = () => {
    const lastAction = lastAiActionRef.current;
    if (lastAction) void runAiAction(lastAction);
  };

  const applyAiResult = () => {
    if (!aiResult?.response) return;
    const editor = bodyRef.current;
    const replacement = aiResult.response.trim();
    const start = aiResult.selection?.start ?? 0;
    const end = aiResult.selection?.end ?? body.length;

    if (editor) {
      editor.focus();
      editor.setSelectionRange(start, end);
      editor.setRangeText(replacement, start, end, "end");
      setBody(clampBodyInput(editor.value));
      selectionRef.current = null;
      setAiResult(null);
      return;
    }

    setBody((current) => clampBodyInput(current.slice(0, start) + replacement + current.slice(end)));
    setAiResult(null);
  };

  const promoteToArticle = () => {
    if (!title.trim() && !body.trim()) {
      dispatch(pushToast({ title: "Add a title or body before expanding", tone: "info" }));
      return;
    }
    const draft = {
      title: title.trim() || "Expanded note",
      body: body.trim(),
      tags: tagList,
      cover
    };
    storePromotedNote(draft);
    onPromoteToArticle({
      title: draft.title,
      content: noteToArticleContent(draft.body),
      excerpt: draft.body.trim().slice(0, 280),
      tags: draft.tags,
      coverImage: draft.cover ?? undefined
    });
    dispatch(pushToast({ title: "Learning log expanded into article editor", tone: "success" }));
  };

  const publishDisabled =
    !title.trim() ||
    !body.trim() ||
    bodyWordCount > LEARNING_LOG_WORD_LIMIT ||
    body.trim().length > POST_BODY_MAX_LENGTH;

  return (
    <>
    <form onSubmit={submit} className={cn("ai-processing-surface learning-log-workspace app-fluid-page mx-auto flex h-full min-h-0 w-full flex-col rounded-xl border border-ink-200/80 bg-white shadow-panel dark:border-ink-800 dark:bg-ink-900", aiState.isLoading && "is-ai-processing")}>
      <div className="flex min-h-14 shrink-0 flex-wrap items-center justify-between gap-2 border-b border-ink-200/70 px-3 py-2 dark:border-ink-800 sm:px-4">
        <div className="flex min-w-0 flex-1 items-center gap-2">
          <Tabs value={type} onChange={setType} items={postTypes} className="learning-log-category max-w-full overflow-x-auto" />
          <span className="hidden shrink-0 text-xs text-ink-500 sm:inline tabular-nums">
            {bodyWordCount} / {LEARNING_LOG_WORD_LIMIT}
            {body.length > POST_BODY_MAX_LENGTH * 0.75 ? ` · ${body.length}/${POST_BODY_MAX_LENGTH} chars` : ""}
          </span>
        </div>
        <div className="flex shrink-0 items-center gap-1.5">
          <div>
            <Button ref={aiButtonRef} type="button" variant="ghost" size="icon" aria-label="AI writing actions" aria-haspopup="menu" aria-expanded={aiOpen} onMouseDown={rememberSelection} onClick={openAiMenu}>
              <Sparkles className="h-4 w-4 text-accent-600" />
            </Button>
            <FloatingDropdown isOpen={aiOpen} onClose={() => setAiOpen(false)} triggerRef={aiButtonRef} minWidth="w-64">
                <div className="px-2 pb-2 pt-1 text-xs font-medium uppercase tracking-[0.14em] text-ink-500">AI companion</div>
                {aiActions.map((action) => (
                  <button
                    key={action.label}
                    type="button"
                    disabled={aiState.isLoading}
                    onMouseDown={(event) => {
                      event.preventDefault();
                      rememberSelection();
                    }}
                    onClick={() => void runAiAction(action)}
                    role="menuitem"
                    className="flex h-9 w-full items-center gap-2 rounded-lg px-2.5 text-left text-sm text-ink-700 transition hover:bg-ink-100 disabled:cursor-not-allowed disabled:opacity-45 dark:text-ink-200 dark:hover:bg-ink-800"
                  >
                    {aiState.isLoading ? <span className="h-4 w-4 animate-spin rounded-full border-2 border-accent-600 border-t-transparent" /> : <Wand2 className="h-4 w-4 text-accent-600" />}
                    {action.label}
                  </button>
                ))}
            </FloatingDropdown>
          </div>
          <div>
            <Button ref={toolsButtonRef} type="button" variant="ghost" size="icon" aria-label="More learning log actions" aria-haspopup="menu" aria-expanded={toolsOpen} onClick={() => { setAiOpen(false); setToolsOpen((open) => !open); }}>
              <MoreHorizontal className="h-4 w-4" />
            </Button>
            <FloatingDropdown isOpen={toolsOpen} onClose={() => setToolsOpen(false)} triggerRef={toolsButtonRef} minWidth="w-56">
                <button type="button" role="menuitem" className="learning-log-menu-item" disabled={uploadLoading} onClick={() => { fileInputRef.current?.click(); setToolsOpen(false); }}>
                  <Image className="h-4 w-4" />
                  {uploadLoading ? "Adding image..." : "Add image"}
                </button>
                <button type="button" role="menuitem" className="learning-log-menu-item" disabled={!title.trim() && !body.trim()} onClick={() => { promoteToArticle(); setToolsOpen(false); }}>
                  <FileText className="h-4 w-4" />
                  Expand to article
                </button>
            </FloatingDropdown>
          </div>
          {aiState.isLoading || aiError ? (
            <div className="ai-status-chip static hidden sm:flex">
              <Sparkles className="h-3.5 w-3.5 text-accent-600" />
              {aiState.isLoading ? (
                <span>{aiStatus || "Thinking..."}</span>
              ) : (
                <>
                  <span>{aiError}</span>
                  <button type="button" className="font-semibold text-accent-700 dark:text-accent-300" onClick={retryAiAction}>
                    Retry
                  </button>
                </>
              )}
            </div>
          ) : null}
          <div className="hidden sm:inline-flex">
            <AudienceSelector value={visibility} onChange={setVisibility} disabled={createState.isLoading} />
          </div>
          <Button type="submit" loading={createState.isLoading} disabled={publishDisabled}>
            <Send className="h-4 w-4" />
            Publish
          </Button>
        </div>
      </div>
      <div className="flex items-center justify-between gap-2 border-b border-ink-200/70 px-3 py-2 dark:border-ink-800 sm:hidden">
        <span className="text-xs font-medium text-ink-500">Audience</span>
        <AudienceSelector value={visibility} onChange={setVisibility} disabled={createState.isLoading} />
      </div>
      {aiState.isLoading || aiError ? (
        <div className="ai-status-chip static mx-3 mt-2 flex self-start sm:hidden">
          <Sparkles className="h-3.5 w-3.5 text-accent-600" />
          {aiState.isLoading ? (
            <span>{aiStatus || "Thinking..."}</span>
          ) : (
            <>
              <span>{aiError}</span>
              <button type="button" className="font-semibold text-accent-700 dark:text-accent-300" onClick={retryAiAction}>
                Retry
              </button>
            </>
          )}
        </div>
      ) : null}

      <div className="flex min-h-0 flex-1 flex-col gap-3 overflow-y-auto px-4 py-4 sm:px-8 sm:py-6">
        <input
          value={title}
          maxLength={POST_TITLE_MAX_LENGTH}
          onChange={(event) => setTitle(event.target.value)}
          placeholder="Learning log title"
          aria-label="Learning log title"
          className="premium-editor-field min-h-14 shrink-0 w-full bg-transparent text-3xl font-semibold leading-tight text-ink-950 placeholder:text-ink-300 focus:outline-none dark:text-ink-50 dark:placeholder:text-ink-700 sm:text-4xl"
        />
        <textarea
          ref={bodyRef}
          data-writing-editor
          value={body}
          onChange={(event) => setBody(clampBodyInput(event.target.value))}
          onPaste={handleBodyPaste}
          onSelect={rememberSelection}
          onKeyUp={rememberSelection}
          onMouseUp={rememberSelection}
          placeholder="Capture the lesson, question, progress, or idea while it is still fresh..."
          aria-label="Learning log body"
          className="premium-editor-field min-h-[10rem] w-full flex-1 resize-none bg-transparent py-2 font-reading text-lg leading-8 text-ink-800 placeholder:text-ink-400 focus:outline-none dark:text-ink-100 dark:placeholder:text-ink-600"
        />

        <div className="shrink-0">
          <LearningLogSourcesPanel
            sources={sources}
            highlightedSourceId={highlightedSourceId}
            formOpen={sourceFormOpen}
            formError={sourceFormError}
            attaching={sourceAttaching}
            onToggleForm={(open) => {
              setSourceFormOpen(open);
              if (!open) setSourceFormError("");
            }}
            onAttachUrl={handleAttachUrl}
            onRemoveSource={handleRemoveSource}
            onUpdateExternalTitle={handleUpdateExternalTitle}
            pasteSuggestion={pasteSuggestion}
            onAcceptPasteSuggestion={handleAcceptPasteSuggestion}
            onRemovePastedUrlFromBody={handleRemovePastedUrlFromBody}
            onDismissPasteSuggestion={() => setPasteSuggestion(null)}
            hasRecoverablePreviousDraft={hasRecoverablePreviousDraft}
            onRestorePreviousDraft={handleRestorePreviousDraft}
            onDismissRecoverableDraft={handleDismissRecoverableDraft}
          />
        </div>

        <div className="flex min-h-10 shrink-0 flex-wrap items-center justify-between gap-2 border-t border-ink-200/70 pt-3 text-sm text-ink-500 dark:border-ink-800">
          <div className="flex min-w-0 flex-1 items-center gap-2">
            <input
              value={tags}
              onChange={(event) => setTags(event.target.value)}
              placeholder="Add tags quietly: react, launch, learning"
              aria-label="Learning log tags"
              className="premium-editor-field min-w-0 flex-1 bg-transparent text-sm text-ink-700 placeholder:text-ink-400 focus:outline-none dark:text-ink-200 dark:placeholder:text-ink-600"
            />
            <ChevronDown className="h-4 w-4 shrink-0 text-ink-400" aria-hidden="true" />
          </div>
          <span className="sm:hidden tabular-nums">{bodyWordCount} / {LEARNING_LOG_WORD_LIMIT}</span>
        </div>

        {cover ? (
          <div className="shrink-0 overflow-hidden rounded-lg border border-ink-200 dark:border-ink-800">
            <div className="relative">
              <SafeImage src={getImageSrc(cover)} alt="Learning log image" className="max-h-52 w-full object-cover" fallbackLabel="Image" />
              <Button type="button" variant="danger" size="sm" className="absolute right-3 top-3" onClick={() => setCover(null)}>
                <Trash2 className="h-4 w-4" />
                Remove
              </Button>
            </div>
          </div>
        ) : null}
      </div>

      <input
        ref={fileInputRef}
        type="file"
        accept="image/*"
        className="hidden"
        onChange={(event) => {
          const file = event.currentTarget.files?.[0];
          if (file) void uploadCover(file);
          event.currentTarget.value = "";
        }}
      />

      <AnimatePresence>
        {aiResult ? (
          <motion.div
            key="learning-log-ai-result"
            initial={reducedMotion ? { opacity: 0 } : { opacity: 0, y: 8 }}
            animate={reducedMotion ? { opacity: 1 } : { opacity: 1, y: 0 }}
            exit={reducedMotion ? { opacity: 0 } : { opacity: 0, y: 6 }}
            transition={{ duration: reducedMotion ? 0.08 : MOTION_DURATION.normal, ease: MOTION_EASE.out }}
            className="learning-log-result"
          >
            <div className="flex items-center justify-between gap-3 border-b border-ink-200 px-3 py-2 dark:border-ink-800">
              <div className="flex min-w-0 items-center gap-2">
                <Sparkles className="h-4 w-4 shrink-0 text-accent-600" />
                <p className="truncate text-sm font-semibold text-ink-900 dark:text-ink-100">{aiResult.label}</p>
              </div>
              <Button type="button" variant="ghost" size="icon" aria-label="Close AI result" onClick={() => setAiResult(null)}>
                <X className="h-4 w-4" />
              </Button>
            </div>
            <div className="max-h-72 overflow-y-auto p-3">
              <div className="reading-prose text-sm leading-6">
                <ReactMarkdown remarkPlugins={[remarkGfm]}>{aiResult.response}</ReactMarkdown>
              </div>
            </div>
            {aiResult.canApply ? (
              <div className="flex justify-end border-t border-ink-200 p-2 dark:border-ink-800">
                <Button type="button" size="sm" onClick={applyAiResult}>
                  <Check className="h-4 w-4" />
                  Replace text
                </Button>
              </div>
            ) : null}
          </motion.div>
        ) : null}
      </AnimatePresence>
    </form>

    <ModalDialog
      open={Boolean(conflictPrompt)}
      onClose={handleConflictCancel}
      eyebrow="Unsaved learning log"
      title="Add source to existing draft?"
      description={
        conflictPrompt?.incomingSource.title
          ? `You already have an unsaved draft. Choose what to do with "${conflictPrompt.incomingSource.title}".`
          : "You already have an unsaved draft. Choose whether to attach this Upwrite article to it or start fresh."
      }
      maxWidthClassName="max-w-md"
    >
      <div className="grid gap-2">
        <Button type="button" variant="primary" onClick={handleConflictAddToCurrent}>
          Add to current draft
        </Button>
        <Button type="button" variant="secondary" onClick={handleConflictStartNewLog}>
          Start a new log
        </Button>
        <Button type="button" variant="ghost" onClick={handleConflictCancel}>
          Cancel
        </Button>
      </div>
    </ModalDialog>

    <AuthPrompt
      open={authPrompt.open}
      message={authPrompt.message}
      action={authPrompt.action}
      onClose={() => setAuthPrompt((current) => ({ ...current, open: false }))}
    />
    </>
  );
};
