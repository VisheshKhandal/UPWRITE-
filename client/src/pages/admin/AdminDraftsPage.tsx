import { ChevronLeft, ChevronRight, CircleAlert, FileEdit, RefreshCw, Trash2 } from "lucide-react";
import { useState } from "react";
import { useAppDispatch } from "../../app/hooks";
import {
  useDiscardSupportDraftMutation,
  useDraftEmailsQuery,
  type OutboundEmailItem
} from "../../features/admin/communicationsApi";
import { pushToast } from "../../features/ui/uiSlice";
import { getErrorMessage } from "../../utils/errors";
import { formatCount, formatReceived } from "./studioNavigation";
import { StudioIconButton, StudioReveal, StudioSkeleton, StudioState } from "./StudioUi";
import { SupportComposerModal } from "./SupportComposerModal";

export default function AdminDraftsPage() {
  const [page, setPage] = useState(1);
  const [editingDraft, setEditingDraft] = useState<OutboundEmailItem | null>(null);
  const dispatch = useAppDispatch();

  const query = useDraftEmailsQuery({ page, limit: 20 });
  const [discardDraft, discardState] = useDiscardSupportDraftMutation();
  const data = query.currentData;
  const totalPages = data?.pagination.totalPages ?? 1;

  const handleDiscard = async (id: string) => {
    try {
      await discardDraft(id).unwrap();
      dispatch(pushToast({ title: "Draft discarded", tone: "success" }));
    } catch (err) {
      dispatch(pushToast({ title: getErrorMessage(err, "Could not discard draft"), tone: "error" }));
    }
  };

  return (
    <StudioReveal className="studio-overview">
      <div className="studio-page-heading">
        <div>
          <h1>Drafts</h1>
          <p>Saved outgoing support emails and replies ready to finish and send.</p>
        </div>
        <div className="studio-heading-actions">
          <StudioIconButton icon={RefreshCw} label="Refresh drafts" disabled={query.isFetching} onClick={() => void query.refetch()} />
        </div>
      </div>

      <section className="studio-panel">
        {!data && query.isError ? (
          <StudioState icon={CircleAlert} title="Drafts could not load" retry={query.refetch} />
        ) : !data || query.isLoading ? (
          <StudioSkeleton label="Loading drafts" rows={4} />
        ) : !data.items.length ? (
          <StudioState icon={FileEdit} title="No saved drafts">
            Save a draft from Compose or Reply to continue working on it later.
          </StudioState>
        ) : (
          <>
            <ul className="studio-sent-list">
              {data.items.map((item) => (
                <li key={item._id} className="studio-sent-row">
                  <div className="studio-sent-main">
                    <div className="studio-sent-top">
                      <strong dir="auto">{item.subject || "(No subject)"}</strong>
                      <span className="studio-delivery-badge studio-delivery-draft">Draft</span>
                    </div>
                    <p className="studio-muted">
                      From <bdi>{item.fromAddress}</bdi> →{" "}
                      <bdi>{item.to.length ? item.to.join(", ") : "No recipient yet"}</bdi>
                    </p>
                    {item.snippet && <p className="studio-sent-snippet" dir="auto">{item.snippet}</p>}
                  </div>
                  <div className="studio-sent-actions">
                    <time dateTime={item.updatedAt}>{formatReceived(item.updatedAt)}</time>
                    <div className="studio-sent-buttons">
                      <button type="button" className="studio-button studio-button-primary" onClick={() => setEditingDraft(item)}>
                        Resume
                      </button>
                      <button
                        type="button"
                        className="studio-button"
                        disabled={discardState.isLoading}
                        onClick={() => void handleDiscard(item._id)}
                      >
                        <Trash2 size={14} aria-hidden="true" /> Discard
                      </button>
                    </div>
                  </div>
                </li>
              ))}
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

      <SupportComposerModal
        open={Boolean(editingDraft)}
        initialDraft={editingDraft}
        onClose={() => setEditingDraft(null)}
      />
    </StudioReveal>
  );
}
