import { Archive, ArrowDownLeft, ArrowRight, CircleAlert, Inbox, Mail, MessageSquarePlus, RefreshCw, Send } from "lucide-react";
import { Link } from "react-router-dom";
import { useStudioMessagesQuery } from "../../features/admin/adminApi";
import { useCommunicationsSummaryQuery } from "../../features/admin/communicationsApi";
import { useSubmissionsSummaryQuery } from "../../features/admin/submissionsApi";
import { ticketStatuses, useTicketSummaryQuery } from "../../features/admin/ticketApi";
import { useStudioContext } from "./AdminLayout";
import { categories, categoryLabel, folderPath, formatCount, formatReceived } from "./studioNavigation";
import { StudioIconButton, StudioReveal, StudioSkeleton, StudioState } from "./StudioUi";
import { ticketRoot, ticketStatusLabels, ticketStatusPath } from "./ticketNavigation";

export default function AdminOverview() {
  const { summary, summaryFailed, fetchingSummary, refreshSummary } = useStudioContext();
  const tickets = useTicketSummaryQuery(undefined, { pollingInterval: 15000, skipPollingIfUnfocused: true });
  const commSummary = useCommunicationsSummaryQuery(undefined, { pollingInterval: 15000, skipPollingIfUnfocused: true });
  const submissionsSummary = useSubmissionsSummaryQuery(undefined, { pollingInterval: 15000, skipPollingIfUnfocused: true });
  const recent = useStudioMessagesQuery({ page: 1, limit: 6 }, {
    pollingInterval: 15000,
    skipPollingIfUnfocused: true
  });
  const metrics = [
    { label: "Total received", value: summary && summary.activeTotal + summary.archivedTotal, icon: ArrowDownLeft, to: "/admin/inbox" },
    { label: "Unread mail", value: summary?.unreadTotal, icon: Mail, to: "/admin/unread" },
    { label: "In-app feedback", value: submissionsSummary.data?.activeTotal, icon: MessageSquarePlus, to: "/admin/submissions" },
    { label: "Sent", value: commSummary.data?.sentTotal, icon: Send, to: "/admin/sent" },
    { label: "Archived", value: summary?.archivedTotal, icon: Archive, to: "/admin/archived" }
  ];

  const refresh = () => {
    refreshSummary();
    void recent.refetch();
    void tickets.refetch();
    void commSummary.refetch();
    void submissionsSummary.refetch();
  };

  return (
    <StudioReveal className="studio-overview">
      <div className="studio-page-heading">
        <div>
          <h1>Overview</h1>
          <p>Review incoming mail across Upwrite’s communication channels.</p>
        </div>
        <div className="studio-heading-actions">
          <StudioIconButton icon={RefreshCw} label="Refresh overview" disabled={fetchingSummary || recent.isFetching || tickets.isFetching} onClick={refresh} />
          <Link className="studio-button studio-button-primary" to="/admin/inbox">Open inbox <ArrowRight size={16} aria-hidden="true" /></Link>
        </div>
      </div>
      {summaryFailed && !summary ? (
        <div className="studio-panel">
          <StudioState icon={CircleAlert} title="Message counts are unavailable" retry={refreshSummary}>Try again to load the latest counts.</StudioState>
        </div>
      ) : (
        <dl className="studio-metrics" aria-busy={fetchingSummary}>
          {metrics.map(({ label, value, icon: Icon, to }) => (
            <div className="studio-metric" key={label}>
              <dt><Icon size={17} aria-hidden="true" />{label}</dt>
              <dd>{value === undefined ? <span className="studio-metric-placeholder" aria-label="Loading count" /> : formatCount(value)}</dd>
              {to && <Link to={to} className="studio-metric-link" aria-label={`Open ${label.toLowerCase()} messages`}><ArrowRight size={16} aria-hidden="true" /></Link>}
            </div>
          ))}
        </dl>
      )}
      {summaryFailed && summary && <p role="status" className="studio-inline-notice">Counts could not refresh. <button type="button" onClick={refreshSummary}>Try again</button></p>}
      <section className="studio-panel ticket-overview" aria-labelledby="studio-ticket-overview">
        <div className="studio-panel-heading">
          <div>
            <h2 id="studio-ticket-overview">Support tickets</h2>
            {tickets.currentData && <p>{formatCount(tickets.currentData.total)} total · {formatCount(tickets.currentData.activeUnassigned)} active and unassigned</p>}
          </div>
          <Link to={ticketRoot} className="studio-text-link">View tickets <ArrowRight size={14} aria-hidden="true" /></Link>
        </div>
        {!tickets.currentData && tickets.isError ? (
          <StudioState icon={CircleAlert} title="Ticket counts are unavailable" retry={tickets.refetch} />
        ) : tickets.currentData ? (
          <div className="ticket-overview-counts">
            {ticketStatuses.map((status) => <Link key={status} to={ticketStatusPath(status)}>
              <span>{ticketStatusLabels[status]}</span><strong>{formatCount(tickets.currentData!.statuses[status])}</strong>
            </Link>)}
          </div>
        ) : <StudioSkeleton label="Loading ticket counts" rows={1} />}
      </section>
      <div className="studio-overview-grid">
        <section className="studio-panel" aria-labelledby="studio-recent-title">
          <div className="studio-panel-heading">
            <div><h2 id="studio-recent-title">Recent incoming mail</h2><p>Latest messages in active inboxes</p></div>
            <Link to="/admin/inbox" className="studio-text-link">View inbox <ArrowRight size={14} aria-hidden="true" /></Link>
          </div>
          {recent.isError && !recent.currentData ? (
            <StudioState icon={CircleAlert} title="Recent messages could not load" retry={recent.refetch} />
          ) : !recent.currentData ? (
            <StudioSkeleton label="Loading recent messages" rows={5} />
          ) : recent.currentData.items.length === 0 ? (
            <StudioState icon={Inbox} title="No messages in the inbox">Received messages will appear here when they are available.</StudioState>
          ) : (
            <>
              {recent.isError && <p className="studio-inline-notice" role="status">Recent mail could not refresh. <button type="button" onClick={recent.refetch}>Try again</button></p>}
              <ul className="studio-recent-list">
                {recent.currentData.items.map((item) => (
                  <li key={item._id}>
                    <Link to={`/admin/inbox/${item._id}`}>
                      <span className="studio-sender-tile">{(item.fromName || item.fromEmail || "?").slice(0, 1).toUpperCase()}</span>
                      <span className="studio-recent-message">
                        <strong>{item.subject || "(No subject)"}</strong>
                        <span>{item.fromName || item.fromEmail} <span aria-hidden="true">·</span> {categoryLabel(item.category)}</span>
                      </span>
                      {!item.isRead && <span className="studio-unread-dot" role="img" aria-label="Unread" />}
                      <time dateTime={item.receivedAt}>{formatReceived(item.receivedAt)}</time>
                    </Link>
                  </li>
                ))}
              </ul>
            </>
          )}
        </section>
        <section className="studio-panel" aria-labelledby="studio-categories-title">
          <div className="studio-panel-heading">
            <div><h2 id="studio-categories-title">Categories</h2><p>Active mail by recipient category</p></div>
          </div>
          <ul className="studio-category-list">
            {categories.map(({ id, label, category, icon: Icon }) => {
              const count = summary?.categories[category];
              return (
                <li key={id}>
                  <Link to={folderPath(id)}>
                    <span className="studio-category-icon"><Icon size={17} aria-hidden="true" /></span>
                    <span className="studio-category-name">{label}</span>
                    {Boolean(count?.unread) && <span className="studio-count-accent">{formatCount(count!.unread)} unread</span>}
                    <strong aria-label={count ? `${formatCount(count.count)} messages` : "Count unavailable"}>{count ? formatCount(count.count) : "—"}</strong>
                    <ArrowRight size={14} aria-hidden="true" />
                  </Link>
                </li>
              );
            })}
          </ul>
        </section>
      </div>
    </StudioReveal>
  );
}
