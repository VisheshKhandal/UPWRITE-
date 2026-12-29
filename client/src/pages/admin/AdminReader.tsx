import { skipToken } from "@reduxjs/toolkit/query";
import { Archive, ArchiveRestore, ArrowLeft, ChevronDown, ChevronUp, CircleAlert, Copy, Inbox, Mail, MailOpen, Paperclip } from "lucide-react";
import { useEffect, useRef } from "react";
import { Link, useNavigate } from "react-router-dom";
import { useAppDispatch } from "../../app/hooks";
import { useSetStudioArchivedMutation, useSetStudioReadMutation, useStudioMessageQuery } from "../../features/admin/adminApi";
import { useConversationByInboundQuery } from "../../features/admin/communicationsApi";
import { pushToast } from "../../features/ui/uiSlice";
import { categoryLabel, formatReceived, suggestSenderForCategory } from "./studioNavigation";
import { ConversationThread } from "./ConversationThread";
import { StudioIconButton, StudioReveal, StudioSkeleton, StudioState } from "./StudioUi";
import { ReaderTicketAction } from "./ReaderTicketAction";

type Props = {
  id?: string;
  previous?: () => void;
  next?: () => void;
  backTo: string;
  useHistoryBack: boolean;
};

const formatSize = (size: number) => {
  if (size < 1024) return `${size} B`;
  if (size < 1024 ** 2) return `${(size / 1024).toLocaleString(undefined, { maximumFractionDigits: 1 })} KB`;
  return `${(size / 1024 ** 2).toLocaleString(undefined, { maximumFractionDigits: 1 })} MB`;
};

export default function AdminReader({ id, previous, next, backTo, useHistoryBack }: Props) {
  const validId = id && /^[a-f\d]{24}$/i.test(id);
  const { currentData: mail, isError, error, isLoading, refetch } = useStudioMessageQuery(id && validId ? id : skipToken);
  const conversation = useConversationByInboundQuery(id && validId ? id : skipToken);
  const [setRead, readState] = useSetStudioReadMutation();
  const [setArchived, archiveState] = useSetStudioArchivedMutation();
  const dispatch = useAppDispatch();
  const navigate = useNavigate();
  const panel = useRef<HTMLDivElement>(null);
  const busy = readState.isLoading || archiveState.isLoading;

  useEffect(() => {
    if (!id || !panel.current) return;
    panel.current.scrollTop = 0;
    if (window.matchMedia("(max-width: 959px)").matches) panel.current.focus({ preventScroll: true });
  }, [id]);

  const changeRead = async () => {
    if (!mail || busy) return;
    const isRead = !mail.isRead;
    try {
      await setRead({ id: mail._id, isRead }).unwrap();
      dispatch(pushToast({ title: isRead ? "Marked as read" : "Marked as unread", tone: "success" }));
    } catch {
      dispatch(pushToast({ title: "Could not update read status", tone: "error" }));
    } finally {
      readState.reset();
    }
  };

  const changeArchive = async () => {
    if (!mail || busy) return;
    const isArchived = !mail.isArchived;
    try {
      await setArchived({ id: mail._id, isArchived }).unwrap();
      dispatch(pushToast({ title: isArchived ? "Message archived" : "Message restored", tone: "success" }));
    } catch {
      dispatch(pushToast({ title: "Could not update the archive", tone: "error" }));
    } finally {
      archiveState.reset();
    }
  };

  const copySender = async () => {
    if (!mail) return;
    try {
      await navigator.clipboard.writeText(mail.fromEmail);
      dispatch(pushToast({ title: "Sender address copied", tone: "success" }));
    } catch {
      dispatch(pushToast({ title: "Could not copy the sender address", tone: "error" }));
    }
  };

  return (
    <section className="studio-reader" aria-label="Message reader">
      <div className="studio-reader-toolbar">
        <Link
          to={backTo}
          replace
          className="studio-reader-back studio-text-link"
          onClick={(event) => {
            if (!useHistoryBack || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
            event.preventDefault();
            navigate(-1);
          }}
        ><ArrowLeft size={17} aria-hidden="true" /> Back to list</Link>
        <div className="studio-reader-actions">
          {mail && (
            <>
              <StudioIconButton icon={mail.isRead ? Mail : MailOpen} label={mail.isRead ? "Mark as unread" : "Mark as read"} disabled={busy} onClick={() => void changeRead()} />
              <StudioIconButton icon={mail.isArchived ? ArchiveRestore : Archive} label={mail.isArchived ? "Restore message" : "Archive message"} disabled={busy} onClick={() => void changeArchive()} />
            </>
          )}
        </div>
        <div className="studio-reader-step" aria-label="Message navigation">
          <StudioIconButton icon={ChevronUp} label="Previous message" disabled={!previous || busy} onClick={previous} />
          <StudioIconButton icon={ChevronDown} label="Next message" disabled={!next || busy} onClick={next} />
        </div>
      </div>
      <div className="studio-reader-scroll" ref={panel} tabIndex={-1} aria-label="Message content">
        {!id ? (
          <StudioState icon={Inbox} title="Select a message">Open a message from the list to read it here.</StudioState>
        ) : !validId || (error && "status" in error && error.status === 404) ? (
          <StudioState icon={Inbox} title="Message unavailable">This message could not be found.</StudioState>
        ) : !mail && isError ? (
          <StudioState icon={CircleAlert} title="Message could not load" retry={refetch} />
        ) : !mail || isLoading ? (
          <StudioSkeleton label="Loading message" rows={3} />
        ) : (
          <StudioReveal key={mail._id} className="studio-letter">
            {isError && <p className="studio-inline-notice" role="status">Message could not refresh. <button type="button" onClick={refetch}>Try again</button></p>}
            <div className="studio-letter-status">
              <span className="studio-category-label">{categoryLabel(mail.category)}</span>
              <span className={mail.isRead ? "studio-muted" : "studio-count-accent"}>{mail.isRead ? "Read" : "Unread"}</span>
              {mail.isArchived && <span className="studio-muted"><Archive size={13} aria-hidden="true" /> Archived</span>}
            </div>
            <h2 dir="auto">{mail.subject || "(No subject)"}</h2>
            <ReaderTicketAction id={mail._id} category={mail.category} />
            <dl className="studio-letter-meta">
              <div>
                <dt>From</dt>
                <dd>
                  <span className="studio-letter-sender">
                    {mail.fromName && <strong dir="auto">{mail.fromName}</strong>}
                    <bdi>{mail.fromEmail}</bdi>
                  </span>
                  <StudioIconButton icon={Copy} label="Copy sender email" onClick={() => void copySender()} />
                </dd>
              </div>
              <div><dt>To</dt><dd dir="auto">{(mail.to?.length ? mail.to : mail.receivedFor)?.join(", ") || "Recipient unavailable"}</dd></div>
              <div><dt>Received</dt><dd><time dateTime={mail.receivedAt}>{formatReceived(mail.receivedAt, true)}</time></dd></div>
            </dl>
            <div className="studio-letter-body" dir="auto">{mail.textBody || "No plain-text content is available for this message."}</div>
            {Boolean(mail.attachments?.length) && (
              <section className="studio-attachments" aria-label="Attachments">
                <h3><Paperclip size={16} aria-hidden="true" /> Attachments <span className="studio-muted">({mail.attachments.length})</span></h3>
                <ul>
                  {mail.attachments.map((attachment, index) => (
                    <li key={index}>
                      <strong dir="auto">{attachment.safeFilename || "Attachment"}</strong>
                      <span>{attachment.contentType}{attachment.size != null && ` · ${formatSize(attachment.size)}`}</span>
                    </li>
                  ))}
                </ul>
              </section>
            )}
            <ConversationThread
              detail={
                conversation.currentData ?? {
                  conversation: null,
                  ticket: null,
                  messages: [],
                  pagination: { page: 1, limit: 50, total: 0, totalPages: 1 }
                }
              }
              defaultFrom={suggestSenderForCategory(mail.category, mail.to)}
              defaultTo={[mail.fromEmail]}
              defaultSubject={/^re\s*:/i.test(mail.subject) ? mail.subject : `Re: ${mail.subject || "Support"}`}
              inboundEmailId={mail._id}
              onReplySent={() => void conversation.refetch()}
            />
          </StudioReveal>
        )}
      </div>
    </section>
  );
}
