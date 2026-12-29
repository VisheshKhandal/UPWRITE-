import { ArrowRight, ChevronLeft, ChevronRight, CircleAlert, RefreshCw, Search, Tickets, X } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { Link, Navigate, useLocation, useParams, useSearchParams } from "react-router-dom";
import { useAppSelector } from "../../app/hooks";
import {
  convertibleCategories, ticketPriorities, ticketStatuses, useTicketAssigneesQuery, useTicketsQuery,
  type TicketStatus
} from "../../features/admin/ticketApi";
import { useStudioContext } from "./AdminLayout";
import { categoryLabel, formatCount, formatReceived } from "./studioNavigation";
import { StudioIconButton, StudioReveal, StudioSkeleton, StudioState } from "./StudioUi";
import { ticketPath, ticketPriorityLabels, ticketRoot, ticketStatusLabels } from "./ticketNavigation";

const PAGE_SIZE = 20;
const MAX_PAGE = 1000;

export default function TicketListPage() {
  const { status } = useParams();
  const selection = ticketStatuses.find((value) => value === status);
  if (status && !selection) return <Navigate to={ticketRoot} replace />;
  return <TicketQueue status={selection} />;
}

function TicketQueue({ status }: { status?: TicketStatus }) {
  const [params, setParams] = useSearchParams();
  const { pathname, search: filters } = useLocation();
  const { ticketSearch, setTicketSearch } = useStudioContext();
  const [draft, setDraft] = useState(ticketSearch);
  const searchField = useRef<HTMLInputElement>(null);
  const viewer = useAppSelector((state) => state.auth.user?._id);
  const { data: staff } = useTicketAssigneesQuery();

  const priority = ticketPriorities.find((value) => value === params.get("priority"));
  const category = convertibleCategories.find((value) => value === params.get("category"));
  const owner = params.get("owner") === "mine" && viewer ? "mine" : params.get("owner") === "unassigned" ? "unassigned" : "";
  const requestedPage = Number(params.get("page") || 1);
  const page = Number.isInteger(requestedPage) ? Math.max(1, Math.min(MAX_PAGE, requestedPage)) : 1;
  const response = useTicketsQuery({
    page, limit: PAGE_SIZE, status, priority, category, search: ticketSearch || undefined,
    assignedTo: owner === "mine" ? viewer : owner || undefined
  }, { pollingInterval: 60000, skipPollingIfUnfocused: true });
  const data = response.currentData;
  const totalPages = Math.min(MAX_PAGE, data?.pagination.totalPages ?? 1);
  const filtered = Boolean(ticketSearch || priority || category || owner);

  const changeFilter = (field: string, value: string) => {
    const next = new URLSearchParams(params);
    if (field !== "page") next.delete("page");
    if (value && !(field === "page" && value === "1")) next.set(field, value);
    else next.delete(field);
    setParams(next);
  };

  useEffect(() => {
    const trimmed = draft.trim();
    if (trimmed === ticketSearch) return;
    const timer = window.setTimeout(() => {
      setTicketSearch(trimmed);
      if (params.has("page")) {
        const next = new URLSearchParams(params);
        next.delete("page");
        setParams(next, { replace: true });
      }
    }, 300);
    return () => window.clearTimeout(timer);
  }, [draft, params, setParams, setTicketSearch, ticketSearch]);

  useEffect(() => {
    if (!data || page <= totalPages) return;
    const next = new URLSearchParams(params);
    if (totalPages > 1) next.set("page", String(totalPages));
    else next.delete("page");
    setParams(next, { replace: true });
  }, [data, page, params, setParams, totalPages]);

  const clear = () => {
    setDraft("");
    setTicketSearch("");
    setParams({}, { replace: true });
    searchField.current?.focus();
  };
  const title = status ? `${ticketStatusLabels[status]}${status === "waiting_for_user" ? "" : " tickets"}` : "All tickets";
  const count = data?.pagination.total;
  return (
    <StudioReveal className="studio-overview ticket-page">
      <div className="studio-page-heading">
        <div>
          <h1>{title}</h1>
          <p role="status">{count === undefined ? "Support queue" : `${formatCount(count)} ${count === 1 ? "ticket" : "tickets"}`}</p>
        </div>
        <div className="studio-heading-actions">
          <StudioIconButton icon={RefreshCw} label="Refresh tickets" disabled={response.isFetching} onClick={() => void response.refetch()} />
        </div>
      </div>
      <section className="studio-panel ticket-queue" aria-label="Ticket queue">
        <div className="ticket-filters">
          <div className="ticket-search" role="search">
            <Search size={17} aria-hidden="true" />
            <input
              ref={searchField}
              type="search"
              aria-label="Search tickets"
              placeholder="Search tickets"
              value={draft}
              onChange={(event) => setDraft(event.target.value)}
              maxLength={120}
              autoComplete="off"
              spellCheck={false}
            />
            {draft && <StudioIconButton icon={X} label="Clear ticket search" onClick={() => {
              setDraft("");
              setTicketSearch("");
              if (params.has("page")) changeFilter("page", "1");
              searchField.current?.focus();
            }} />}
          </div>
          <select className="ticket-select" aria-label="Filter priority" value={priority ?? ""} onChange={(event) => changeFilter("priority", event.target.value)}>
            <option value="">Any priority</option>
            {ticketPriorities.map((value) => <option key={value} value={value}>{ticketPriorityLabels[value]}</option>)}
          </select>
          <select className="ticket-select" aria-label="Filter category" value={category ?? ""} onChange={(event) => changeFilter("category", event.target.value)}>
            <option value="">All categories</option>
            {convertibleCategories.map((value) => <option key={value} value={value}>{categoryLabel(value)}</option>)}
          </select>
          <select className="ticket-select" aria-label="Filter ownership" value={owner} onChange={(event) => changeFilter("owner", event.target.value)}>
            <option value="">All assignees</option><option value="mine">Assigned to me</option><option value="unassigned">Unassigned</option>
          </select>
        </div>
        {response.isError && !data ? (
          <StudioState icon={CircleAlert} title="Tickets could not load" retry={response.refetch} />
        ) : !data ? (
          <StudioSkeleton label="Loading tickets" rows={6} />
        ) : data.items.length === 0 ? (
          <>
            <StudioState icon={filtered ? Search : Tickets} title={filtered ? "No matching tickets" : "No tickets in this queue"}>
              {filtered ? "Change the search or filters to see more tickets." : "Create tickets from support, feedback, and bug report emails in the inbox."}
            </StudioState>
            {filtered && <div className="ticket-empty-action"><button className="studio-button" type="button" onClick={clear}>Clear filters</button></div>}
          </>
        ) : (
          <>
            {response.isError && <p className="studio-inline-notice" role="status">Tickets could not refresh. <button type="button" onClick={response.refetch}>Try again</button></p>}
            <div className="ticket-row ticket-row-heading" aria-hidden="true">
              <span>Ticket</span><span>Status</span><span>Priority</span><span>Assignee</span><span>Updated</span><span />
            </div>
            <ul className="ticket-results">
              {data.items.map((ticket) => (
                <li key={ticket._id}>
                  <Link to={ticketPath(ticket._id)} state={{ ticketList: pathname + filters }} className="ticket-row">
                    <span className="ticket-row-primary">
                      <span className="ticket-row-ref">{ticket.reference} <span aria-hidden="true">·</span> {categoryLabel(ticket.category)}</span>
                      <strong dir="auto">{ticket.subject}</strong>
                      <span dir="auto" className="studio-muted">{ticket.contactName || ticket.contactEmail}</span>
                    </span>
                    <span className="ticket-status" data-status={ticket.status}>{ticketStatusLabels[ticket.status]}</span>
                    <span className="ticket-priority" data-priority={ticket.priority}><span className="sr-only">Priority </span>{ticketPriorityLabels[ticket.priority]}</span>
                    <span className="ticket-owner"><span className="sr-only">Assignee </span>{ticket.assignedTo ? staff?.find((person) => person._id === ticket.assignedTo)?.name ?? "Assigned" : "Unassigned"}</span>
                    <time className="ticket-row-updated" dateTime={ticket.updatedAt}><span className="sr-only">Updated </span>{formatReceived(ticket.updatedAt)}</time>
                    <ArrowRight className="ticket-row-arrow" size={16} aria-hidden="true" />
                  </Link>
                </li>
              ))}
            </ul>
          </>
        )}
        {data && data.pagination.total > 0 && page <= totalPages && (
          <footer className="studio-pagination" aria-label="Ticket pagination">
            <span>{formatCount((page - 1) * PAGE_SIZE + 1)}–{formatCount(Math.min(page * PAGE_SIZE, data.pagination.total))} of {formatCount(data.pagination.total)}</span>
            <div>
              <StudioIconButton icon={ChevronLeft} label="Previous ticket page" disabled={page <= 1} onClick={() => changeFilter("page", String(page - 1))} />
              <StudioIconButton icon={ChevronRight} label="Next ticket page" disabled={page >= totalPages} onClick={() => changeFilter("page", String(page + 1))} />
            </div>
          </footer>
        )}
      </section>
    </StudioReveal>
  );
}
