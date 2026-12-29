import { ArrowDownLeft, ArrowUpRight, Copy, Paperclip, RefreshCw, Reply } from "lucide-react";
import { useState } from "react";
import { Link } from "react-router-dom";
import { useAppDispatch } from "../../app/hooks";
import {
  useRetryOutboundEmailMutation,
  type ConversationDetail,
  type ConversationMessage,
  type SupportSenderAddress
} from "../../features/admin/communicationsApi";
import { pushToast } from "../../features/ui/uiSlice";
import { getErrorMessage } from "../../utils/errors";
import { deliveryStatusLabels, formatReceived } from "./studioNavigation";
import { StudioIconButton } from "./StudioUi";
import { SupportComposer } from "./SupportComposer";

interface ConversationThreadProps {
  detail: ConversationDetail;
  defaultFrom: SupportSenderAddress;
  defaultTo: string[];
  defaultSubject: string;
  inboundEmailId?: string;
  supportTicketId?: string;
  onReplySent?: () => void;
}

function ConversationMessageCard({
  message,
  defaultExpanded,
  onRetry,
  retrying
}: {
  message: ConversationMessage;
  defaultExpanded: boolean;
  onRetry: (id: string) => void;
  retrying: boolean;
}) {
  const [expanded, setExpanded] = useState(defaultExpanded);
  const dispatch = useAppDispatch();

  const copyAddress = async (address: string) => {
    try {
      await navigator.clipboard.writeText(address);
      dispatch(pushToast({ title: "Email address copied", tone: "success" }));
    } catch {
      dispatch(pushToast({ title: "Could not copy email address", tone: "error" }));
    }
  };

  const canRetry =
    message.direction === "outbound" &&
    (message.deliveryStatus === "failed" || message.deliveryStatus === "uncertain_delivery");

  return (
    <li className={`studio-thread-card studio-thread-${message.direction}`}>
      <details open={expanded} onToggle={(e) => setExpanded(e.currentTarget.open)}>
        <summary className="studio-thread-summary">
          <span className="studio-thread-dir" aria-hidden="true">
            {message.direction === "outbound" ? <ArrowUpRight size={15} /> : <ArrowDownLeft size={15} />}
          </span>
          <div className="studio-thread-head">
            <div className="studio-thread-who">
              <strong dir="auto">{message.fromName || message.fromEmail}</strong>
              <span className="studio-muted">{message.direction === "outbound" ? "Sent" : "Received"}</span>
              {message.deliveryStatus && (
                <span className={`studio-delivery-badge studio-delivery-${message.deliveryStatus}`}>
                  {deliveryStatusLabels[message.deliveryStatus] ?? message.deliveryStatus}
                </span>
              )}
            </div>
            {!expanded && message.snippet && (
              <p className="studio-thread-snippet" dir="auto">{message.snippet}</p>
            )}
          </div>
          <time dateTime={message.timestamp}>{formatReceived(message.timestamp)}</time>
        </summary>

        <div className="studio-thread-body">
          <dl className="studio-thread-meta">
            <div>
              <dt>From</dt>
              <dd>
                <span>{message.fromName ? `${message.fromName} <${message.fromEmail}>` : message.fromEmail}</span>
                <StudioIconButton icon={Copy} label="Copy email address" onClick={() => void copyAddress(message.fromEmail)} />
              </dd>
            </div>
            <div>
              <dt>To</dt>
              <dd>{message.to.join(", ") || "—"}</dd>
            </div>
            {message.cc.length > 0 && (
              <div>
                <dt>CC</dt>
                <dd>{message.cc.join(", ")}</dd>
              </div>
            )}
            <div>
              <dt>Time</dt>
              <dd>{formatReceived(message.timestamp, true)}</dd>
            </div>
          </dl>

          {message.failureReason && (
            <p className="studio-composer-error" role="status">
              Delivery issue: {message.failureReason}
            </p>
          )}

          <div className="studio-letter-body" dir="auto">
            {message.textBody || "No plain-text content is available for this message."}
          </div>

          {message.attachments.length > 0 && (
            <div className="studio-attachments">
              <h4><Paperclip size={14} aria-hidden="true" /> Attachments ({message.attachments.length})</h4>
              <ul>
                {message.attachments.map((att, idx) => (
                  <li key={idx}>
                    <strong>{att.safeFilename}</strong>
                    <span>{att.contentType}</span>
                  </li>
                ))}
              </ul>
            </div>
          )}

          {canRetry && (
            <div className="studio-thread-retry">
              <button type="button" className="studio-button" disabled={retrying} onClick={() => onRetry(message._id)}>
                <RefreshCw size={14} aria-hidden="true" /> {retrying ? "Retrying..." : "Retry send"}
              </button>
            </div>
          )}
        </div>
      </details>
    </li>
  );
}

export function ConversationThread({
  detail,
  defaultFrom,
  defaultTo,
  defaultSubject,
  inboundEmailId,
  supportTicketId,
  onReplySent
}: ConversationThreadProps) {
  const [replyOpen, setReplyOpen] = useState(false);
  const [retryOutbound, retryState] = useRetryOutboundEmailMutation();
  const dispatch = useAppDispatch();

  const handleRetry = async (id: string) => {
    try {
      await retryOutbound(id).unwrap();
      dispatch(pushToast({ title: "Email resubmitted to Resend", tone: "success" }));
    } catch (err) {
      dispatch(pushToast({ title: getErrorMessage(err, "Retry failed"), tone: "error" }));
    }
  };

  return (
    <section className="studio-conversation-section" aria-label="Email conversation">
      <div className="studio-conversation-header">
        <div>
          <h3>Conversation history</h3>
          {detail.ticket && (
            <p className="studio-muted">
              Linked ticket:{" "}
              <Link className="studio-text-link" to={`/admin/tickets/view/${detail.ticket._id}`}>
                {detail.ticket.reference}
              </Link>
            </p>
          )}
        </div>
        <button
          type="button"
          className="studio-button studio-button-primary"
          onClick={() => setReplyOpen((prev) => !prev)}
          aria-expanded={replyOpen}
        >
          <Reply size={15} aria-hidden="true" /> {replyOpen ? "Close reply" : "Reply"}
        </button>
      </div>

      {replyOpen && (
        <div className="studio-reply-box">
          <SupportComposer
            mode="reply"
            defaultFrom={defaultFrom}
            defaultTo={defaultTo}
            defaultSubject={defaultSubject}
            inboundEmailId={inboundEmailId}
            conversationId={detail.conversation?._id}
            supportTicketId={supportTicketId ?? detail.ticket?._id}
            onSent={() => {
              setReplyOpen(false);
              onReplySent?.();
            }}
            onCancel={() => setReplyOpen(false)}
          />
        </div>
      )}

      {detail.messages.length > 0 && (
        <ul className="studio-thread-list">
          {detail.messages.map((msg, idx) => (
            <ConversationMessageCard
              key={msg._id}
              message={msg}
              defaultExpanded={idx === detail.messages.length - 1}
              retrying={retryState.isLoading}
              onRetry={(id) => void handleRetry(id)}
            />
          ))}
        </ul>
      )}
    </section>
  );
}
