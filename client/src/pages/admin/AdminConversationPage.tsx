import { skipToken } from "@reduxjs/toolkit/query";
import { ArrowLeft, CircleAlert, Mail, RefreshCw } from "lucide-react";
import { Link, useParams } from "react-router-dom";
import { useConversationDetailQuery } from "../../features/admin/communicationsApi";
import { ConversationThread } from "./ConversationThread";
import { categoryLabel, suggestSenderForCategory } from "./studioNavigation";
import { StudioIconButton, StudioReveal, StudioSkeleton, StudioState } from "./StudioUi";

export default function AdminConversationPage() {
  const { id } = useParams();
  const valid = Boolean(id && /^[a-f\d]{24}$/i.test(id));
  const query = useConversationDetailQuery(id && valid ? { id } : skipToken);
  const data = query.currentData;

  if (!valid || (!data && query.isError)) {
    return (
      <div className="studio-overview">
        <Link to="/admin/inbox" className="studio-text-link">
          <ArrowLeft size={15} aria-hidden="true" /> Back to inbox
        </Link>
        <StudioState icon={Mail} title="Conversation unavailable" retry={valid ? query.refetch : undefined} />
      </div>
    );
  }

  if (!data || !data.conversation) {
    return (
      <div className="studio-overview">
        <StudioSkeleton label="Loading conversation" />
      </div>
    );
  }

  const conv = data.conversation;
  const defaultFrom = suggestSenderForCategory(conv.category, conv.supportSenderEmail ? [conv.supportSenderEmail] : undefined);

  return (
    <StudioReveal className="studio-overview">
      <div className="ticket-back-row">
        <Link to="/admin/inbox" className="studio-text-link">
          <ArrowLeft size={16} aria-hidden="true" /> Back to inbox
        </Link>
        <StudioIconButton icon={RefreshCw} label="Refresh conversation" disabled={query.isFetching} onClick={() => void query.refetch()} />
      </div>

      <div className="studio-page-heading">
        <div>
          <span className="studio-category-label">{categoryLabel(conv.category)}</span>
          <h1 dir="auto">{conv.subject || "(No subject)"}</h1>
          <p className="studio-muted">With {conv.primaryContactName || conv.primaryContactEmail}</p>
        </div>
      </div>

      <section className="studio-panel">
        <ConversationThread
          detail={data}
          defaultFrom={defaultFrom}
          defaultTo={[conv.primaryContactEmail]}
          defaultSubject={/^re\s*:/i.test(conv.subject) ? conv.subject : `Re: ${conv.subject}`}
          supportTicketId={conv.supportTicketId ?? undefined}
          onReplySent={() => void query.refetch()}
        />
      </section>
    </StudioReveal>
  );
}
