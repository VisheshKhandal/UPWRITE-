import { Bold, Italic, Link2, List, Save, Send, Trash2 } from "lucide-react";
import { useEffect, useId, useRef, useState } from "react";
import { useAppDispatch } from "../../app/hooks";
import {
  useComposeSupportEmailMutation,
  useDiscardSupportDraftMutation,
  useReplySupportEmailMutation,
  useSaveSupportDraftMutation,
  useSupportSendersQuery,
  useUpdateSupportDraftMutation,
  type OutboundEmailItem,
  type SupportSenderAddress
} from "../../features/admin/communicationsApi";
import { pushToast } from "../../features/ui/uiSlice";
import { getErrorMessage } from "../../utils/errors";

const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

const parseRecipientInput = (value: string): string[] =>
  Array.from(
    new Set(
      value
        .split(/[\s,;]+/)
        .map((item) => item.trim().toLowerCase())
        .filter(Boolean)
    )
  );

const extractPlainTextFromElement = (el: HTMLElement | null): string => {
  if (!el) return "";
  return (el.innerText || el.textContent || "").replace(/\u00a0/g, " ").trim();
};

export interface SupportComposerProps {
  mode: "compose" | "reply";
  initialDraft?: OutboundEmailItem | null;
  defaultFrom?: SupportSenderAddress;
  defaultTo?: string[];
  defaultSubject?: string;
  inboundEmailId?: string;
  conversationId?: string;
  supportTicketId?: string;
  onSent?: (sent: OutboundEmailItem) => void;
  onDiscarded?: () => void;
  onCancel?: () => void;
  onDirtyChange?: (dirty: boolean) => void;
}

export function SupportComposer({
  mode,
  initialDraft,
  defaultFrom = "support@upwrite.dev",
  defaultTo = [],
  defaultSubject = "",
  inboundEmailId,
  conversationId,
  supportTicketId,
  onSent,
  onDiscarded,
  onCancel,
  onDirtyChange
}: SupportComposerProps) {
  const dispatch = useAppDispatch();
  const { data: senderData } = useSupportSendersQuery();
  const [composeEmail, composeState] = useComposeSupportEmailMutation();
  const [replyEmail, replyState] = useReplySupportEmailMutation();
  const [saveDraft, saveState] = useSaveSupportDraftMutation();
  const [updateDraft, updateState] = useUpdateSupportDraftMutation();
  const [discardDraft, discardState] = useDiscardSupportDraftMutation();

  const [draftId, setDraftId] = useState<string | undefined>(initialDraft?._id);
  const [from, setFrom] = useState<SupportSenderAddress>(initialDraft?.fromAddress ?? defaultFrom);
  const [toInput, setToInput] = useState<string>((initialDraft?.to ?? defaultTo).join(", "));
  const [ccInput, setCcInput] = useState<string>((initialDraft?.cc ?? []).join(", "));
  const [bccInput, setBccInput] = useState<string>((initialDraft?.bcc ?? []).join(", "));
  const [showCcBcc, setShowCcBcc] = useState<boolean>(
    Boolean(initialDraft?.cc?.length || initialDraft?.bcc?.length)
  );
  const [subject, setSubject] = useState<string>(initialDraft?.subject ?? defaultSubject);
  const [linkPromptOpen, setLinkPromptOpen] = useState(false);
  const [linkUrl, setLinkUrl] = useState("https://");
  const [confirmDiscard, setConfirmDiscard] = useState(false);
  const [errorMessage, setErrorMessage] = useState("");
  const [dirty, setDirty] = useState(false);

  const editorRef = useRef<HTMLDivElement>(null);
  const fieldId = useId();
  const senders = senderData?.senders ?? [
    { email: "support@upwrite.dev" as const, name: "Upwrite Support", formatted: "Upwrite Support <support@upwrite.dev>", categories: ["support"] },
    { email: "feedback@upwrite.dev" as const, name: "Upwrite Feedback", formatted: "Upwrite Feedback <feedback@upwrite.dev>", categories: ["feedback"] },
    { email: "bugs@upwrite.dev" as const, name: "Upwrite Bugs", formatted: "Upwrite Bugs <bugs@upwrite.dev>", categories: ["bug_reports"] },
    { email: "hello@upwrite.dev" as const, name: "Upwrite", formatted: "Upwrite <hello@upwrite.dev>", categories: ["general_enquiries"] }
  ];

  const isSupportConfigured = senderData ? senderData.isSupportConfigured : true;
  const busy =
    composeState.isLoading ||
    replyState.isLoading ||
    saveState.isLoading ||
    updateState.isLoading ||
    discardState.isLoading;

  useEffect(() => {
    if (editorRef.current) {
      editorRef.current.innerHTML = initialDraft?.sanitizedHtml || "";
    }
  }, [initialDraft?._id, initialDraft?.sanitizedHtml]);

  useEffect(() => {
    onDirtyChange?.(dirty);
  }, [dirty, onDirtyChange]);

  const markDirty = () => {
    if (!dirty) setDirty(true);
    if (errorMessage) setErrorMessage("");
  };

  const applyFormat = (command: "bold" | "italic" | "insertUnorderedList") => {
    editorRef.current?.focus();
    document.execCommand(command, false);
    markDirty();
  };

  const insertSafeLink = () => {
    const trimmed = linkUrl.trim();
    if (!/^https?:\/\//i.test(trimmed) && !/^mailto:/i.test(trimmed)) {
      setErrorMessage("Links must start with https://, http://, or mailto:");
      return;
    }
    editorRef.current?.focus();
    document.execCommand("createLink", false, trimmed);
    setLinkPromptOpen(false);
    setLinkUrl("https://");
    markDirty();
  };

  const validateRecipients = (list: string[], label: string) => {
    for (const addr of list) {
      if (!EMAIL_REGEX.test(addr)) {
        return `Invalid ${label} address: ${addr}`;
      }
    }
    return null;
  };

  const handleSaveDraft = async () => {
    if (busy) return;
    setErrorMessage("");
    const to = parseRecipientInput(toInput);
    const cc = parseRecipientInput(ccInput);
    const bcc = parseRecipientInput(bccInput);
    const htmlBody = editorRef.current?.innerHTML ?? "";
    const textBody = extractPlainTextFromElement(editorRef.current);

    try {
      const payload = {
        from,
        to,
        cc,
        bcc,
        subject: subject.trim(),
        htmlBody,
        textBody,
        conversationId,
        supportTicketId,
        replyToInboundEmailId: inboundEmailId
      };
      const saved = draftId
        ? await updateDraft({ ...payload, draftId }).unwrap()
        : await saveDraft(payload).unwrap();
      setDraftId(saved._id);
      setDirty(false);
      dispatch(pushToast({ title: "Draft saved", tone: "success" }));
    } catch (err) {
      setErrorMessage(getErrorMessage(err, "Could not save draft."));
    }
  };

  const handleDiscard = async () => {
    if (busy) return;
    if (draftId) {
      try {
        await discardDraft(draftId).unwrap();
        dispatch(pushToast({ title: "Draft discarded", tone: "success" }));
      } catch (err) {
        setErrorMessage(getErrorMessage(err, "Could not discard draft."));
        return;
      }
    }
    if (editorRef.current) editorRef.current.innerHTML = "";
    setDraftId(undefined);
    setDirty(false);
    setConfirmDiscard(false);
    onDiscarded?.();
  };

  const handleSend = async (event: React.FormEvent) => {
    event.preventDefault();
    if (busy) return;
    setErrorMessage("");

    const to = parseRecipientInput(toInput);
    const cc = parseRecipientInput(ccInput);
    const bcc = parseRecipientInput(bccInput);
    if (!to.length) {
      setErrorMessage("Enter at least one recipient email address.");
      return;
    }
    const invalidErr =
      validateRecipients(to, "recipient") ||
      validateRecipients(cc, "CC") ||
      validateRecipients(bcc, "BCC");
    if (invalidErr) {
      setErrorMessage(invalidErr);
      return;
    }

    const cleanSubject = subject.trim();
    if (mode === "compose" && !cleanSubject) {
      setErrorMessage("Subject is required.");
      return;
    }

    const htmlBody = editorRef.current?.innerHTML ?? "";
    const textBody = extractPlainTextFromElement(editorRef.current);
    if (!textBody) {
      setErrorMessage("Write a message before sending.");
      return;
    }

    try {
      const sent =
        mode === "reply"
          ? await replyEmail({
              from,
              to,
              cc,
              bcc,
              subject: cleanSubject || undefined,
              htmlBody,
              textBody,
              draftId,
              inboundEmailId,
              conversationId,
              supportTicketId
            }).unwrap()
          : await composeEmail({
              from,
              to,
              cc,
              bcc,
              subject: cleanSubject,
              htmlBody,
              textBody,
              draftId,
              conversationId,
              supportTicketId,
              replyToInboundEmailId: inboundEmailId
            }).unwrap();

      if (editorRef.current) editorRef.current.innerHTML = "";
      setDraftId(undefined);
      setDirty(false);
      dispatch(pushToast({ title: "Email submitted to Resend", tone: "success" }));
      onSent?.(sent);
    } catch (err) {
      setErrorMessage(getErrorMessage(err, "Failed to send email."));
    }
  };

  return (
    <form className="studio-composer" onSubmit={(e) => void handleSend(e)} noValidate>
      {!isSupportConfigured && (
        <p className="studio-inline-notice" role="status">
          Support sending is disabled locally because <code>SUPPORT_EMAIL_RESEND_API_KEY</code> is not configured. You can still save drafts.
        </p>
      )}

      <div className="studio-composer-grid">
        <div className="studio-composer-field">
          <label htmlFor={`${fieldId}-from`}>From</label>
          <select
            id={`${fieldId}-from`}
            value={from}
            disabled={busy}
            onChange={(e) => {
              setFrom(e.target.value as SupportSenderAddress);
              markDirty();
            }}
          >
            {senders.map((sender) => (
              <option key={sender.email} value={sender.email}>
                {sender.formatted}
              </option>
            ))}
          </select>
        </div>

        <div className="studio-composer-field">
          <div className="studio-composer-label-row">
            <label htmlFor={`${fieldId}-to`}>To</label>
            <button
              type="button"
              className="studio-text-link studio-composer-cc-toggle"
              onClick={() => setShowCcBcc((prev) => !prev)}
            >
              {showCcBcc ? "Hide CC/BCC" : "Add CC/BCC"}
            </button>
          </div>
          <input
            id={`${fieldId}-to`}
            type="text"
            inputMode="email"
            placeholder="reader@example.com"
            value={toInput}
            disabled={busy}
            onChange={(e) => {
              setToInput(e.target.value);
              markDirty();
            }}
          />
        </div>

        {showCcBcc && (
          <>
            <div className="studio-composer-field">
              <label htmlFor={`${fieldId}-cc`}>CC</label>
              <input
                id={`${fieldId}-cc`}
                type="text"
                inputMode="email"
                placeholder="Optional CC addresses"
                value={ccInput}
                disabled={busy}
                onChange={(e) => {
                  setCcInput(e.target.value);
                  markDirty();
                }}
              />
            </div>
            <div className="studio-composer-field">
              <label htmlFor={`${fieldId}-bcc`}>BCC</label>
              <input
                id={`${fieldId}-bcc`}
                type="text"
                inputMode="email"
                placeholder="Optional BCC addresses"
                value={bccInput}
                disabled={busy}
                onChange={(e) => {
                  setBccInput(e.target.value);
                  markDirty();
                }}
              />
            </div>
          </>
        )}

        <div className="studio-composer-field">
          <label htmlFor={`${fieldId}-subject`}>Subject</label>
          <input
            id={`${fieldId}-subject`}
            type="text"
            placeholder={mode === "reply" ? "Re: ..." : "Subject"}
            value={subject}
            disabled={busy}
            onChange={(e) => {
              setSubject(e.target.value);
              markDirty();
            }}
          />
        </div>
      </div>

      <div className="studio-composer-editor-wrap">
        <div className="studio-composer-toolbar" role="toolbar" aria-label="Formatting">
          <button type="button" className="studio-icon-button" title="Bold" aria-label="Bold" disabled={busy} onClick={() => applyFormat("bold")}>
            <Bold size={15} aria-hidden="true" />
          </button>
          <button type="button" className="studio-icon-button" title="Italic" aria-label="Italic" disabled={busy} onClick={() => applyFormat("italic")}>
            <Italic size={15} aria-hidden="true" />
          </button>
          <button type="button" className="studio-icon-button" title="Bullet list" aria-label="Bullet list" disabled={busy} onClick={() => applyFormat("insertUnorderedList")}>
            <List size={15} aria-hidden="true" />
          </button>
          <button
            type="button"
            className="studio-icon-button"
            title="Insert link"
            aria-label="Insert link"
            aria-expanded={linkPromptOpen}
            disabled={busy}
            onClick={() => setLinkPromptOpen((prev) => !prev)}
          >
            <Link2 size={15} aria-hidden="true" />
          </button>
        </div>

        {linkPromptOpen && (
          <div className="studio-composer-link-bar">
            <input
              type="url"
              aria-label="Link URL"
              value={linkUrl}
              onChange={(e) => setLinkUrl(e.target.value)}
              placeholder="https://upwrite.dev/..."
            />
            <button type="button" className="studio-button" onClick={insertSafeLink}>
              Insert
            </button>
            <button type="button" className="studio-button" onClick={() => setLinkPromptOpen(false)}>
              Cancel
            </button>
          </div>
        )}

        <div
          ref={editorRef}
          className="studio-composer-editor"
          contentEditable={!busy}
          role="textbox"
          aria-multiline="true"
          aria-label="Email message body"
          data-placeholder={mode === "reply" ? "Write your reply..." : "Write your message..."}
          onInput={markDirty}
        />
      </div>

      {errorMessage && (
        <p className="studio-composer-error" role="alert">
          {errorMessage}
        </p>
      )}

      <div className="studio-composer-actions">
        <div className="studio-composer-actions-left">
          <button type="button" className="studio-button" disabled={busy} onClick={() => void handleSaveDraft()}>
            <Save size={15} aria-hidden="true" /> {saveState.isLoading || updateState.isLoading ? "Saving..." : "Save draft"}
          </button>
          {!confirmDiscard ? (
            <button
              type="button"
              className="studio-button"
              disabled={busy || (!dirty && !draftId)}
              onClick={() => setConfirmDiscard(true)}
            >
              <Trash2 size={15} aria-hidden="true" /> Discard
            </button>
          ) : (
            <span className="studio-discard-confirm" role="group" aria-label="Confirm discard draft">
              <button type="button" className="studio-button studio-button-danger" disabled={busy} onClick={() => void handleDiscard()}>
                Confirm discard
              </button>
              <button type="button" className="studio-button" disabled={busy} onClick={() => setConfirmDiscard(false)}>
                Keep
              </button>
            </span>
          )}
        </div>

        <div className="studio-composer-actions-right">
          {onCancel && (
            <button type="button" className="studio-button" disabled={busy} onClick={onCancel}>
              Cancel
            </button>
          )}
          <button
            type="submit"
            className="studio-button studio-button-primary"
            disabled={busy || !isSupportConfigured}
          >
            <Send size={15} aria-hidden="true" /> {composeState.isLoading || replyState.isLoading ? "Sending..." : mode === "reply" ? "Send reply" : "Send email"}
          </button>
        </div>
      </div>
    </form>
  );
}
