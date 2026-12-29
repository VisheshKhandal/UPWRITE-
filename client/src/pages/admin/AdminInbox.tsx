import { Archive, ChevronLeft, ChevronRight, CircleAlert, Inbox, Paperclip, RefreshCw, Search, X } from "lucide-react";
import { useCallback, useEffect, useRef, useState, type CSSProperties, type KeyboardEvent } from "react";
import { Link, Navigate, useLocation, useNavigate, useParams, useSearchParams } from "react-router-dom";
import { useStudioMessagesQuery } from "../../features/admin/adminApi";
import { useStudioContext } from "./AdminLayout";
import AdminReader from "./AdminReader";
import { categories, categoryLabel, findFolder, folderPath, formatCount, formatReceived } from "./studioNavigation";
import { StudioIconButton, StudioSkeleton, StudioState } from "./StudioUi";

const PAGE_SIZE = 20;
const MAX_PAGE = 1000;

export default function AdminInbox() {
  const { folder: folderId = "", id } = useParams();
  const folder = findFolder(folderId);
  if (!folder || !folder.id) return <Navigate to="/admin" replace />;
  return <InboxWorkspace folder={folder} id={id} />;
}

function InboxWorkspace({ folder, id }: {
  folder: NonNullable<ReturnType<typeof findFolder>>;
  id?: string;
}) {
  const { search, setSearch, refreshSummary } = useStudioContext();
  const [draft, setDraft] = useState(search);
  const [params, setParams] = useSearchParams();
  const navigate = useNavigate();
  const { state: navigationState } = useLocation();
  const listScroll = useRef<HTMLDivElement>(null);
  const searchField = useRef<HTMLInputElement>(null);
  const previousSelection = useRef<string | undefined>(id);
  const splitPane = useRef<HTMLDivElement>(null);
  const [listWidth, setListWidth] = useState(36);
  const [dragging, setDragging] = useState(false);

  const archived = folder.id === "archived";
  const status = folder.id === "unread" ? "unread" : params.get("status") ?? "";
  const category = folder.category ?? categories.find((item) => item.category === params.get("category"))?.category;
  const requestedPage = Number(params.get("page") ?? 1);
  const page = Number.isInteger(requestedPage) ? Math.min(MAX_PAGE, Math.max(1, requestedPage)) : 1;
  const list = useStudioMessagesQuery({
    page,
    limit: PAGE_SIZE,
    category,
    isArchived: archived,
    isRead: status === "unread" ? false : status === "read" ? true : undefined,
    search: search || undefined
  }, { pollingInterval: 60000, skipPollingIfUnfocused: true });
  const result = list.currentData;
  const totalPages = Math.min(MAX_PAGE, result?.pagination.totalPages ?? 1);
  const path = folderPath(folder.id);
  const query = params.size ? `?${params.toString()}` : "";
  const backTo = `${path}${query}`;
  const messagePath = (messageId: string) => `${path}/${messageId}${query}`;

  const commitSearch = useCallback((value: string) => {
    if (value === search) return;
    setSearch(value);
    if (params.has("page")) {
      const nextParams = new URLSearchParams(params);
      nextParams.delete("page");
      setParams(nextParams, { replace: true });
    }
  }, [params, search, setParams, setSearch]);

  useEffect(() => {
    const timeout = window.setTimeout(() => commitSearch(draft.trim()), 300);
    return () => window.clearTimeout(timeout);
  }, [commitSearch, draft]);

  useEffect(() => {
    if (!result || page <= totalPages) return;
    const nextParams = new URLSearchParams(params);
    if (totalPages === 1) nextParams.delete("page");
    else nextParams.set("page", String(totalPages));
    setParams(nextParams, { replace: true });
  }, [page, params, result, setParams, totalPages]);

  useEffect(() => {
    if (listScroll.current) listScroll.current.scrollTop = 0;
  }, [folder.id, page, search, status, category]);

  useEffect(() => {
    const formerId = previousSelection.current;
    previousSelection.current = id;
    if (!id && formerId && window.matchMedia("(max-width: 959px)").matches) {
      const row = [...(listScroll.current?.querySelectorAll<HTMLAnchorElement>("[data-message]") ?? [])]
        .find((anchor) => anchor.dataset.message === formerId);
      (row ?? searchField.current)?.focus();
    }
  }, [id]);

  const updateFilter = (name: "status" | "category" | "page", value: string) => {
    const nextParams = new URLSearchParams(params);
    if (name !== "page") nextParams.delete("page");
    if (value && (name !== "page" || value !== "1")) nextParams.set(name, value);
    else nextParams.delete(name);
    const serialized = nextParams.toString();
    navigate({ pathname: path, search: serialized }, { preventScrollReset: true });
  };

  const moveListFocus = (event: KeyboardEvent<HTMLDivElement>) => {
    if (!(event.target instanceof HTMLAnchorElement) || !event.target.dataset.message) return;
    const anchors = Array.from(event.currentTarget.querySelectorAll<HTMLAnchorElement>("[data-message]"));
    const index = anchors.indexOf(event.target);
    const targets = { ArrowUp: index - 1, ArrowDown: index + 1, Home: 0, End: anchors.length - 1 };
    if (!Object.prototype.hasOwnProperty.call(targets, event.key)) return;
    event.preventDefault();
    anchors[targets[event.key as keyof typeof targets]]?.focus();
  };

  const resize = (width: number) => setListWidth(Math.min(57, Math.max(26, width)));
  const filtered = Boolean(search || status && folder.id !== "unread" || category && !folder.category);
  const selectedIndex = result?.items.findIndex((item) => item._id === id) ?? -1;
  const before = selectedIndex > 0 ? result?.items[selectedIndex - 1] : undefined;
  const after = selectedIndex >= 0 ? result?.items[selectedIndex + 1] : undefined;
  const selectMessage = (messageId: string) => navigate(messagePath(messageId), {
    replace: true, preventScrollReset: true, state: navigationState
  });
  const pagination = result?.pagination;
  const count = pagination?.total ?? 0;

  return (
    <div
      ref={splitPane}
      className="studio-inbox"
      data-reading={Boolean(id)}
      data-dragging={dragging}
      style={{ "--studio-list-width": `${listWidth}%` } as CSSProperties}
    >
      <section className="studio-list-pane" aria-labelledby="studio-folder-title">
        <div className="studio-inbox-heading">
          <div>
            <h1 id="studio-folder-title">{folder.label}</h1>
            <p role="status">{pagination ? `${formatCount(count)} ${count === 1 ? "message" : "messages"}` : "Received mail"}</p>
          </div>
          <StudioIconButton
            icon={RefreshCw}
            label="Refresh inbox"
            disabled={list.isFetching}
            onClick={() => { void list.refetch(); refreshSummary(); }}
          />
        </div>
        <div className="studio-filters">
          <form role="search" onSubmit={(event) => { event.preventDefault(); commitSearch(draft.trim()); }}>
            <Search size={17} aria-hidden="true" />
            <input
              ref={searchField}
              type="search"
              aria-label="Search messages"
              placeholder="Search messages"
              value={draft}
              maxLength={120}
              autoComplete="off"
              spellCheck={false}
              onChange={(event) => setDraft(event.target.value)}
            />
            {draft && <StudioIconButton icon={X} label="Clear search" onClick={() => { setDraft(""); commitSearch(""); searchField.current?.focus(); }} />}
          </form>
          <div className="studio-filter-selects">
            {folder.id !== "unread" && (
              <select aria-label="Read status" value={status} onChange={(event) => updateFilter("status", event.target.value)}>
                <option value="">Any status</option><option value="unread">Unread</option><option value="read">Read</option>
              </select>
            )}
            {!folder.category && (
              <select aria-label="Recipient category" value={category ?? ""} onChange={(event) => updateFilter("category", event.target.value)}>
                <option value="">All categories</option>
                {categories.map((item) => <option value={item.category} key={item.id}>{item.label}</option>)}
              </select>
            )}
          </div>
        </div>
        <div className="studio-list-scroll" ref={listScroll} onKeyDown={moveListFocus}>
          {list.isError && !result ? (
            <StudioState icon={CircleAlert} title="Inbox could not load" retry={list.refetch} />
          ) : !result ? (
            <StudioSkeleton label="Loading messages" rows={6} />
          ) : !result.items.length ? (
            <StudioState
              icon={archived ? Archive : filtered ? Search : Inbox}
              title={filtered ? "No matching messages" : archived ? "Nothing archived" : folder.id === "unread" ? "You’re all caught up" : "No messages here yet"}
            >
              {filtered ? "Try a different search or change the filters." : archived ? "Messages you archive will appear here." : folder.id === "unread" ? "You have no unread messages in this view." : "Messages will appear here as they are received."}
            </StudioState>
          ) : (
            <>
              {list.isError && <p className="studio-inline-notice" role="status">Inbox could not refresh. <button type="button" onClick={list.refetch}>Try again</button></p>}
              <ul className="studio-message-list">
                {result.items.map((item) => (
                  <li key={item._id}>
                    <Link
                      to={messagePath(item._id)}
                      data-message={item._id}
                      data-unread={!item.isRead}
                      aria-current={id === item._id ? "true" : undefined}
                      preventScrollReset
                      state={id ? navigationState : { studioList: backTo }}
                      replace={Boolean(id)}
                      className="studio-message"
                    >
                      <span className="studio-unread-dot" role="img" aria-label="Unread" aria-hidden={item.isRead} />
                      <span className="studio-message-content">
                        <span className="studio-message-top">
                          <span className="studio-message-sender" dir="auto" title={item.fromEmail}>{item.fromName || item.fromEmail}</span>
                          <time dateTime={item.receivedAt}>{formatReceived(item.receivedAt)}</time>
                        </span>
                        <span className="studio-message-subject" dir="auto">{item.subject || "(No subject)"}</span>
                        <span className="studio-message-preview" dir="auto">{item.snippet || "No message preview"}</span>
                        <span className="studio-message-meta">
                          <span className="studio-category-label">{categoryLabel(item.category)}</span>
                          {Boolean(item.attachments?.length) && <span className="studio-message-attachment"><Paperclip size={13} aria-hidden="true" />{item.attachments.length}<span className="sr-only"> attachments</span></span>}
                        </span>
                      </span>
                    </Link>
                  </li>
                ))}
              </ul>
            </>
          )}
        </div>
        {pagination && count > 0 && (
          <footer className="studio-pagination" aria-label="Inbox pagination">
            <span>{formatCount((page - 1) * PAGE_SIZE + 1)}–{formatCount(Math.min(page * PAGE_SIZE, count))} of {formatCount(count)}</span>
            <div>
              <StudioIconButton icon={ChevronLeft} label="Previous page" disabled={page <= 1} onClick={() => updateFilter("page", String(page - 1))} />
              <StudioIconButton icon={ChevronRight} label="Next page" disabled={page >= totalPages} onClick={() => updateFilter("page", String(page + 1))} />
            </div>
          </footer>
        )}
      </section>
      <div
        className="studio-splitter"
        role="separator"
        aria-label="Resize message list"
        aria-orientation="vertical"
        aria-valuemin={26}
        aria-valuemax={57}
        aria-valuenow={listWidth}
        tabIndex={0}
        onPointerDown={(event) => { event.currentTarget.setPointerCapture(event.pointerId); setDragging(true); }}
        onLostPointerCapture={() => setDragging(false)}
        onPointerMove={(event) => {
          const bounds = splitPane.current?.getBoundingClientRect();
          if (bounds && event.currentTarget.hasPointerCapture(event.pointerId)) {
            resize(Math.round((event.clientX - bounds.left) / bounds.width * 100));
          }
        }}
        onKeyDown={(event) => {
          if (event.key !== "ArrowLeft" && event.key !== "ArrowRight") return;
          event.preventDefault();
          resize(listWidth + (event.key === "ArrowLeft" ? -3 : 3));
        }}
      />
      <AdminReader
        id={id}
        backTo={backTo}
        useHistoryBack={navigationState?.studioList === backTo}
        previous={before && (() => selectMessage(before._id))}
        next={after && (() => selectMessage(after._id))}
      />
    </div>
  );
}
