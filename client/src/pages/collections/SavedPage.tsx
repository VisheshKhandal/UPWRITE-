import { FormEvent, useMemo, useState } from "react";
import { useLocation, useNavigate } from "react-router-dom";
import { AnimatePresence, motion } from "framer-motion";
import {
  ChevronRight,
  FileText,
  Folder,
  FolderPlus,
  Highlighter,
  Inbox,
  Layers3,
  LayoutGrid,
  List,
  Lock,
  Pencil,
  Plus,
  Search,
  Trash2,
  Unlock,
  X
} from "lucide-react";
import { EmptyState } from "../../components/common/EmptyState";
import { ErrorState } from "../../components/common/ErrorState";
import { GuestAccessBanner } from "../../components/auth/GuestAccessBanner";
import { Button } from "../../components/ui/Button";
import { LibraryTabs } from "../../components/library/LibraryTabs";
import { SavedKnowledgeCard } from "../../components/library/SavedKnowledgeCard";
import { ModalDialog } from "../../motion/overlays";
import { useAppDispatch, useAppSelector } from "../../app/hooks";
import { pushToast } from "../../features/ui/uiSlice";
import {
  useCollectionsQuery,
  useCreateCollectionMutation,
  useDeleteCollectionMutation,
  useUpdateCollectionMutation
} from "../../features/collections/collectionsApi";
import { useHighlightsQuery, useDeleteHighlightMutation, type LibraryHighlight, type LibraryHighlightArticle } from "../../features/highlights/highlightsApi";
import { useNotesQuery, useCreateNoteMutation, useUpdateNoteMutation, useDeleteNoteMutation, type LibraryReaderNote } from "../../features/notes/notesApi";
import { useSavedQuery, useSaveContentMutation } from "../../features/saved/savedApi";
import { useLazyArticleBySlugQuery } from "../../features/articles/articlesApi";
import {
  useFlashcardSetsQuery,
  useGenerateLearningResponseMutation,
  useSaveFlashcardSetMutation,
  type AiArticleContext
} from "../../features/ai/aiApi";
import {
  useCreateFlashcardMutation,
  useDeleteFlashcardMutation,
  useFlashcardsQuery,
  type ReviewFlashcard
} from "../../features/flashcards/flashcardsApi";
import { useReadingProgressQuery } from "../../features/readingProgress/readingProgressApi";
import { AiDrawer } from "../../components/article/AiDrawer";
import { parseFlashcards, type Flashcard } from "../../components/article/FlashcardDeck";
import { FlashcardFormDialog } from "../../components/flashcards/FlashcardFormDialog";
import { CollectionPickerDialog } from "../../components/saved/CollectionPickerDialog";
import { GenerateFlashcardsDialog } from "../../components/library/GenerateFlashcardsDialog";
import { LibraryFlashcardsTab } from "../../components/library/LibraryFlashcardsTab";
import { LibraryHighlightsTab } from "../../components/library/LibraryHighlightsTab";
import { LibraryNotesTab } from "../../components/library/LibraryNotesTab";
import { cn } from "../../utils/cn";
import { getErrorMessage } from "../../utils/errors";
import { recordArticleActivation } from "../../motion/articleTransition";
import { getLocalRevealTransition, MOTION_EASE, MOTION_SPRING, useReducedMotionPreference } from "../../motion/system";
import type { Article, Collection, Post, SavedItem } from "../../types/models";
import { AuthPrompt } from "../../components/auth/AuthPrompt";

const savedItemCollectionId = (item: SavedItem): string | null => {
  if (!item.collection) return null;
  return typeof item.collection === "string" ? item.collection : item.collection._id;
};

const searchableText = (item: SavedItem) => {
  const content = item.item;
  if (!content) return "";
  const tags = Array.isArray(content.tags) ? content.tags.join(" ") : "";
  const author = content.author ? `${content.author.name ?? ""} ${content.author.username ?? ""}` : "";
  if ("title" in content && content.title) {
    const excerpt = "excerpt" in content && content.excerpt ? content.excerpt : "";
    const body = "body" in content && content.body ? content.body : "";
    return `${content.title} ${excerpt} ${body} ${tags} ${author}`;
  }
  if ("body" in content) return `${content.body} ${tags} ${author}`;
  return "";
};

export default function SavedPage() {
  const dispatch = useAppDispatch();
  const navigate = useNavigate();
  const location = useLocation();
  const user = useAppSelector((state) => state.auth.user);
  const authInitialized = useAppSelector((state) => state.auth.initialized);
  const reducedMotion = useReducedMotionPreference();
  const localReveal = getLocalRevealTransition(reducedMotion);
  const [authPrompt, setAuthPrompt] = useState<{ open: boolean; message: string; action?: string }>({
    open: false,
    message: "Continue with Upwrite"
  });
  const [activeCollection, setActiveCollection] = useState("all");
  const [name, setName] = useState("");
  const [description, setDescription] = useState("");
  const [isPublic, setIsPublic] = useState(false);
  const [editing, setEditing] = useState<Collection | null>(null);
  const [collectionModalOpen, setCollectionModalOpen] = useState(false);
  const [libraryTab, setLibraryTab] = useState("All");
  const [viewMode, setViewMode] = useState<"list" | "grid">("list");
  const [query, setQuery] = useState("");
  const [movingItem, setMovingItem] = useState<SavedItem | null>(null);
  const [deletingHighlightId, setDeletingHighlightId] = useState<string | null>(null);
  const [savingNoteId, setSavingNoteId] = useState<string | null>(null);
  const [deletingNoteId, setDeletingNoteId] = useState<string | null>(null);
  const [deletingFlashcardId, setDeletingFlashcardId] = useState<string | null>(null);
  const [selectedFlashcardTopic, setSelectedFlashcardTopic] = useState("all");
  const [cardDialog, setCardDialog] = useState<{ open: boolean; card: ReviewFlashcard | null }>({
    open: false,
    card: null
  });
  const [summaryState, setSummaryState] = useState<{
    open: boolean;
    item: SavedItem | null;
    title: string;
    subtitle: string;
    loading: boolean;
    response: string;
    providerLabel: string;
    error: string;
    noteSaved: boolean;
    articleId?: string;
    slug?: string;
    authorUsername?: string;
  }>({
    open: false,
    item: null,
    title: "",
    subtitle: "",
    loading: false,
    response: "",
    providerLabel: "",
    error: "",
    noteSaved: false
  });
  const [genCardsState, setGenCardsState] = useState<{
    open: boolean;
    item: SavedItem | null;
    title: string;
    isArticle: boolean;
    articleId?: string;
    generating: boolean;
    error: string;
    cards: Flashcard[];
    saving: boolean;
    saved: boolean;
  }>({
    open: false,
    item: null,
    title: "",
    isArticle: true,
    generating: false,
    error: "",
    cards: [],
    saving: false,
    saved: false
  });

  const { data: collections = [] } = useCollectionsQuery({ limit: 50 }, { skip: !user });
  const {
    data: saved = [],
    isLoading,
    isError: savedIsError,
    error: savedError,
    refetch: refetchSaved
  } = useSavedQuery({ limit: 100 }, { skip: !user });
  const { data: highlights = [], isLoading: highlightsLoading } = useHighlightsQuery(undefined, { skip: !user });
  const { data: notes = [], isLoading: notesLoading } = useNotesQuery(undefined, { skip: !user });
  const { data: flashcardSets = [] } = useFlashcardSetsQuery(undefined, { skip: !user });
  const { data: reviewCards = [] } = useFlashcardsQuery(undefined, { skip: !user });
  const { data: readingProgress = [] } = useReadingProgressQuery(undefined, { skip: !user });
  const [fetchArticleBySlug] = useLazyArticleBySlugQuery();
  const [generateLearningResponse] = useGenerateLearningResponseMutation();
  const [saveFlashcardSet] = useSaveFlashcardSetMutation();
  const [createFlashcard] = useCreateFlashcardMutation();
  const [deleteFlashcard] = useDeleteFlashcardMutation();
  const [createCollection, createState] = useCreateCollectionMutation();
  const [updateCollection, updateState] = useUpdateCollectionMutation();
  const [deleteCollection] = useDeleteCollectionMutation();
  const [saveContent, saveContentState] = useSaveContentMutation();
  const [deleteHighlight] = useDeleteHighlightMutation();
  const [createNote, createNoteState] = useCreateNoteMutation();
  const [updateNote] = useUpdateNoteMutation();
  const [deleteNote] = useDeleteNoteMutation();

  const collectionNavItems = useMemo(
    () => [
      { value: "all", label: "All Saved", count: saved.length },
      { value: "inbox", label: "Inbox", count: saved.filter((item) => !savedItemCollectionId(item)).length },
      ...collections.map((collection) => ({
        value: collection._id,
        label: collection.name,
        count: collection.itemsCount,
        collection
      }))
    ],
    [collections, saved]
  );

  const progressByArticle = useMemo(() => {
    const map = new Map<string, { progressPercent: number; completed: boolean }>();
    for (const entry of readingProgress) {
      const articleId = typeof entry.article === "string" ? entry.article : entry.article?._id;
      if (!articleId) continue;
      map.set(articleId, {
        progressPercent: entry.progressPercent,
        completed: Boolean(entry.completedAt)
      });
    }
    return map;
  }, [readingProgress]);

  const highlightsByArticle = useMemo(() => {
    const map = new Map<string, number>();
    for (const highlight of highlights) {
      const articleId = highlight.article?._id;
      if (!articleId) continue;
      map.set(articleId, (map.get(articleId) ?? 0) + 1);
    }
    return map;
  }, [highlights]);

  const notesByArticle = useMemo(() => {
    const map = new Map<string, number>();
    for (const note of notes) {
      const articleId = note.article?._id;
      if (!articleId) continue;
      map.set(articleId, (map.get(articleId) ?? 0) + 1);
    }
    return map;
  }, [notes]);

  const flashcardsByArticle = useMemo(() => {
    const map = new Map<string, number>();
    for (const card of reviewCards) {
      if (!card.article) continue;
      map.set(card.article, (map.get(card.article) ?? 0) + 1);
    }
    for (const set of flashcardSets) {
      if (!map.has(set.articleId)) {
        map.set(set.articleId, set.cards.length);
      }
    }
    return map;
  }, [flashcardSets, reviewCards]);

  const collectionNames = useMemo(
    () => new Map(collections.map((collection) => [collection._id, collection.name])),
    [collections]
  );

  const filteredSaved = useMemo(() => {
    const term = query.trim().toLowerCase();
    return saved.filter((item) => {
      if (activeCollection === "inbox" && savedItemCollectionId(item)) return false;
      if (activeCollection !== "all" && activeCollection !== "inbox" && savedItemCollectionId(item) !== activeCollection) {
        return false;
      }
      if (libraryTab === "Articles" && item.contentType !== "article") return false;
      if (libraryTab === "All" || libraryTab === "Articles") {
        if (!term) return true;
        return searchableText(item).toLowerCase().includes(term);
      }
      return false;
    });
  }, [activeCollection, libraryTab, query, saved]);

  const filteredHighlights = useMemo(() => {
    const term = query.trim().toLowerCase();
    if (!term) return highlights;
    return highlights.filter((highlight) =>
      [
        highlight.text,
        highlight.article?.title,
        highlight.article?.author?.name,
        highlight.article?.author?.username,
        ...(highlight.article?.tags ?? [])
      ].some((value) => typeof value === "string" && value.toLowerCase().includes(term))
    );
  }, [highlights, query]);

  const filteredNotes = useMemo(() => {
    const term = query.trim().toLowerCase();
    if (!term) return notes;
    return notes.filter((note) =>
      [
        note.body,
        note.highlightQuote,
        note.article?.title,
        note.article?.author?.name,
        note.article?.author?.username,
        ...(note.article?.tags ?? [])
      ].some((value) => typeof value === "string" && value.toLowerCase().includes(term))
    );
  }, [notes, query]);

  const cardTopics = (card: ReviewFlashcard) =>
    (card.topics?.length ? card.topics : card.articleMeta?.tags ?? []).map((t) => t.trim().toLowerCase()).filter(Boolean);

  const availableFlashcardTopics = useMemo(
    () =>
      Array.from(new Set(reviewCards.flatMap(cardTopics))).sort((a, b) => a.localeCompare(b)),
    [reviewCards]
  );

  const filteredFlashcardSets = useMemo(() => {
    const term = query.trim().toLowerCase();
    return flashcardSets.filter((set) => {
      if (selectedFlashcardTopic !== "all") {
        const matchesTopic = reviewCards.some(
          (card) => card.article === set.articleId && cardTopics(card).includes(selectedFlashcardTopic)
        );
        if (!matchesTopic) return false;
      }
      if (!term) return true;
      return (
        set.articleTitle.toLowerCase().includes(term) ||
        set.cards.some(
          (card) => card.question.toLowerCase().includes(term) || card.answer.toLowerCase().includes(term)
        )
      );
    });
  }, [flashcardSets, query, reviewCards, selectedFlashcardTopic]);

  const filteredFlashcards = useMemo(() => {
    const term = query.trim().toLowerCase();
    return reviewCards.filter((card) => {
      const topics = cardTopics(card);
      if (selectedFlashcardTopic !== "all" && !topics.includes(selectedFlashcardTopic)) {
        return false;
      }
      if (!term) return true;
      return [
        card.front,
        card.back,
        card.sourceText,
        card.articleMeta?.title,
        ...topics
      ].some((value) => typeof value === "string" && value.toLowerCase().includes(term));
    });
  }, [query, reviewCards, selectedFlashcardTopic]);

  const savedArticles = useMemo(
    () =>
      saved
        .filter((item): item is SavedItem & { item: Article } => item.contentType === "article" && Boolean(item.item))
        .map((item) => item.item),
    [saved]
  );

  const inboxCount = saved.filter((item) => !savedItemCollectionId(item)).length;
  const articleCount = savedArticles.length;
  const totalFlashcards = reviewCards.length || flashcardSets.reduce((count, set) => count + set.cards.length, 0);
  const dueFlashcardsCount = reviewCards.filter((card) => new Date(card.dueAt).getTime() <= Date.now()).length;

  const resetForm = () => {
    setName("");
    setDescription("");
    setIsPublic(false);
    setEditing(null);
    setCollectionModalOpen(false);
  };

  const openCreateCollectionModal = () => {
    if (!user) {
      setAuthPrompt({ open: true, message: "Sign in to organize your knowledge.", action: "collection" });
      return;
    }
    setEditing(null);
    setName("");
    setDescription("");
    setIsPublic(false);
    setCollectionModalOpen(true);
  };

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    if (!name.trim()) return;
    if (!user) {
      setAuthPrompt({ open: true, message: "Sign in to organize your knowledge.", action: "collection" });
      return;
    }

    try {
      if (editing) {
        await updateCollection({ id: editing._id, body: { name, description, isPublic } }).unwrap();
        dispatch(pushToast({ title: "Collection updated", tone: "success" }));
      } else {
        await createCollection({ name, description, isPublic }).unwrap();
        dispatch(pushToast({ title: "Collection created", tone: "success" }));
      }
      resetForm();
    } catch (error) {
      dispatch(pushToast({ title: getErrorMessage(error, "Could not save collection"), tone: "error" }));
    }
  };

  const startEdit = (collection: Collection) => {
    if (!user) {
      setAuthPrompt({ open: true, message: "Sign in to organize your knowledge.", action: "collection" });
      return;
    }
    setEditing(collection);
    setName(collection.name);
    setDescription(collection.description ?? "");
    setIsPublic(collection.isPublic);
    setCollectionModalOpen(true);
  };

  const openArticleReference = (articleRef: LibraryHighlightArticle | null, instanceId: string) => {
    if (articleRef?.slug && articleRef.author?.username) {
      recordArticleActivation({
        slug: articleRef.slug,
        instanceId,
        mode: "continue",
        sourcePath: `${location.pathname}${location.search}`,
        sourceScrollY: window.scrollY
      });
      navigate(`/articles/${articleRef.author.username}/${articleRef.slug}`);
    } else {
      navigate("/read");
    }
  };

  const handleMoveToCollection = async (targetCollection: Collection | null) => {
    if (!movingItem) return;
    try {
      await saveContent({
        contentType: movingItem.contentType,
        contentId: movingItem.contentId,
        collection: targetCollection ? targetCollection._id : null
      }).unwrap();
      dispatch(
        pushToast({
          title: targetCollection ? `Moved to ${targetCollection.name}` : "Moved to Inbox",
          tone: "success"
        })
      );
      setMovingItem(null);
    } catch (error) {
      dispatch(pushToast({ title: getErrorMessage(error, "Could not move item"), tone: "error" }));
    }
  };

  const handleDeleteHighlight = async (highlight: LibraryHighlight) => {
    if (!window.confirm("Remove this highlight? Linked notes will be kept.")) return;
    setDeletingHighlightId(highlight._id);
    try {
      await deleteHighlight({ id: highlight._id, article: highlight.article?._id }).unwrap();
      dispatch(pushToast({ title: "Highlight removed", tone: "success" }));
    } catch (error) {
      dispatch(pushToast({ title: getErrorMessage(error, "Could not remove highlight"), tone: "error" }));
    } finally {
      setDeletingHighlightId(null);
    }
  };

  const handleCreateNoteForHighlight = async (input: { articleId: string; highlightId: string; body: string }) => {
    try {
      await createNote({
        article: input.articleId,
        highlight: input.highlightId,
        body: input.body,
        visibility: "private"
      }).unwrap();
      dispatch(pushToast({ title: "Private note saved", tone: "success" }));
    } catch (error) {
      dispatch(pushToast({ title: getErrorMessage(error, "Could not save note"), tone: "error" }));
      throw error;
    }
  };

  const handleUpdateNote = async (input: { id: string; articleId?: string; body: string }) => {
    setSavingNoteId(input.id);
    try {
      await updateNote({ id: input.id, article: input.articleId, body: input.body }).unwrap();
      dispatch(pushToast({ title: "Note updated", tone: "success" }));
    } catch (error) {
      dispatch(pushToast({ title: getErrorMessage(error, "Could not update note"), tone: "error" }));
      throw error;
    } finally {
      setSavingNoteId(null);
    }
  };

  const handleDeleteNote = async (note: LibraryReaderNote) => {
    if (!window.confirm("Delete this private note?")) return;
    setDeletingNoteId(note._id);
    try {
      await deleteNote({ id: note._id, article: note.article?._id }).unwrap();
      dispatch(pushToast({ title: "Note deleted", tone: "success" }));
    } catch (error) {
      dispatch(pushToast({ title: getErrorMessage(error, "Could not delete note"), tone: "error" }));
    } finally {
      setDeletingNoteId(null);
    }
  };

  const resolveSavedAiContext = async (
    savedItem: SavedItem
  ): Promise<{
    isArticle: boolean;
    articleId?: string;
    slug?: string;
    authorUsername?: string;
    aiArticle: AiArticleContext;
  }> => {
    const content = savedItem.item;
    if (savedItem.contentType === "article" && content && "slug" in content) {
      const username = content.author?.username;
      if (!username || !content.slug) {
        throw new Error("Could not locate the full article text.");
      }
      const fullArticle = await fetchArticleBySlug({ username, slug: content.slug }, true).unwrap();
      return {
        isArticle: true,
        articleId: fullArticle._id,
        slug: fullArticle.slug,
        authorUsername: fullArticle.author?.username ?? username,
        aiArticle: {
          id: fullArticle._id,
          title: fullArticle.title,
          excerpt: fullArticle.excerpt,
          content: (fullArticle.content || fullArticle.excerpt || fullArticle.title).slice(0, 60000),
          authorName: fullArticle.author?.name ?? fullArticle.author?.username
        }
      };
    }

    if (savedItem.contentType === "post" && content && "body" in content) {
      return {
        isArticle: false,
        aiArticle: {
          id: content._id,
          title: content.title || "Learning log",
          content: content.body.slice(0, 60000),
          authorName: content.author?.name ?? content.author?.username
        }
      };
    }

    throw new Error("This saved item is unavailable for AI analysis.");
  };

  const handleSummarizeItem = async (savedItem: SavedItem) => {
    if (!user) {
      setAuthPrompt({ open: true, message: "Sign in to summarize saved items.", action: "ai" });
      return;
    }
    const content = savedItem.item;
    const itemTitle =
      content && "title" in content && content.title ? content.title : "Saved Learning Log";
    const authorLabel = content?.author?.name ?? content?.author?.username;

    setSummaryState({
      open: true,
      item: savedItem,
      title: itemTitle,
      subtitle: authorLabel ? `By ${authorLabel}` : "Saved in Library",
      loading: true,
      response: "",
      providerLabel: "",
      error: "",
      noteSaved: false
    });

    try {
      const ctx = await resolveSavedAiContext(savedItem);
      const aiRes = await generateLearningResponse({
        action: "summarize",
        article: ctx.aiArticle,
        allowFallback: true
      }).unwrap();

      setSummaryState((current) => ({
        ...current,
        loading: false,
        response: aiRes.response,
        providerLabel: aiRes.cached ? "Cached AI summary" : "AI summary",
        articleId: ctx.articleId,
        slug: ctx.slug,
        authorUsername: ctx.authorUsername
      }));
    } catch (error) {
      setSummaryState((current) => ({
        ...current,
        loading: false,
        error: getErrorMessage(error, "Could not generate an AI summary right now.")
      }));
    }
  };

  const handleSaveSummaryAsNote = async () => {
    if (!summaryState.articleId || !summaryState.response.trim()) return;
    try {
      await createNote({
        article: summaryState.articleId,
        body: `AI Summary:\n\n${summaryState.response.trim()}`,
        visibility: "private"
      }).unwrap();
      setSummaryState((current) => ({ ...current, noteSaved: true }));
      dispatch(pushToast({ title: "Summary saved to Notes", tone: "success" }));
    } catch (error) {
      dispatch(pushToast({ title: getErrorMessage(error, "Could not save summary note"), tone: "error" }));
    }
  };

  const handleGenerateFlashcards = async (savedItem: SavedItem) => {
    if (!user) {
      setAuthPrompt({ open: true, message: "Sign in to generate flashcards.", action: "study" });
      return;
    }
    const content = savedItem.item;
    const isArticle = savedItem.contentType === "article" && Boolean(content && "slug" in content);
    const articleId = isArticle && content ? content._id : undefined;
    const itemTitle =
      content && "title" in content && content.title ? content.title : "Saved Learning Log";

    setGenCardsState({
      open: true,
      item: savedItem,
      title: itemTitle,
      isArticle,
      articleId,
      generating: true,
      error: "",
      cards: [],
      saving: false,
      saved: false
    });

    try {
      const ctx = await resolveSavedAiContext(savedItem);
      const aiRes = await generateLearningResponse({
        action: "generate-flashcards",
        article: ctx.aiArticle,
        allowFallback: true
      }).unwrap();
      const parsed = parseFlashcards(aiRes.response);
      if (!parsed.length) {
        throw new Error("AI did not return valid Q&A flashcards. Please try regenerating.");
      }
      setGenCardsState((current) => ({
        ...current,
        generating: false,
        cards: parsed,
        articleId: ctx.articleId
      }));
    } catch (error) {
      setGenCardsState((current) => ({
        ...current,
        generating: false,
        error: getErrorMessage(error, "Could not generate flashcards right now.")
      }));
    }
  };

  const handleSaveGeneratedFlashcards = async (cards: Flashcard[]) => {
    if (!cards.length) return;
    setGenCardsState((current) => ({ ...current, saving: true }));
    try {
      if (genCardsState.isArticle && genCardsState.articleId) {
        await saveFlashcardSet({
          articleId: genCardsState.articleId,
          articleTitle: genCardsState.title,
          cards
        }).unwrap();
      } else {
        await Promise.all(
          cards.map((card) =>
            createFlashcard({
              front: card.question,
              back: card.answer,
              sourceText: genCardsState.title
            }).unwrap()
          )
        );
      }
      setGenCardsState((current) => ({ ...current, saving: false, saved: true, cards }));
      dispatch(pushToast({ title: "Flashcards saved to Library", tone: "success" }));
    } catch (error) {
      setGenCardsState((current) => ({ ...current, saving: false }));
      dispatch(pushToast({ title: getErrorMessage(error, "Could not save flashcards"), tone: "error" }));
    }
  };

  const handleDeleteFlashcard = async (card: ReviewFlashcard) => {
    if (!window.confirm("Delete this flashcard?")) return;
    setDeletingFlashcardId(card._id);
    try {
      await deleteFlashcard(card._id).unwrap();
      dispatch(pushToast({ title: "Flashcard deleted", tone: "success" }));
    } catch (error) {
      dispatch(pushToast({ title: getErrorMessage(error, "Could not delete flashcard"), tone: "error" }));
    } finally {
      setDeletingFlashcardId(null);
    }
  };

  const deleteCollectionWithAuth = async (collection: Collection) => {
    if (!user) {
      setAuthPrompt({ open: true, message: "Sign in to organize your knowledge.", action: "collection" });
      return;
    }
    try {
      await deleteCollection(collection._id).unwrap();
      if (activeCollection === collection._id) setActiveCollection("all");
      dispatch(pushToast({ title: "Collection deleted", tone: "success" }));
    } catch (error) {
      dispatch(pushToast({ title: getErrorMessage(error, "Could not delete collection"), tone: "error" }));
    }
  };

  const activeCollectionLabel =
    activeCollection === "all"
      ? "All Saved"
      : activeCollection === "inbox"
        ? "Inbox"
        : collectionNames.get(activeCollection) ?? "Collection";

  return (
    <div className="library-workspace app-fluid-page mx-auto w-full space-y-5">
      {/* Unified Vault Header, Command Bar & Section Navigation */}
      <section className="workspace-hero relative overflow-hidden rounded-2xl px-5 pt-5 pb-3 sm:px-6 sm:pt-6 sm:pb-3.5">
        <div className="relative flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
          <div className="min-w-0">
            <p className="inline-flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-[0.16em] text-content-accent">
              <span className="h-1.5 w-1.5 rounded-full bg-accent" aria-hidden="true" />
              Knowledge Vault
            </p>
            <h1 className="mt-1 text-2xl font-semibold tracking-tight text-content-primary sm:text-3xl">
              Library
            </h1>
            <p className="mt-1 max-w-md text-sm text-content-muted">
              {user
                ? "Triage reads, capture insights, and turn saved ideas into recall."
                : "Organize reading, distill highlights and notes, and build lasting recall."}
            </p>
          </div>

          <div className="flex shrink-0 flex-wrap items-center gap-2 sm:flex-nowrap">
            <Button
              type="button"
              variant="secondary"
              size="sm"
              className="glass-card glass-card-interactive h-9 shrink-0 whitespace-nowrap rounded-xl px-3"
              onClick={openCreateCollectionModal}
            >
              <FolderPlus className="h-3.5 w-3.5 text-content-accent" aria-hidden="true" />
              <span>New collection</span>
            </Button>

            <Button
              type="button"
              variant="secondary"
              size="sm"
              className="glass-card glass-card-interactive h-9 shrink-0 whitespace-nowrap rounded-xl px-3"
              onClick={() => {
                if (!user) {
                  setAuthPrompt({ open: true, message: "Sign in to create flashcards.", action: "study" });
                  return;
                }
                setCardDialog({ open: true, card: null });
              }}
            >
              <Plus className="h-3.5 w-3.5 text-content-accent" aria-hidden="true" />
              <span>New card</span>
            </Button>

            <Button
              type="button"
              size="sm"
              className="h-9 shrink-0 whitespace-nowrap rounded-xl px-3.5"
              onClick={() => navigate("/learn?session=due")}
            >
              <Layers3 className="h-3.5 w-3.5" aria-hidden="true" />
              <span>
                {dueFlashcardsCount > 0 ? `Practice (${dueFlashcardsCount} due)` : "Practice"}
              </span>
            </Button>
          </div>
        </div>

        {/* Search + View Toggle Row */}
        <div className="relative mt-4 flex flex-col gap-2.5 sm:flex-row sm:items-center">
          <search className="relative min-w-0 flex-1">
            <Search
              className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-content-muted"
              aria-hidden="true"
            />
            <input
              type="search"
              aria-label="Search library items, highlights, notes, and flashcards"
              value={query}
              onChange={(event) => setQuery(event.target.value)}
              placeholder="Search articles, highlights, notes, or flashcards..."
              className="glass-field h-11 w-full rounded-xl pl-10 pr-10 text-sm text-content-primary outline-none placeholder:text-content-muted"
            />
            <AnimatePresence>
              {query ? (
                <motion.button
                  type="button"
                  initial={reducedMotion ? { opacity: 0 } : { opacity: 0, scale: 0.85 }}
                  animate={{ opacity: 1, scale: 1 }}
                  exit={reducedMotion ? { opacity: 0 } : { opacity: 0, scale: 0.85 }}
                  transition={{ duration: 0.14 }}
                  onClick={() => setQuery("")}
                  aria-label="Clear search"
                  className="absolute right-2.5 top-1/2 grid h-7 w-7 -translate-y-1/2 place-items-center rounded-lg text-content-muted transition-colors hover:bg-surface-hover hover:text-content-primary"
                >
                  <X className="h-3.5 w-3.5" aria-hidden="true" />
                </motion.button>
              ) : null}
            </AnimatePresence>
          </search>

          {["All", "Articles"].includes(libraryTab) ? (
            <div
              role="group"
              aria-label="Library view mode"
              className="glass-field inline-flex h-11 shrink-0 items-center gap-1 self-start rounded-xl p-1 sm:self-auto"
            >
              {(
                [
                  { id: "list", label: "List", icon: List },
                  { id: "grid", label: "Grid", icon: LayoutGrid }
                ] as const
              ).map((option) => {
                const Icon = option.icon;
                const active = viewMode === option.id;
                return (
                  <button
                    key={option.id}
                    type="button"
                    aria-pressed={active}
                    onClick={() => setViewMode(option.id)}
                    className={cn(
                      "relative isolate inline-flex h-9 items-center gap-1.5 rounded-lg px-3 text-xs font-medium transition-colors duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--focus-ring)]",
                      active ? "text-content-primary" : "text-content-muted hover:text-content-primary"
                    )}
                  >
                    {active ? (
                      <motion.span
                        layoutId={reducedMotion ? undefined : "library-view-mode-pill"}
                        transition={reducedMotion ? { duration: 0 } : MOTION_SPRING.indicator}
                        className="pointer-events-none absolute inset-0 rounded-lg border border-subtle/80 bg-[color-mix(in_srgb,var(--bg-surface)_85%,transparent)] shadow-panel"
                        aria-hidden="true"
                      />
                    ) : null}
                    <Icon className="relative z-10 h-3.5 w-3.5" aria-hidden="true" />
                    <span className="relative z-10">{option.label}</span>
                  </button>
                );
              })}
            </div>
          ) : null}
        </div>

        {/* Full-Width Integrated Tab Navigation Row */}
        <div className="relative mt-4 flex flex-col gap-2 border-t border-subtle/60 pt-2.5 lg:flex-row lg:items-center lg:justify-between">
          <LibraryTabs
            active={libraryTab}
            onChange={setLibraryTab}
            counts={{
              All: saved.length,
              Articles: articleCount,
              Highlights: highlights.length,
              Notes: notes.length,
              Flashcards: totalFlashcards,
              Collections: collections.length
            }}
          />

          <div className="hidden items-center gap-2 text-xs text-content-muted lg:flex">
            {["All", "Articles"].includes(libraryTab) && activeCollection !== "all" ? (
              <div className="inline-flex items-center gap-2 rounded-full border border-accent/30 bg-accent-subtle/60 px-2.5 py-1 text-[11px] font-medium text-content-primary">
                <span>Folder: {activeCollectionLabel}</span>
                <button
                  type="button"
                  onClick={() => setActiveCollection("all")}
                  className="text-content-accent hover:underline"
                >
                  Clear
                </button>
              </div>
            ) : (
              <span className="tabular-nums">
                {saved.length} saved · {totalFlashcards} flashcards
              </span>
            )}
          </div>
        </div>
      </section>

      {authInitialized && !user ? (
        <GuestAccessBanner
          title="Log in to open your personal Library"
          description="Sign in or create an Upwrite account to save articles, organize collections, capture highlights, and keep private study notes."
          actionReason="Sign in to access your saved library, highlights, notes, and collections."
          onOpenAuthPrompt={() =>
            setAuthPrompt({
              open: true,
              message: "Sign in to access your Library.",
              action: "route"
            })
          }
        />
      ) : null}

      {/* Main 2-Column Workspace (Both columns start flush on same baseline) */}
      <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_19rem]">
        <main className="min-w-0 space-y-4">
          {/* Mobile Collection Quick Filter Strip (hidden on lg where sidebar inspector owns collections) */}
          {["All", "Articles"].includes(libraryTab) ? (
            <div className="flex flex-wrap items-center gap-1.5 lg:hidden">
              {collectionNavItems.map((nav) => {
                const selected = activeCollection === nav.value;
                return (
                  <button
                    key={nav.value}
                    type="button"
                    onClick={() => setActiveCollection(nav.value)}
                    className={cn(
                      "inline-flex shrink-0 items-center gap-1.5 rounded-full border px-3 py-1.5 text-xs font-medium transition-colors",
                      selected
                        ? "border-accent/50 bg-accent-subtle text-content-accent"
                        : "glass-card border-subtle/75 text-content-secondary"
                    )}
                  >
                    <span>{nav.label}</span>
                    <span className="tabular-nums opacity-75">{nav.count}</span>
                  </button>
                );
              })}
            </div>
          ) : null}

          {libraryTab === "All" && query.trim() && (filteredHighlights.length || filteredNotes.length) ? (
            <div className="glass-card flex flex-wrap items-center justify-between gap-2 rounded-xl px-4 py-3 text-xs text-content-secondary">
              <span>
                Also found {filteredHighlights.length} {filteredHighlights.length === 1 ? "highlight" : "highlights"} and{" "}
                {filteredNotes.length} {filteredNotes.length === 1 ? "note" : "notes"} matching “{query.trim()}”.
              </span>
              <div className="flex gap-2">
                {filteredHighlights.length ? (
                  <Button size="sm" variant="ghost" onClick={() => setLibraryTab("Highlights")}>
                    View Highlights
                  </Button>
                ) : null}
                {filteredNotes.length ? (
                  <Button size="sm" variant="ghost" onClick={() => setLibraryTab("Notes")}>
                    View Notes
                  </Button>
                ) : null}
              </div>
            </div>
          ) : null}

          {isLoading && ["All", "Articles"].includes(libraryTab) ? (
            <div className={viewMode === "grid" ? "grid gap-4 sm:grid-cols-2" : "grid gap-3"}>
              {[0, 1, 2, 3].map((item) => (
                <div
                  key={item}
                  className="glass-card h-44 animate-pulse rounded-2xl bg-[color-mix(in_srgb,var(--bg-surface-subtle)_60%,transparent)]"
                />
              ))}
            </div>
          ) : null}

          {savedIsError && !isLoading && ["All", "Articles"].includes(libraryTab) ? (
            <ErrorState error={savedError} onRetry={() => void refetchSaved()} />
          ) : null}

          {!isLoading && !savedIsError && !filteredSaved.length && ["All", "Articles"].includes(libraryTab) ? (
            <EmptyState
              title={user ? "Nothing found in this view" : "Build a library from articles you care about"}
              description={
                user
                  ? "Save articles or clear your search and collection filters."
                  : "Browse freely as a guest. When you save your first article, Upwrite will ask you to sign in."
              }
              action={
                <div className="flex flex-wrap justify-center gap-2">
                  {activeCollection !== "all" || query.trim() ? (
                    <Button
                      variant="secondary"
                      onClick={() => {
                        setActiveCollection("all");
                        setQuery("");
                      }}
                    >
                      Reset filters
                    </Button>
                  ) : null}
                  <Button variant="secondary" onClick={() => navigate("/read")}>
                    Find articles
                  </Button>
                </div>
              }
            />
          ) : null}

          <AnimatePresence mode="wait" initial={false}>
            <motion.div
              key={`${libraryTab}:${activeCollection}:${viewMode}`}
              initial={localReveal.initial}
              animate={localReveal.animate}
              exit={reducedMotion ? { opacity: 0 } : { opacity: 0, y: -4 }}
              transition={localReveal.transition}
              className={
                ["All", "Articles"].includes(libraryTab) && viewMode === "grid"
                  ? "grid gap-4 sm:grid-cols-2"
                  : "space-y-4"
              }
            >
              {["All", "Articles"].includes(libraryTab)
                ? filteredSaved.map((savedItem, idx) => {
                    const itemCollectionId = savedItemCollectionId(savedItem);
                    const collectionLabel =
                      typeof savedItem.collection === "object" && savedItem.collection?.name
                        ? savedItem.collection.name
                        : itemCollectionId
                          ? collectionNames.get(itemCollectionId) ?? "Collection"
                          : "Inbox";
                    const articleId =
                      savedItem.contentType === "article" && savedItem.item ? savedItem.item._id : undefined;
                    const progressInfo = articleId ? progressByArticle.get(articleId) : undefined;

                    return (
                      <SavedKnowledgeCard
                        key={savedItem._id}
                        savedItem={savedItem}
                        collectionLabel={collectionLabel}
                        viewMode={viewMode}
                        index={idx}
                        progressPercent={progressInfo?.progressPercent ?? 0}
                        completed={progressInfo?.completed ?? false}
                        highlightsCount={articleId ? highlightsByArticle.get(articleId) ?? 0 : 0}
                        notesCount={articleId ? notesByArticle.get(articleId) ?? 0 : 0}
                        flashcardsCount={articleId ? flashcardsByArticle.get(articleId) ?? 0 : 0}
                        onSummarize={() => void handleSummarizeItem(savedItem)}
                        onGenerateFlashcards={() => void handleGenerateFlashcards(savedItem)}
                        onMove={() => setMovingItem(savedItem)}
                      />
                    );
                  })
                : null}

              {libraryTab === "Flashcards" ? (
                <LibraryFlashcardsTab
                  topics={availableFlashcardTopics}
                  selectedTopic={selectedFlashcardTopic}
                  onSelectTopic={setSelectedFlashcardTopic}
                  sets={filteredFlashcardSets}
                  cards={filteredFlashcards}
                  collectionNames={collectionNames}
                  searchQuery={query}
                  isAuthenticated={Boolean(user)}
                  deletingId={deletingFlashcardId}
                  onClearSearch={() => {
                    setQuery("");
                    setSelectedFlashcardTopic("all");
                  }}
                  onCreateCard={() => {
                    if (!user) {
                      setAuthPrompt({ open: true, message: "Sign in to create flashcards.", action: "study" });
                      return;
                    }
                    setCardDialog({ open: true, card: null });
                  }}
                  onEditCard={(card) => setCardDialog({ open: true, card })}
                  onDeleteCard={handleDeleteFlashcard}
                  onStudySet={(articleId) => navigate(`/learn?session=article&article=${articleId}`)}
                  onStudyDue={() => {
                    const hasDue = filteredFlashcards.some((card) => new Date(card.dueAt).getTime() <= Date.now());
                    const sessionMode = hasDue ? "due" : "practice";
                    navigate(
                      selectedFlashcardTopic === "all"
                        ? `/learn?session=${sessionMode}`
                        : `/learn?session=${sessionMode}&topic=${encodeURIComponent(selectedFlashcardTopic)}`
                    );
                  }}
                  onFindArticles={() => navigate("/read")}
                />
              ) : null}

              {libraryTab === "Highlights" ? (
                <LibraryHighlightsTab
                  highlights={filteredHighlights}
                  loading={highlightsLoading}
                  isAuthenticated={Boolean(user)}
                  searchQuery={query}
                  deletingId={deletingHighlightId}
                  savingNote={createNoteState.isLoading}
                  onClearSearch={() => setQuery("")}
                  onOpenArticle={openArticleReference}
                  onFindArticles={() => navigate("/read")}
                  onDeleteHighlight={handleDeleteHighlight}
                  onCreateNoteForHighlight={handleCreateNoteForHighlight}
                />
              ) : null}

              {libraryTab === "Notes" ? (
                <LibraryNotesTab
                  notes={filteredNotes}
                  loading={notesLoading}
                  isAuthenticated={Boolean(user)}
                  searchQuery={query}
                  savingId={savingNoteId}
                  deletingId={deletingNoteId}
                  onClearSearch={() => setQuery("")}
                  onOpenArticle={openArticleReference}
                  onFindArticles={() => navigate("/read")}
                  onUpdateNote={handleUpdateNote}
                  onDeleteNote={handleDeleteNote}
                />
              ) : null}

              {libraryTab === "Collections" ? (
                <div className="space-y-4">
                  <div className="glass-panel flex flex-wrap items-center justify-between gap-3 rounded-2xl p-4 sm:p-5">
                    <div>
                      <p className="text-sm font-semibold text-content-primary">
                        {collections.length} {collections.length === 1 ? "collection" : "collections"}
                      </p>
                      <p className="mt-0.5 text-xs text-content-muted">
                        Group related articles, highlights, notes, and study decks by topic.
                      </p>
                    </div>
                    <Button size="sm" onClick={openCreateCollectionModal}>
                      <FolderPlus className="h-3.5 w-3.5" aria-hidden="true" />
                      Create collection
                    </Button>
                  </div>

                  {collections.length ? (
                    <div className="grid gap-3 sm:grid-cols-2">
                      {collections.map((collection) => (
                        <CollectionCard
                          key={collection._id}
                          collection={collection}
                          onOpen={() => {
                            setLibraryTab("All");
                            setActiveCollection(collection._id);
                          }}
                          onEdit={startEdit}
                          onDelete={() => void deleteCollectionWithAuth(collection)}
                        />
                      ))}
                    </div>
                  ) : (
                    <EmptyState
                      title="Create your first collection"
                      description="Use collections as knowledge folders for saved articles, notes, highlights, and flashcards."
                      action={
                        <Button variant="secondary" onClick={openCreateCollectionModal}>
                          <FolderPlus className="h-4 w-4" aria-hidden="true" />
                          Create collection
                        </Button>
                      }
                    />
                  )}
                </div>
              ) : null}
            </motion.div>
          </AnimatePresence>
        </main>

        {/* Right Sticky Vault Inspector Rail */}
        <aside className="space-y-4 lg:sticky lg:top-24 lg:self-start">
          {/* Collections Navigator */}
          <section className="glass-panel rounded-2xl p-4">
            <div className="flex items-center justify-between gap-2 px-1">
              <h2 className="text-xs font-semibold uppercase tracking-[0.16em] text-content-muted">
                Collections
              </h2>
              <button
                type="button"
                onClick={openCreateCollectionModal}
                className="inline-flex items-center gap-1 rounded-lg px-2 py-1 text-xs font-medium text-content-accent transition-colors hover:bg-accent-subtle"
              >
                <Plus className="h-3.5 w-3.5" aria-hidden="true" />
                <span>New</span>
              </button>
            </div>

            <nav aria-label="Vault collections" className="mt-2.5 space-y-1">
              {collectionNavItems.map((nav) => {
                const isSelected = activeCollection === nav.value && ["All", "Articles"].includes(libraryTab);
                const col = "collection" in nav ? nav.collection : undefined;
                return (
                  <div key={nav.value} className="group relative flex items-center">
                    <button
                      type="button"
                      onClick={() => {
                        setActiveCollection(nav.value);
                        if (!["All", "Articles"].includes(libraryTab)) {
                          setLibraryTab("All");
                        }
                      }}
                      className={cn(
                        "relative isolate flex w-full items-center justify-between gap-2 rounded-xl px-3 py-2 text-left text-sm transition-colors duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--focus-ring)]",
                        isSelected ? "font-medium text-content-primary" : "text-content-secondary hover:text-content-primary"
                      )}
                    >
                      {isSelected ? (
                        <motion.span
                          layoutId={reducedMotion ? undefined : "vault-collection-nav-pill"}
                          transition={reducedMotion ? { duration: 0 } : MOTION_SPRING.indicator}
                          className="pointer-events-none absolute inset-0 rounded-xl border border-accent/35 bg-accent-subtle/80 shadow-panel"
                          aria-hidden="true"
                        />
                      ) : null}

                      <span className="relative z-10 flex min-w-0 items-center gap-2">
                        {nav.value === "all" ? (
                          <Layers3 className="h-4 w-4 shrink-0 text-content-accent" aria-hidden="true" />
                        ) : nav.value === "inbox" ? (
                          <Inbox className="h-4 w-4 shrink-0 text-content-accent" aria-hidden="true" />
                        ) : col?.isPublic ? (
                          <Unlock className="h-3.5 w-3.5 shrink-0 text-content-accent" aria-hidden="true" />
                        ) : (
                          <Lock className="h-3.5 w-3.5 shrink-0 text-content-muted" aria-hidden="true" />
                        )}
                        <span className="truncate">{nav.label}</span>
                      </span>

                      <span
                        className={cn(
                          "relative z-10 shrink-0 rounded-full px-2 py-0.5 text-[11px] font-medium tabular-nums transition-opacity",
                          col ? "group-hover:opacity-0 group-focus-within:opacity-0" : "",
                          nav.value === "inbox" && inboxCount > 0
                            ? "bg-accent text-content-on-accent"
                            : "text-content-muted"
                        )}
                      >
                        {nav.count}
                      </span>
                    </button>

                    {col ? (
                      <div className="absolute right-1.5 z-20 flex items-center gap-0.5 opacity-0 transition-opacity duration-150 group-hover:opacity-100 group-focus-within:opacity-100">
                        <button
                          type="button"
                          onClick={(event) => {
                            event.stopPropagation();
                            startEdit(col);
                          }}
                          aria-label={`Edit ${col.name}`}
                          className="grid h-7 w-7 place-items-center rounded-lg text-content-muted transition-colors hover:bg-surface-hover hover:text-content-primary"
                        >
                          <Pencil className="h-3.5 w-3.5" aria-hidden="true" />
                        </button>
                        <button
                          type="button"
                          onClick={(event) => {
                            event.stopPropagation();
                            void deleteCollectionWithAuth(col);
                          }}
                          aria-label={`Delete ${col.name}`}
                          className="grid h-7 w-7 place-items-center rounded-lg text-content-muted transition-colors hover:bg-red-500/15 hover:text-red-500"
                        >
                          <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                        </button>
                      </div>
                    ) : null}
                  </div>
                );
              })}
            </nav>
          </section>

          {/* Distilled Knowledge Pulse */}
          <section className="glass-panel space-y-3 rounded-2xl p-4">
            <h2 className="px-1 text-xs font-semibold uppercase tracking-[0.16em] text-content-muted">
              Distilled Knowledge
            </h2>
            <div className="space-y-1.5">
              <button
                type="button"
                onClick={() => setLibraryTab("Highlights")}
                className="glass-field flex w-full items-center justify-between rounded-xl px-3 py-2.5 text-left text-sm transition-colors hover:border-accent/45"
              >
                <span className="inline-flex items-center gap-2.5 text-content-primary">
                  <Highlighter className="h-4 w-4 text-content-accent" aria-hidden="true" />
                  <span>Highlights</span>
                </span>
                <span className="inline-flex items-center gap-1 text-xs font-medium text-content-muted tabular-nums">
                  {highlights.length}
                  <ChevronRight className="h-3.5 w-3.5" aria-hidden="true" />
                </span>
              </button>

              <button
                type="button"
                onClick={() => setLibraryTab("Notes")}
                className="glass-field flex w-full items-center justify-between rounded-xl px-3 py-2.5 text-left text-sm transition-colors hover:border-accent/45"
              >
                <span className="inline-flex items-center gap-2.5 text-content-primary">
                  <FileText className="h-4 w-4 text-content-accent" aria-hidden="true" />
                  <span>Private notes</span>
                </span>
                <span className="inline-flex items-center gap-1 text-xs font-medium text-content-muted tabular-nums">
                  {notes.length}
                  <ChevronRight className="h-3.5 w-3.5" aria-hidden="true" />
                </span>
              </button>

              <button
                type="button"
                onClick={() => setLibraryTab("Flashcards")}
                className="glass-field flex w-full items-center justify-between rounded-xl px-3 py-2.5 text-left text-sm transition-colors hover:border-accent/45"
              >
                <span className="inline-flex items-center gap-2.5 text-content-primary">
                  <Layers3 className="h-4 w-4 text-content-accent" aria-hidden="true" />
                  <span>Flashcards</span>
                </span>
                <span className="inline-flex items-center gap-1 text-xs font-medium text-content-muted tabular-nums">
                  {dueFlashcardsCount ? `${dueFlashcardsCount} due · ${totalFlashcards}` : totalFlashcards}
                  <ChevronRight className="h-3.5 w-3.5" aria-hidden="true" />
                </span>
              </button>
            </div>
          </section>
        </aside>
      </div>

      {/* Create / Edit Collection Glass Modal */}
      <ModalDialog
        open={collectionModalOpen}
        onClose={resetForm}
        eyebrow="Knowledge organizer"
        title={editing ? "Edit collection" : "Create collection"}
        description="Group saved articles, notes, highlights, and flashcards into a dedicated space."
        maxWidthClassName="max-w-md"
        footer={
          <div className="flex justify-end gap-2">
            <Button type="button" variant="ghost" onClick={resetForm}>
              Cancel
            </Button>
            <Button
              type="submit"
              form="library-collection-form"
              loading={createState.isLoading || updateState.isLoading}
              disabled={!name.trim()}
            >
              {editing ? <Pencil className="h-4 w-4" aria-hidden="true" /> : <Folder className="h-4 w-4" aria-hidden="true" />}
              <span>{editing ? "Save changes" : "Create collection"}</span>
            </Button>
          </div>
        }
      >
        <form id="library-collection-form" onSubmit={submit} className="space-y-4">
          <div>
            <label htmlFor="library-collection-name" className="mb-1.5 block text-xs font-medium text-content-secondary">
              Collection name <span className="text-content-accent" aria-hidden="true">*</span>
            </label>
            <input
              id="library-collection-name"
              value={name}
              onChange={(event) => setName(event.target.value)}
              placeholder="e.g. System Design, AI Papers, Career Notes"
              maxLength={80}
              required
              autoFocus
              className="glass-field h-10 w-full rounded-xl px-3 text-sm text-content-primary outline-none placeholder:text-content-muted"
            />
          </div>

          <div>
            <label htmlFor="library-collection-desc" className="mb-1.5 block text-xs font-medium text-content-secondary">
              Description (optional)
            </label>
            <textarea
              id="library-collection-desc"
              value={description}
              onChange={(event) => setDescription(event.target.value)}
              placeholder="What kind of knowledge belongs here?"
              rows={3}
              maxLength={300}
              className="glass-field min-h-20 w-full resize-y rounded-xl px-3 py-2 text-sm leading-6 text-content-primary outline-none placeholder:text-content-muted"
            />
          </div>

          <div className="glass-field flex items-center justify-between gap-3 rounded-xl px-3.5 py-2.5">
            <div>
              <p className="text-sm font-medium text-content-primary">Public collection</p>
              <p className="text-xs text-content-muted">Allow visitors on your profile to browse this folder.</p>
            </div>
            <button
              type="button"
              role="switch"
              aria-checked={isPublic}
              onClick={() => setIsPublic((current) => !current)}
              className={cn(
                "relative inline-flex h-5 w-9 shrink-0 items-center rounded-full border transition-colors duration-150",
                isPublic ? "border-accent bg-accent" : "border-subtle bg-surface-subtle"
              )}
            >
              <motion.span
                layout
                transition={reducedMotion ? { duration: 0 } : MOTION_SPRING.indicator}
                className={cn("block h-3.5 w-3.5 rounded-full bg-white shadow-sm", isPublic ? "ml-4" : "ml-0.5")}
              />
            </button>
          </div>
        </form>
      </ModalDialog>
      <AiDrawer
        open={summaryState.open}
        onClose={() => setSummaryState((current) => ({ ...current, open: false }))}
        title={summaryState.title}
        subtitle={summaryState.subtitle}
        providerLabel={summaryState.providerLabel}
        loading={summaryState.loading}
        response={summaryState.response}
        error={summaryState.error}
        savingNote={createNoteState.isLoading}
        noteSaved={summaryState.noteSaved}
        onRetry={() => {
          if (summaryState.item) void handleSummarizeItem(summaryState.item);
        }}
        onSaveAsNote={summaryState.articleId ? handleSaveSummaryAsNote : undefined}
        onOpenArticle={
          summaryState.slug && summaryState.authorUsername
            ? () => {
                setSummaryState((current) => ({ ...current, open: false }));
                navigate(`/articles/${summaryState.authorUsername}/${summaryState.slug}`);
              }
            : undefined
        }
      />

      <GenerateFlashcardsDialog
        open={genCardsState.open}
        onClose={() => setGenCardsState((current) => ({ ...current, open: false }))}
        title={genCardsState.title}
        isArticle={genCardsState.isArticle}
        existingSetCount={
          genCardsState.articleId
            ? flashcardSets.find((set) => set.articleId === genCardsState.articleId)?.cards.length ?? 0
            : 0
        }
        generating={genCardsState.generating}
        error={genCardsState.error}
        initialCards={genCardsState.cards}
        saving={genCardsState.saving}
        saved={genCardsState.saved}
        onRegenerate={() => {
          if (genCardsState.item) void handleGenerateFlashcards(genCardsState.item);
        }}
        onSaveCards={handleSaveGeneratedFlashcards}
        onPractice={() => {
          const articleId = genCardsState.articleId;
          setGenCardsState((current) => ({ ...current, open: false }));
          navigate(articleId ? `/learn?session=article&article=${articleId}` : "/learn?session=due");
        }}
      />

      <FlashcardFormDialog
        open={cardDialog.open}
        onClose={() => setCardDialog({ open: false, card: null })}
        initialCard={cardDialog.card}
        savedArticles={savedArticles}
      />

      <CollectionPickerDialog
        open={Boolean(movingItem)}
        onClose={() => setMovingItem(null)}
        title="Move to collection"
        description="Choose a knowledge collection or move this item back to your Library inbox."
        rootOptionLabel="Inbox (Unfiled)"
        currentCollectionId={movingItem ? savedItemCollectionId(movingItem) : null}
        submitting={saveContentState.isLoading}
        onSelectCollection={handleMoveToCollection}
      />

      <AuthPrompt
        open={authPrompt.open}
        message={authPrompt.message}
        action={authPrompt.action}
        onClose={() => setAuthPrompt((current) => ({ ...current, open: false }))}
      />
    </div>
  );
}

function CollectionCard({
  collection,
  onOpen,
  onEdit,
  onDelete
}: {
  collection: Collection;
  onOpen?: () => void;
  onEdit: (collection: Collection) => void;
  onDelete: () => void;
}) {
  return (
    <div
      onClick={onOpen}
      role={onOpen ? "button" : undefined}
      tabIndex={onOpen ? 0 : undefined}
      onKeyDown={
        onOpen
          ? (event) => {
              if (event.key === "Enter" || event.key === " ") {
                event.preventDefault();
                onOpen();
              }
            }
          : undefined
      }
      className={cn(
        "glass-card glass-card-interactive rounded-2xl p-4",
        onOpen && "cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--focus-ring)]"
      )}
    >
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <div className="flex items-center gap-2">
            {collection.isPublic ? (
              <Unlock className="h-4 w-4 shrink-0 text-content-accent" aria-hidden="true" />
            ) : (
              <Lock className="h-4 w-4 shrink-0 text-content-muted" aria-hidden="true" />
            )}
            <h3 className="truncate font-medium text-content-primary">{collection.name}</h3>
          </div>
          <p className="mt-2 line-clamp-2 text-sm leading-6 text-content-secondary">
            {collection.description || "A focused folder for saved knowledge."}
          </p>
          <p className="mt-2 text-xs text-content-muted tabular-nums">{collection.itemsCount} saved items</p>
        </div>
        <div className="flex gap-1" onClick={(event) => event.stopPropagation()}>
          <Button variant="ghost" size="icon" onClick={() => onEdit(collection)} aria-label="Edit collection">
            <Pencil className="h-4 w-4" aria-hidden="true" />
          </Button>
          <Button variant="ghost" size="icon" onClick={onDelete} aria-label="Delete collection">
            <Trash2 className="h-4 w-4" aria-hidden="true" />
          </Button>
        </div>
      </div>
    </div>
  );
}
