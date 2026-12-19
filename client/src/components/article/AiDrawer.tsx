import { useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import { BookOpen, BookmarkPlus, Check, Copy, RefreshCcw } from "lucide-react";
import ReactMarkdown from "react-markdown";
import remarkGfm from "remark-gfm";
import { ModalDialog } from "../../motion/overlays";
import { MOTION_EASE, useReducedMotionPreference } from "../../motion/system";
import { AiSynthesisStage } from "../ai/AiSynthesisStage";
import { Button } from "../ui/Button";

interface AiDrawerProps {
  open: boolean;
  title?: string;
  subtitle?: string;
  providerLabel?: string;
  response?: string;
  loading?: boolean;
  error?: string;
  savingNote?: boolean;
  noteSaved?: boolean;
  onRetry?: () => void;
  onSaveAsNote?: () => Promise<void> | void;
  onOpenArticle?: () => void;
  onClose: () => void;
}

export function AiDrawer({
  open,
  title = "AI Summary",
  subtitle,
  providerLabel,
  response,
  loading,
  error,
  savingNote = false,
  noteSaved = false,
  onRetry,
  onSaveAsNote,
  onOpenArticle,
  onClose
}: AiDrawerProps) {
  const reducedMotion = useReducedMotionPreference();
  const [copied, setCopied] = useState(false);

  const handleCopy = async () => {
    if (!response) return;
    try {
      await navigator.clipboard.writeText(response);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1800);
    } catch {
      // Ignore clipboard failures
    }
  };

  const footer =
    !loading && response ? (
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap gap-2">
          <Button size="sm" variant="secondary" onClick={() => void handleCopy()}>
            {copied ? <Check className="h-3.5 w-3.5 text-content-accent" aria-hidden="true" /> : <Copy className="h-3.5 w-3.5" aria-hidden="true" />}
            {copied ? "Copied" : "Copy summary"}
          </Button>
          {onSaveAsNote ? (
            <Button size="sm" variant="secondary" loading={savingNote} disabled={noteSaved} onClick={() => void onSaveAsNote()}>
              <BookmarkPlus className="h-3.5 w-3.5" aria-hidden="true" />
              {noteSaved ? "Saved to Notes" : "Save as private note"}
            </Button>
          ) : null}
        </div>
        {onOpenArticle ? (
          <Button size="sm" variant="ghost" onClick={onOpenArticle}>
            <BookOpen className="h-3.5 w-3.5" aria-hidden="true" />
            Open full article
          </Button>
        ) : null}
      </div>
    ) : undefined;

  return (
    <ModalDialog
      open={open}
      onClose={onClose}
      eyebrow={providerLabel || "AI learning assistant"}
      title={title}
      description={subtitle}
      maxWidthClassName="max-w-2xl"
      footer={footer}
    >
      <AnimatePresence mode="wait" initial={false}>
        {loading ? (
          <motion.div
            key="ai-summary-loading"
            initial={reducedMotion ? { opacity: 0 } : { opacity: 0, y: 6 }}
            animate={{ opacity: 1, y: 0 }}
            exit={reducedMotion ? { opacity: 0 } : { opacity: 0, y: -6 }}
            transition={{ duration: 0.18, ease: MOTION_EASE.out }}
          >
            <AiSynthesisStage mode="summary" subjectTitle={subtitle || title} />
          </motion.div>
        ) : error ? (
          <motion.div
            key="ai-summary-error"
            initial={reducedMotion ? { opacity: 0 } : { opacity: 0, y: 6 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.18, ease: MOTION_EASE.out }}
            className="rounded-xl border border-red-200/80 bg-red-50/70 p-4 text-sm text-red-700 dark:border-red-900/60 dark:bg-red-950/30 dark:text-red-300"
          >
            <p>{error}</p>
            {onRetry ? (
              <Button size="sm" variant="secondary" className="mt-3" onClick={onRetry}>
                <RefreshCcw className="h-3.5 w-3.5" aria-hidden="true" />
                Retry summary
              </Button>
            ) : null}
          </motion.div>
        ) : response ? (
          <motion.div
            key="ai-summary-ready"
            initial={reducedMotion ? { opacity: 0 } : { opacity: 0, y: 8 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.22, ease: MOTION_EASE.out }}
            className="glass-card rounded-2xl p-4 sm:p-5"
          >
            <div className="reading-prose prose prose-sm max-w-none text-content-primary dark:prose-invert [&>*:first-child]:mt-0 [&>*:last-child]:mb-0">
              <ReactMarkdown remarkPlugins={[remarkGfm]}>{response}</ReactMarkdown>
            </div>
          </motion.div>
        ) : (
          <p key="ai-summary-empty" className="text-sm text-content-muted">
            Choose an article or post to generate an AI summary.
          </p>
        )}
      </AnimatePresence>
    </ModalDialog>
  );
}
