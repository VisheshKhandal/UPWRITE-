import { skipToken } from "@reduxjs/toolkit/query";
import { ArrowUpRight, CircleAlert, Link2, Mail } from "lucide-react";
import { useState, type ReactNode } from "react";
import { Link } from "react-router-dom";
import { useStudioMessageQuery } from "../../features/admin/adminApi";
import { useConversationByTicketQuery } from "../../features/admin/communicationsApi";
import { useTicketConversationQuery, type TicketConversation, type TicketDetail } from "../../features/admin/ticketApi";
import { formatReceived, suggestSenderForCategory } from "./studioNavigation";
import { ConversationThread } from "./ConversationThread";
import { StudioSkeleton, StudioState } from "./StudioUi";

function ThreadMessage({ item, original, footer }: {
  item: TicketConversation["messages"][number];
  original?: boolean;
  footer?: ReactNode;
}) {
  const [expanded, setExpanded] = useState(false);
  const message = useStudioMessageQuery(expanded ? item._id : skipToken);
  return (
    <li className="ticket-thread-message">
      <details onToggle={(event) => setExpanded(event.currentTarget.open)}>
        <summary>
          <span className="studio-sender-tile" aria-hidden="true"><Mail size={15} /></span>
          <span className="ticket-thread-subject">
            <strong dir="auto">{item.subject || "(No subject)"}</strong>
            <span dir="auto">{item.fromName || item.fromEmail}{original ? " · Original email" : ""}</span>
          </span>
          <time dateTime={item.receivedAt}>{formatReceived(item.receivedAt)}</time>
        </summary>
        <div className="ticket-thread-content">
          {message.isError && !message.currentData ? (
            <p role="status" className="studio-inline-notice">Email could not load. <button type="button" onClick={message.refetch}>Try again</button></p>
          ) : !message.currentData ? (
            <StudioSkeleton label="Loading email text" rows={2} />
          ) : (
            <div className="studio-letter-body" dir="auto">{message.currentData.textBody || "No plain-text content is available."}</div>
          )}
          <Link className="studio-text-link" to={`/admin/inbox/${item._id}`}>Open in inbox <ArrowUpRight size={14} aria-hidden="true" /></Link>
        </div>
      </details>
      {footer && <div className="ticket-thread-action">{footer}</div>}
    </li>
  );
}

export function TicketConversationPanel({ ticket, busy, onLink }: {
  ticket: TicketDetail;
  busy: boolean;
  onLink: (emailId: string) => void;
}) {
  const conversation = useTicketConversationQuery(ticket._id);
  const twoWayConversation = useConversationByTicketQuery(ticket._id);
  const data = conversation.currentData;
  if (!data && conversation.isError) return <StudioState icon={CircleAlert} title="Conversation could not load" retry={conversation.refetch} />;
  if (!data) return <StudioSkeleton label="Loading conversation" />;
  return (
    <>
      <ConversationThread
        detail={
          twoWayConversation.currentData ?? {
            conversation: null,
            ticket: null,
            messages: [],
            pagination: { page: 1, limit: 50, total: 0, totalPages: 1 }
          }
        }
        defaultFrom={suggestSenderForCategory(ticket.category)}
        defaultTo={[ticket.contactEmail]}
        defaultSubject={/^re\s*:/i.test(ticket.subject) ? ticket.subject : `Re: ${ticket.subject}`}
        inboundEmailId={ticket.originalEmail ?? undefined}
        supportTicketId={ticket._id}
        onReplySent={() => {
          void twoWayConversation.refetch();
          void conversation.refetch();
        }}
      />
      {conversation.isError && <p role="status" className="studio-inline-notice">Conversation could not refresh. <button type="button" onClick={conversation.refetch}>Try again</button></p>}
      {data.messages.length ? (
        <ul className="ticket-thread">{data.messages.map((item) =>
          <ThreadMessage key={item._id} item={item} original={item._id === ticket.originalEmail} />
        )}</ul>
      ) : <StudioState icon={Mail} title="No linked email is available" />}
      {data.suggestions.length > 0 && (
        <section className="ticket-thread-suggestions" aria-labelledby="suggested-emails">
          <h2 id="suggested-emails">Suggested related emails</h2>
          <p className="studio-muted">These messages have matching thread headers. Review each message before linking it.</p>
          <ul className="ticket-thread">
            {data.suggestions.map((item) =>
              <ThreadMessage key={item._id} item={item} footer={
                <button type="button" className="studio-button" disabled={busy} onClick={() => onLink(item._id)} aria-label={`Link ${item.subject}`}>
                  <Link2 size={15} aria-hidden="true" /> Link email
                </button>
              } />
            )}
          </ul>
        </section>
      )}
    </>
  );
}
