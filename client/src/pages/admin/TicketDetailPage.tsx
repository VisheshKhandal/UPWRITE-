import { skipToken } from "@reduxjs/toolkit/query";
import { ArrowLeft, ArrowUpRight, CircleAlert, History, LockKeyhole, Mail, RefreshCw, Tickets } from "lucide-react";
import { useRef, useState } from "react";
import { Link, useLocation, useParams } from "react-router-dom";
import {
  ticketPriorities, useAddTicketNoteMutation, useAssignTicketMutation, useLinkTicketEmailMutation,
  useSetTicketPriorityMutation, useSetTicketStatusMutation, useTicketAssigneesQuery, useTicketDetailQuery,
  type TicketDetail, type TicketPriority, type TicketStatus
} from "../../features/admin/ticketApi";
import { getErrorMessage } from "../../utils/errors";
import { categoryLabel, formatReceived } from "./studioNavigation";
import { StudioIconButton, StudioReveal, StudioSkeleton, StudioState } from "./StudioUi";
import { TicketConversationPanel } from "./TicketConversationPanel";
import { TicketActivityPanel, TicketNotesPanel } from "./TicketHistoryPanels";
import { ticketPriorityLabels, ticketRoot, ticketStatusLabels } from "./ticketNavigation";

const tabs = [
  { id: "conversation", label: "Conversation", icon: Mail },
  { id: "notes", label: "Private notes", icon: LockKeyhole },
  { id: "activity", label: "Activity", icon: History }
] as const;
type TicketTab = typeof tabs[number]["id"];

export default function TicketDetailPage() {
  const { id } = useParams();
  const { state } = useLocation();
  const back = typeof state?.ticketList === "string" &&
    /^\/admin\/tickets(?:\/status\/[a-z_]+)?(?:\?[^#]*)?$/.test(state.ticketList) ? state.ticketList : ticketRoot;
  const valid = Boolean(id && /^[a-f\d]{24}$/i.test(id));
  const query = useTicketDetailQuery(id && valid ? id : skipToken);
  if (!valid || (!query.currentData && query.isError)) {
    return (
      <div className="studio-overview">
        <Link to={back} className="studio-text-link"><ArrowLeft size={15} aria-hidden="true" /> Back to tickets</Link>
        <StudioState icon={Tickets} title="Ticket unavailable" retry={valid ? query.refetch : undefined} />
      </div>
    );
  }
  if (!query.currentData) return <div className="studio-overview"><StudioSkeleton label="Loading ticket" /></div>;
  return <TicketWorkspace key={query.currentData._id} ticket={query.currentData} back={back}
    fetching={query.isFetching} refreshFailed={query.isError} refresh={() => void query.refetch()} />;
}

function TicketWorkspace({ ticket, back, fetching, refreshFailed, refresh }: {
  ticket: TicketDetail;
  back: string;
  fetching: boolean;
  refreshFailed: boolean;
  refresh: () => void;
}) {
  const [tab, setTab] = useState<TicketTab>("conversation");
  const [note, setNote] = useState("");
  const [error, setError] = useState("");
  const [saved, setSaved] = useState("");
  const [saving, setSaving] = useState(false);
  const writing = useRef(false);
  const tabList = useRef<HTMLDivElement>(null);
  const assignees = useTicketAssigneesQuery();
  const [setStatus] = useSetTicketStatusMutation();
  const [setPriority] = useSetTicketPriorityMutation();
  const [assign] = useAssignTicketMutation();
  const [addNote] = useAddTicketNoteMutation();
  const [link] = useLinkTicketEmailMutation();
  const change = { id: ticket._id, revision: ticket.revision };
  const busy = fetching || saving;

  const save = async (request: () => Promise<TicketDetail>, message: string) => {
    if (writing.current || fetching) return false;
    writing.current = true;
    setSaving(true);
    setSaved("");
    setError("");
    try {
      await request();
      setSaved(message);
      return true;
    } catch (reason) {
      setError(getErrorMessage(reason, "Could not save the ticket change. Try again."));
      return false;
    } finally {
      writing.current = false;
      setSaving(false);
    }
  };

  const staff = assignees.currentData ?? [];
  const missingAssignee = ticket.assignedTo && !staff.some((person) => person._id === ticket.assignedTo);
  const openEmail = ticket.originalEmail ? `/admin/inbox/${ticket.originalEmail}` : null;

  return (
    <StudioReveal className="studio-overview ticket-page">
      <div className="ticket-back-row">
        <Link to={back} className="studio-text-link"><ArrowLeft size={16} aria-hidden="true" /> Back to tickets</Link>
        <StudioIconButton icon={RefreshCw} label="Refresh ticket" disabled={busy} onClick={refresh} />
      </div>
      <div className="studio-page-heading ticket-detail-heading">
        <div>
          <div className="ticket-heading-meta">
            <span className="ticket-row-ref">{ticket.reference}</span>
            <span className="studio-category-label">{categoryLabel(ticket.category)}</span>
            <span key={ticket.status} className="ticket-status" data-status={ticket.status}>{ticketStatusLabels[ticket.status]}</span>
          </div>
          <h1 dir="auto">{ticket.subject}</h1>
          <p dir="auto">{ticket.contactName || ticket.contactEmail}</p>
        </div>
        {openEmail && <Link className="studio-button" to={openEmail}>Original email <ArrowUpRight size={16} aria-hidden="true" /></Link>}
      </div>
      {refreshFailed && <p role="status" className="studio-inline-notice">Ticket could not refresh. <button type="button" onClick={refresh}>Try again</button></p>}
      {error && <p role="alert" className="studio-inline-notice ticket-change-message"><CircleAlert size={16} aria-hidden="true" />{error}</p>}
      <div role="status" className={saved ? "ticket-change-message studio-count-accent" : "sr-only"}>{saved}</div>

      <div className="ticket-detail-grid">
        <aside className="studio-panel ticket-inspector" aria-labelledby="ticket-details-title">
          <div className="studio-panel-heading"><h2 id="ticket-details-title">Ticket details</h2></div>
          <div className="ticket-properties" aria-busy={busy}>
            <label>
              <span>Status</span>
              <select className="ticket-select" value={ticket.status} disabled={busy} onChange={(event) => {
                const status = event.target.value as TicketStatus;
                void save(() => setStatus({ ...change, status }).unwrap(), status === "open" &&
                  (ticket.status === "resolved" || ticket.status === "closed") ? "Ticket reopened" : "Status updated");
              }}>
                <option value={ticket.status}>{ticketStatusLabels[ticket.status]}</option>
                {ticket.allowedStatuses.map((status) => <option value={status} key={status}>{ticketStatusLabels[status]}</option>)}
              </select>
            </label>
            <label>
              <span>Priority</span>
              <select className="ticket-select" value={ticket.priority} disabled={busy} onChange={(event) => {
                const priority = event.target.value as TicketPriority;
                void save(() => setPriority({ ...change, priority }).unwrap(), "Priority updated");
              }}>
                {ticketPriorities.map((priority) => <option value={priority} key={priority}>{ticketPriorityLabels[priority]}</option>)}
              </select>
            </label>
            <label>
              <span>Assigned administrator</span>
              <select className="ticket-select" value={ticket.assignedTo ?? ""} disabled={busy || !assignees.currentData} onChange={(event) => {
                const assignedTo = event.target.value || null;
                void save(() => assign({ ...change, assignedTo }).unwrap(), "Assignment updated");
              }}>
                <option value="">Unassigned</option>
                {missingAssignee && <option disabled value={ticket.assignedTo!}>Administrator unavailable</option>}
                {staff.map((person) => <option key={person._id} value={person._id}>{person.name} (@{person.username})</option>)}
              </select>
            </label>
            {assignees.isError && <p className="studio-inline-notice">Assignment options unavailable. <button type="button" onClick={assignees.refetch}>Try again</button></p>}
          </div>
          <dl className="ticket-facts">
            <div><dt>Contact</dt><dd><bdi>{ticket.contactEmail}</bdi></dd></div>
            <div><dt>Created</dt><dd><time dateTime={ticket.createdAt}>{formatReceived(ticket.createdAt, true)}</time></dd></div>
            <div><dt>Updated</dt><dd><time dateTime={ticket.updatedAt}>{formatReceived(ticket.updatedAt, true)}</time></dd></div>
            {ticket.resolvedAt && <div><dt>Resolved</dt><dd><time dateTime={ticket.resolvedAt}>{formatReceived(ticket.resolvedAt, true)}</time></dd></div>}
            {ticket.closedAt && <div><dt>Closed</dt><dd><time dateTime={ticket.closedAt}>{formatReceived(ticket.closedAt, true)}</time></dd></div>}
          </dl>
        </aside>
        <section className="studio-panel ticket-workspace-panel" aria-label="Ticket workspace">
          <div role="tablist" aria-label="Ticket content" ref={tabList} className="ticket-tabs"
            onKeyDown={(event) => {
              const index = tabs.findIndex((item) => item.id === tab);
              const direction = event.key === "ArrowRight" ? 1 : event.key === "ArrowLeft" ? -1 : 0;
              if (!direction && event.key !== "Home" && event.key !== "End") return;
              event.preventDefault();
              const next = direction ? (index + direction + tabs.length) % tabs.length : event.key === "Home" ? 0 : tabs.length - 1;
              setTab(tabs[next].id);
              tabList.current?.querySelectorAll<HTMLButtonElement>("[role=tab]")[next]?.focus();
            }}>
            {tabs.map(({ id, label, icon: Icon }) => (
              <button key={id} type="button" id={`ticket-tab-${id}`} role="tab" aria-selected={tab === id}
                aria-controls="ticket-tab-panel" tabIndex={tab === id ? 0 : -1} onClick={() => setTab(id)}>
                <Icon size={16} aria-hidden="true" />{label}
              </button>
            ))}
          </div>
          <div id="ticket-tab-panel" role="tabpanel" aria-labelledby={`ticket-tab-${tab}`} tabIndex={0}>
            <StudioReveal key={tab}>
              {tab === "conversation" && <TicketConversationPanel ticket={ticket} busy={busy}
                onLink={(emailId) => void save(() => link({ ...change, emailId }).unwrap(), "Email linked")} />}
              {tab === "notes" && <TicketNotesPanel id={ticket._id} note={note} setNote={setNote} busy={busy}
                onSave={async () => {
                  const body = note.trim();
                  if (!body) return false;
                  const done = await save(() => addNote({ ...change, body }).unwrap(), "Private note added");
                  if (done) setNote("");
                  return done;
                }} />}
              {tab === "activity" && <TicketActivityPanel id={ticket._id} />}
            </StudioReveal>
          </div>
        </section>
      </div>
    </StudioReveal>
  );
}
