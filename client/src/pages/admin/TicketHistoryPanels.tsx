import { ChevronLeft, ChevronRight, CircleAlert, History, LockKeyhole } from "lucide-react";
import { useState } from "react";
import { useTicketActivityQuery, useTicketNotesQuery, type TicketActivity, type TicketPage } from "../../features/admin/ticketApi";
import { formatCount, formatReceived } from "./studioNavigation";
import { StudioIconButton, StudioSkeleton, StudioState } from "./StudioUi";
import { ticketPriorityLabels, ticketStatusLabels } from "./ticketNavigation";

const PAGE_SIZE = 20;
const labelFor = (labels: Record<string, string>, value?: string) => value ? labels[value] ?? value : "Unknown";
const describeActivity = (event: TicketActivity) => {
  switch (event.kind) {
    case "created": return "Created the ticket from an inbound email";
    case "resolved": return "Resolved the ticket";
    case "closed": return "Closed the ticket";
    case "reopened": return "Reopened the ticket";
    case "note_added": return "Added a private note";
    case "email_linked": return "Linked a related email";
    case "assignment_changed": return `Changed assignment from ${event.from} to ${event.to}`;
    case "priority_changed":
      return `Changed priority from ${labelFor(ticketPriorityLabels, event.from)} to ${labelFor(ticketPriorityLabels, event.to)}`;
    case "status_changed":
      return `Changed status from ${labelFor(ticketStatusLabels, event.from)} to ${labelFor(ticketStatusLabels, event.to)}`;
  }
};

function HistoryPager({ pagination, setPage }: { pagination: TicketPage<unknown>["pagination"]; setPage: (page: number) => void }) {
  if (pagination.totalPages <= 1) return null;
  return (
    <footer className="studio-pagination">
      <span>Page {formatCount(pagination.page)} of {formatCount(pagination.totalPages)}</span>
      <div>
        <StudioIconButton icon={ChevronLeft} label="Newer entries" disabled={pagination.page <= 1} onClick={() => setPage(pagination.page - 1)} />
        <StudioIconButton icon={ChevronRight} label="Older entries" disabled={pagination.page >= pagination.totalPages} onClick={() => setPage(pagination.page + 1)} />
      </div>
    </footer>
  );
}

export function TicketActivityPanel({ id }: { id: string }) {
  const [page, setPage] = useState(1);
  const history = useTicketActivityQuery({ id, page, limit: PAGE_SIZE });
  if (!history.currentData && history.isError) return <StudioState icon={CircleAlert} title="Activity could not load" retry={history.refetch} />;
  if (!history.currentData) return <StudioSkeleton label="Loading ticket activity" />;
  const { items, pagination } = history.currentData;
  return (
    <>
      {history.isError && <p role="status" className="studio-inline-notice">Activity could not refresh. <button type="button" onClick={history.refetch}>Try again</button></p>}
      {items.length ? (
        <ol className="ticket-timeline">
          {items.map((entry) => (
            <li key={entry._id}>
              <span className="ticket-timeline-dot" aria-hidden="true" />
              <div><strong>{describeActivity(entry)}</strong><span>{entry.actorName ?? "Administrator"}</span></div>
              <time dateTime={entry.at}>{formatReceived(entry.at, true)}</time>
            </li>
          ))}
        </ol>
      ) : <StudioState icon={History} title="No activity yet" />}
      <HistoryPager pagination={pagination} setPage={setPage} />
    </>
  );
}

export function TicketNotesPanel({ id, note, setNote, onSave, busy }: {
  id: string;
  note: string;
  setNote: (note: string) => void;
  onSave: () => Promise<boolean>;
  busy: boolean;
}) {
  const [page, setPage] = useState(1);
  const notes = useTicketNotesQuery({ id, page, limit: PAGE_SIZE });
  const data = notes.currentData;
  return (
    <>
      <form className="ticket-note-form" onSubmit={(event) => {
        event.preventDefault();
        void onSave().then((saved) => { if (saved) setPage(1); });
      }}>
        <label htmlFor="ticket-note"><LockKeyhole size={15} aria-hidden="true" /> Private investigation note</label>
        <textarea id="ticket-note" value={note} onChange={(event) => setNote(event.target.value)} maxLength={3000} rows={4}
          placeholder="Add findings or a handoff for other administrators" disabled={busy} />
        <div>
          <span className="studio-muted">Visible only to administrators</span>
          <button className="studio-button studio-button-primary" type="submit" disabled={busy || !note.trim()}>Add private note</button>
        </div>
      </form>
      {!data && notes.isError ? (
        <StudioState icon={CircleAlert} title="Private notes could not load" retry={notes.refetch} />
      ) : !data ? (
        <StudioSkeleton label="Loading private notes" rows={2} />
      ) : data.items.length ? (
        <>
          {notes.isError && <p role="status" className="studio-inline-notice">Notes could not refresh. <button type="button" onClick={notes.refetch}>Try again</button></p>}
          <ul className="ticket-notes">
            {data.items.map((entry) => (
              <li key={entry._id}>
                <div><strong>{entry.authorName ?? "Administrator"}</strong><time dateTime={entry.at}>{formatReceived(entry.at, true)}</time></div>
                <p dir="auto">{entry.body}</p>
              </li>
            ))}
          </ul>
          <HistoryPager pagination={data.pagination} setPage={setPage} />
        </>
      ) : <StudioState icon={LockKeyhole} title="No private notes yet" />}
    </>
  );
}
