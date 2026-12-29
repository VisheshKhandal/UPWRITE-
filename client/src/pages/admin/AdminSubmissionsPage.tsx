import { skipToken } from "@reduxjs/toolkit/query";
import {
  Archive, ArchiveRestore, ArrowLeft, ChevronLeft, ChevronRight, CircleAlert, Copy,
  Mail, MailOpen, MessageSquarePlus, RefreshCw, Reply, Search, Tickets, X
} from "lucide-react";
import { useState, type CSSProperties } from "react";
import { Link, useParams } from "react-router-dom";
import { useAppDispatch } from "../../app/hooks";
import { useSupportSendersQuery, type SupportSenderAddress } from "../../features/admin/communicationsApi";
import {
  useCreateTicketFromSubmissionMutation,
  useReplyToSubmissionMutation,
  useSetSubmissionArchivedMutation,
  useSetSubmissionReadMutation,
  useSubmissionDetailQuery,
  useSubmissionsListQuery,
  useUpdateSubmissionStatusMutation,
  type SubmissionStatus,
  type SubmissionType
} from "../../features/admin/submissionsApi";
import { pushToast } from "../../features/ui/uiSlice";
import { getErrorMessage } from "../../utils/errors";
import { categoryLabel, formatCount, formatReceived, suggestSenderForCategory } from "./studioNavigation";
import { StudioIconButton, StudioReveal, StudioSkeleton, StudioState } from "./StudioUi";
import { ConversationThread } from "./ConversationThread";

const typeLabels: Record<SubmissionType, string> = {
  general_feedback: "General feedback",
  bug_report: "Bug report",
  feature_request: "Feature request",
  support_request: "Support request",
  creator_contact: "Contact creator"
};

const statusLabels: Record<SubmissionStatus, string> = {
  open: "Open",
  in_review: "In review",
  planned: "Planned",
  resolved: "Resolved",
  closed: "Closed",
  spam: "Spam"
};

export default function AdminSubmissionsPage() {
  const { id, type: routeType } = useParams();
  const lockedType = (routeType && routeType in typeLabels ? routeType : "") as SubmissionType | "";
  const dispatch = useAppDispatch();

  const [page, setPage] = useState(1);
  const [typeFilter, setTypeFilter] = useState<SubmissionType | "">("");
  const effectiveType = lockedType || typeFilter;
  const [statusFilter, setStatusFilter] = useState<SubmissionStatus | "">("");
  const [archived, setArchived] = useState(false);
  const [draftSearch, setDraftSearch] = useState("");
  const [search, setSearch] = useState("");

  const [replyOpen, setReplyOpen] = useState(false);
  const [replyFrom, setReplyFrom] = useState<SupportSenderAddress>("feedback@upwrite.dev");
  const [replySubject, setReplySubject] = useState("");
  const [replyText, setReplyText] = useState("");
  const [replyError, setReplyError] = useState("");

  const listQuery = useSubmissionsListQuery({
    page,
    limit: 20,
    type: effectiveType || undefined,
    status: statusFilter || undefined,
    isArchived: archived,
    search: search || undefined
  });

  const validId = Boolean(id && /^[a-f\d]{24}$/i.test(id));
  const detailQuery = useSubmissionDetailQuery(id && validId ? id : skipToken);
  const { data: senderData } = useSupportSendersQuery();

  const [updateStatus, statusState] = useUpdateSubmissionStatusMutation();
  const [setRead, readState] = useSetSubmissionReadMutation();
  const [setArchivedMutation, archiveState] = useSetSubmissionArchivedMutation();
  const [createTicket, ticketState] = useCreateTicketFromSubmissionMutation();
  const [sendReply, replyState] = useReplyToSubmissionMutation();

  const listData = listQuery.currentData;
  const detail = detailQuery.currentData;
  const totalPages = listData?.pagination.totalPages ?? 1;
  const busy = statusState.isLoading || readState.isLoading || archiveState.isLoading || ticketState.isLoading || replyState.isLoading;

  const openReply = () => {
    if (!detail) return;
    setReplyFrom(suggestSenderForCategory(detail.studioCategory));
    setReplySubject(`Re: ${detail.title || typeLabels[detail.type]}`);
    setReplyText("");
    setReplyError("");
    setReplyOpen((prev) => !prev);
  };

  const handleSendReply = async (event: React.FormEvent) => {
    event.preventDefault();
    if (!detail || replyState.isLoading) return;
    const body = replyText.trim();
    if (!body) {
      setReplyError("Write a reply message before sending.");
      return;
    }
    setReplyError("");
    try {
      await sendReply({
        id: detail._id,
        from: replyFrom,
        subject: replySubject.trim() || undefined,
        textBody: body
      }).unwrap();
      setReplyText("");
      setReplyOpen(false);
      dispatch(pushToast({ title: "Reply submitted to Resend", tone: "success" }));
    } catch (err) {
      setReplyError(getErrorMessage(err, "Could not send reply."));
    }
  };

  const handleCreateTicket = async () => {
    if (!detail || ticketState.isLoading) return;
    try {
      const ticket = await createTicket(detail._id).unwrap();
      dispatch(pushToast({ title: `Ticket ${ticket.reference} created`, tone: "success" }));
    } catch (err) {
      dispatch(pushToast({ title: getErrorMessage(err, "Could not create support ticket"), tone: "error" }));
    }
  };

  return (
    <div
      className="studio-inbox"
      data-reading={Boolean(id)}
      style={{ "--studio-list-width": "38%" } as CSSProperties}
    >
      <section className="studio-list-pane" aria-label="In-app feedback submissions">
          <div className="studio-inbox-heading">
            <div>
              <h1>{lockedType === "feature_request" ? "Feature requests" : "In-app feedback"}</h1>
              <p>
                {lockedType === "feature_request"
                  ? "User-suggested functionality and product improvements from Upwrite."
                  : "Submissions from General feedback, Bug reports, Feature requests, and Support requests."}
              </p>
            </div>
            <StudioIconButton icon={RefreshCw} label="Refresh submissions" disabled={listQuery.isFetching} onClick={() => void listQuery.refetch()} />
          </div>

          <div className="studio-filters">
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
                aria-label="Search submissions"
                placeholder="Search title, message, or email"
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

            <div className="studio-filter-row">
              {!lockedType && (
                <select
                  aria-label="Filter by submission type"
                  className="studio-filter-select"
                  value={typeFilter}
                  onChange={(e) => {
                    setTypeFilter(e.target.value as SubmissionType | "");
                    setPage(1);
                  }}
                >
                  <option value="">All types</option>
                  {(Object.keys(typeLabels) as SubmissionType[])
                    .filter((t) => t !== "creator_contact")
                    .map((t) => (
                      <option key={t} value={t}>{typeLabels[t]}</option>
                    ))}
                </select>
              )}

              <select
                aria-label="Filter by submission status"
                className="studio-filter-select"
                value={statusFilter}
                onChange={(e) => {
                  setStatusFilter(e.target.value as SubmissionStatus | "");
                  setPage(1);
                }}
              >
                <option value="">All statuses</option>
                {(Object.keys(statusLabels) as SubmissionStatus[]).map((s) => (
                  <option key={s} value={s}>{statusLabels[s]}</option>
                ))}
              </select>

              <button
                type="button"
                className="studio-button"
                onClick={() => {
                  setArchived((prev) => !prev);
                  setPage(1);
                }}
              >
                {archived ? "Show active" : "Archived"}
              </button>
            </div>
          </div>

          <div className="studio-list-scroll">
            {!listData && listQuery.isError ? (
              <StudioState icon={CircleAlert} title="Submissions could not load" retry={listQuery.refetch} />
            ) : !listData || listQuery.isLoading ? (
              <StudioSkeleton label="Loading submissions" rows={5} />
            ) : !listData.items.length ? (
              <StudioState icon={MessageSquarePlus} title="No submissions found">
                In-app feedback, bug reports, and feature requests will appear here.
              </StudioState>
            ) : (
              <ul className="studio-message-list">
                {listData.items.map((item) => (
                  <li key={item._id}>
                    <Link
                      to={lockedType ? `/admin/submissions/type/${lockedType}/${item._id}` : `/admin/submissions/${item._id}`}
                      data-unread={!item.isRead}
                      aria-current={item._id === id ? "true" : undefined}
                      className="studio-message"
                    >
                      <span className="studio-unread-dot" role="img" aria-label="Unread" aria-hidden={item.isRead} />
                      <span className="studio-message-content">
                        <span className="studio-message-top">
                          <span className="studio-message-sender" dir="auto">{item.name || item.email}</span>
                          <time dateTime={item.createdAt}>{formatReceived(item.createdAt)}</time>
                        </span>
                        <span className="studio-message-subject" dir="auto">{item.title || typeLabels[item.type]}</span>
                        <span className="studio-message-preview" dir="auto">{item.message}</span>
                        <span className="studio-message-meta">
                          <span className="studio-category-label">{typeLabels[item.type]}</span>
                          <span className="studio-delivery-badge">In-app</span>
                          <span>{statusLabels[item.status]}</span>
                        </span>
                      </span>
                    </Link>
                  </li>
                ))}
              </ul>
            )}
          </div>

          {listData && totalPages > 1 && (
            <footer className="studio-pagination" aria-label="Submissions pagination">
              <span>Page {formatCount(page)} of {formatCount(totalPages)}</span>
              <div>
                <StudioIconButton icon={ChevronLeft} label="Previous page" disabled={page <= 1} onClick={() => setPage((p) => p - 1)} />
                <StudioIconButton icon={ChevronRight} label="Next page" disabled={page >= totalPages} onClick={() => setPage((p) => p + 1)} />
              </div>
            </footer>
          )}
        </section>
        <div className="studio-splitter" aria-hidden="true" />

        <section className="studio-reader" aria-label="Submission reader">
          <div className="studio-reader-toolbar">
            <Link to={lockedType ? `/admin/submissions/type/${lockedType}` : "/admin/submissions"} className="studio-reader-back studio-text-link">
              <ArrowLeft size={17} aria-hidden="true" /> Back to list
            </Link>
            {detail && (
              <div className="studio-reader-actions">
                <StudioIconButton
                  icon={detail.isRead ? Mail : MailOpen}
                  label={detail.isRead ? "Mark as unread" : "Mark as read"}
                  disabled={busy}
                  onClick={() => void setRead({ id: detail._id, isRead: !detail.isRead })}
                />
                <StudioIconButton
                  icon={detail.isArchived ? ArchiveRestore : Archive}
                  label={detail.isArchived ? "Restore" : "Archive"}
                  disabled={busy}
                  onClick={() => void setArchivedMutation({ id: detail._id, isArchived: !detail.isArchived })}
                />
              </div>
            )}
          </div>

          <div className="studio-reader-scroll">
            {!id ? (
              <StudioState icon={MessageSquarePlus} title="Select a submission">
                Choose an in-app submission from the list to inspect details, create a ticket, or reply.
              </StudioState>
            ) : !validId || (!detail && detailQuery.isError) ? (
              <StudioState icon={MessageSquarePlus} title="Submission unavailable" retry={validId ? detailQuery.refetch : undefined} />
            ) : !detail || detailQuery.isLoading ? (
              <StudioSkeleton label="Loading submission" rows={4} />
            ) : (
              <StudioReveal key={detail._id} className="studio-letter">
                <div className="studio-letter-status">
                  <span className="studio-category-label">{typeLabels[detail.type]}</span>
                  <span className="studio-delivery-badge">In-app feedback</span>
                  <span className="studio-muted">Channel: {categoryLabel(detail.studioCategory)}</span>
                </div>

                <h2 dir="auto">{detail.title || typeLabels[detail.type]}</h2>

                <div className="studio-submission-toolbar">
                  <select
                    aria-label="Submission status"
                    className="studio-filter-select"
                    value={detail.status}
                    disabled={busy}
                    onChange={(e) => void updateStatus({ id: detail._id, status: e.target.value as SubmissionStatus })}
                  >
                    {(Object.keys(statusLabels) as SubmissionStatus[]).map((s) => (
                      <option key={s} value={s}>{statusLabels[s]}</option>
                    ))}
                  </select>

                  {detail.ticket ? (
                    <Link className="studio-button" to={`/admin/tickets/view/${detail.ticket._id}`}>
                      <Tickets size={15} aria-hidden="true" /> Ticket {detail.ticket.reference}
                    </Link>
                  ) : (
                    <button type="button" className="studio-button" disabled={busy} onClick={() => void handleCreateTicket()}>
                      <Tickets size={15} aria-hidden="true" /> Create support ticket
                    </button>
                  )}

                  <button type="button" className="studio-button studio-button-primary" onClick={openReply}>
                    <Reply size={15} aria-hidden="true" /> {replyOpen ? "Close reply" : "Reply"}
                  </button>
                </div>

                <dl className="studio-letter-meta">
                  <div>
                    <dt>From</dt>
                    <dd>
                      <span className="studio-letter-sender">
                        {detail.name && <strong dir="auto">{detail.name}</strong>}
                        <bdi>{detail.email}</bdi>
                      </span>
                      <StudioIconButton
                        icon={Copy}
                        label="Copy email"
                        onClick={() => {
                          void navigator.clipboard.writeText(detail.email);
                          dispatch(pushToast({ title: "Email copied", tone: "success" }));
                        }}
                      />
                    </dd>
                  </div>
                  <div>
                    <dt>Submitted</dt>
                    <dd>{formatReceived(detail.createdAt, true)}</dd>
                  </div>
                  {detail.emailDelivery && (
                    <div>
                      <dt>Emails</dt>
                      <dd>
                        User confirmation: {detail.emailDelivery.confirmationStatus ?? "pending"} · Admin alert: {detail.emailDelivery.adminNotificationStatus ?? "pending"}
                      </dd>
                    </div>
                  )}
                  {detail.metadata?.currentRoute && (
                    <div>
                      <dt>Context</dt>
                      <dd>{detail.metadata.currentRoute} · {detail.metadata.browser || ""} {detail.metadata.operatingSystem || ""}</dd>
                    </div>
                  )}
                </dl>

                <div className="studio-letter-body" dir="auto">{detail.message}</div>

                {detail.expectedBehavior && (
                  <div className="studio-submission-extra">
                    <h4>Expected behavior</h4>
                    <p dir="auto">{detail.expectedBehavior}</p>
                  </div>
                )}
                {detail.actualBehavior && (
                  <div className="studio-submission-extra">
                    <h4>Actual behavior</h4>
                    <p dir="auto">{detail.actualBehavior}</p>
                  </div>
                )}
                {detail.expectedBenefit && (
                  <div className="studio-submission-extra">
                    <h4>Expected benefit</h4>
                    <p dir="auto">{detail.expectedBenefit}</p>
                  </div>
                )}

                {detail.screenshot?.secureUrl && (
                  <div className="studio-submission-extra">
                    <h4>Screenshot</h4>
                    <a href={detail.screenshot.secureUrl} target="_blank" rel="noopener noreferrer" className="studio-text-link">
                      Open attached screenshot
                    </a>
                  </div>
                )}

                {replyOpen && (
                  <form className="studio-reply-box studio-composer" onSubmit={(e) => void handleSendReply(e)}>
                    <div className="studio-composer-field">
                      <label htmlFor="sub-reply-from">From</label>
                      <select
                        id="sub-reply-from"
                        value={replyFrom}
                        disabled={replyState.isLoading}
                        onChange={(e) => setReplyFrom(e.target.value as SupportSenderAddress)}
                      >
                        {(senderData?.senders ?? [
                          { email: "support@upwrite.dev", formatted: "Upwrite Support <support@upwrite.dev>" },
                          { email: "feedback@upwrite.dev", formatted: "Upwrite Feedback <feedback@upwrite.dev>" },
                          { email: "bugs@upwrite.dev", formatted: "Upwrite Bugs <bugs@upwrite.dev>" },
                          { email: "hello@upwrite.dev", formatted: "Upwrite <hello@upwrite.dev>" }
                        ]).map((s) => (
                          <option key={s.email} value={s.email}>{s.formatted}</option>
                        ))}
                      </select>
                    </div>
                    <div className="studio-composer-field">
                      <label htmlFor="sub-reply-subject">Subject</label>
                      <input
                        id="sub-reply-subject"
                        type="text"
                        value={replySubject}
                        disabled={replyState.isLoading}
                        onChange={(e) => setReplySubject(e.target.value)}
                      />
                    </div>
                    <div className="studio-composer-field">
                      <label htmlFor="sub-reply-body">Message</label>
                      <textarea
                        id="sub-reply-body"
                        rows={5}
                        value={replyText}
                        disabled={replyState.isLoading}
                        onChange={(e) => setReplyText(e.target.value)}
                        placeholder="Write your reply..."
                      />
                    </div>
                    {replyError && <p className="studio-composer-error" role="alert">{replyError}</p>}
                    <div className="studio-composer-actions-right">
                      <button type="button" className="studio-button" onClick={() => setReplyOpen(false)}>Cancel</button>
                      <button type="submit" className="studio-button studio-button-primary" disabled={replyState.isLoading}>
                        {replyState.isLoading ? "Sending..." : "Send reply"}
                      </button>
                    </div>
                  </form>
                )}

                {detail.conversation && (
                  <ConversationThread
                    detail={detail.conversation}
                    defaultFrom={suggestSenderForCategory(detail.studioCategory)}
                    defaultTo={[detail.email]}
                    defaultSubject={`Re: ${detail.title || typeLabels[detail.type]}`}
                    supportTicketId={detail.supportTicketId ?? undefined}
                    onReplySent={() => void detailQuery.refetch()}
                  />
                )}
              </StudioReveal>
            )}
          </div>
        </section>
      </div>
  );
}
