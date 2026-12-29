import { ChevronLeft, ChevronRight, CircleAlert, RefreshCw, Search, Send, X } from "lucide-react";
import { useState } from "react";
import { Link } from "react-router-dom";
import { useAppDispatch } from "../../app/hooks";
import {
  useRetryOutboundEmailMutation,
  useSentEmailsQuery,
  type OutboundDeliveryStatus
} from "../../features/admin/communicationsApi";
import { pushToast } from "../../features/ui/uiSlice";
import { getErrorMessage } from "../../utils/errors";
import { deliveryStatusLabels, formatCount, formatReceived } from "./studioNavigation";
import { StudioIconButton, StudioReveal, StudioSkeleton, StudioState } from "./StudioUi";

const statusOptions: OutboundDeliveryStatus[] = [
  "accepted",
  "sent",
  "delivered",
  "delivery_delayed",
  "bounced",
  "complained",
  "failed",
  "uncertain_delivery"
];

export default function AdminSentPage() {
  const [page, setPage] = useState(1);
  const [status, setStatus] = useState<OutboundDeliveryStatus | "">("");
  const [draftSearch, setDraftSearch] = useState("");
  const [search, setSearch] = useState("");
  const dispatch = useAppDispatch();

  const query = useSentEmailsQuery(
    { page, limit: 20, status: status || undefined, search: search || undefined },
    { pollingInterval: 30000, skipPollingIfUnfocused: true }
  );
  const [retryOutbound, retryState] = useRetryOutboundEmailMutation();
  const data = query.currentData;
  const totalPages = data?.pagination.totalPages ?? 1;

  const handleRetry = async (id: string) => {
    try {
      await retryOutbound(id).unwrap();
      dispatch(pushToast({ title: "Email resubmitted to Resend", tone: "success" }));
    } catch (err) {
      dispatch(pushToast({ title: getErrorMessage(err, "Could not retry email"), tone: "error" }));
    }
  };

  return (
    <StudioReveal className="studio-overview">
      <div className="studio-page-heading">
        <div>
          <h1>Sent</h1>
          <p>Outgoing support replies and composed emails with live Resend delivery status.</p>
        </div>
        <div className="studio-heading-actions">
          <StudioIconButton icon={RefreshCw} label="Refresh sent emails" disabled={query.isFetching} onClick={() => void query.refetch()} />
        </div>
      </div>

      <div className="studio-sent-filters">
        <form
          className="studio-search"
          onSubmit={(e) => {
            e.preventDefault();
            setPage(1);
            setSearch(draftSearch.trim());
          }}
        >
          <Search size={15} aria-hidden="true" />
          <input
            type="search"
            aria-label="Search sent emails"
            placeholder="Search recipient, sender, or subject"
            value={draftSearch}
            onChange={(e) => setDraftSearch(e.target.value)}
          />
          {draftSearch && (
            <button
              type="button"
              className="studio-icon-button"
              aria-label="Clear search"
              onClick={() => {
                setDraftSearch("");
                setSearch("");
                setPage(1);
              }}
            >
              <X size={14} aria-hidden="true" />
            </button>
          )}
        </form>

        <select
          aria-label="Filter by delivery status"
          className="studio-filter-select"
          value={status}
          onChange={(e) => {
            setStatus(e.target.value as OutboundDeliveryStatus | "");
            setPage(1);
          }}
        >
          <option value="">All delivery states</option>
          {statusOptions.map((st) => (
            <option key={st} value={st}>
              {deliveryStatusLabels[st]}
            </option>
          ))}
        </select>
      </div>

      <section className="studio-panel">
        {!data && query.isError ? (
          <StudioState icon={CircleAlert} title="Sent messages could not load" retry={query.refetch} />
        ) : !data || query.isLoading ? (
          <StudioSkeleton label="Loading sent messages" rows={5} />
        ) : !data.items.length ? (
          <StudioState icon={Send} title="No sent emails">
            Replies and composed support messages will appear here.
          </StudioState>
        ) : (
          <>
            <ul className="studio-sent-list">
              {data.items.map((item) => {
                const canRetry = item.deliveryStatus === "failed" || item.deliveryStatus === "uncertain_delivery";
                return (
                  <li key={item._id} className="studio-sent-row">
                    <div className="studio-sent-main">
                      <div className="studio-sent-top">
                        <strong dir="auto">{item.subject || "(No subject)"}</strong>
                        <span className={`studio-delivery-badge studio-delivery-${item.deliveryStatus}`}>
                          {deliveryStatusLabels[item.deliveryStatus]}
                        </span>
                      </div>
                      <p className="studio-muted">
                        From <bdi>{item.fromAddress}</bdi> → <bdi>{item.to.join(", ")}</bdi>
                      </p>
                      {item.snippet && <p className="studio-sent-snippet" dir="auto">{item.snippet}</p>}
                      {item.failureReason && <p className="studio-composer-error">{item.failureReason}</p>}
                    </div>
                    <div className="studio-sent-actions">
                      <time dateTime={item.sentAt ?? item.createdAt}>
                        {formatReceived(item.sentAt ?? item.createdAt)}
                      </time>
                      <div className="studio-sent-buttons">
                        {item.conversationId && (
                          <Link className="studio-text-link" to={`/admin/conversations/${item.conversationId}`}>
                            Conversation
                          </Link>
                        )}
                        {item.supportTicketId && (
                          <Link className="studio-text-link" to={`/admin/tickets/view/${item.supportTicketId}`}>
                            Ticket
                          </Link>
                        )}
                        {canRetry && (
                          <button
                            type="button"
                            className="studio-button"
                            disabled={retryState.isLoading}
                            onClick={() => void handleRetry(item._id)}
                          >
                            Retry
                          </button>
                        )}
                      </div>
                    </div>
                  </li>
                );
              })}
            </ul>

            <div className="studio-pagination">
              <span className="studio-muted">
                Page {formatCount(page)} of {formatCount(totalPages)}
              </span>
              <div>
                <StudioIconButton icon={ChevronLeft} label="Previous page" disabled={page <= 1} onClick={() => setPage((p) => p - 1)} />
                <StudioIconButton icon={ChevronRight} label="Next page" disabled={page >= totalPages} onClick={() => setPage((p) => p + 1)} />
              </div>
            </div>
          </>
        )}
      </section>
    </StudioReveal>
  );
}
