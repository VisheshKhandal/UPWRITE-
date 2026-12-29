# Upwrite Studio Phase 2

## Local access

1. From `server`, run `npm run dev`. From `client`, run `npm run dev`. Use the existing Upwrite environment configuration.
2. Sign in as an administrator and select **Upwrite Studio** from the account menu, or open [Tickets locally](http://localhost:5173/admin/tickets).
3. Open a support, feedback, or bug report email in Studio and choose **Create ticket**. Existing associations show **Open ticket**. Within a ticket, **Original email** returns to the inbox reader.
4. Use the **Tickets** section for status queues. Search covers ticket reference, subject, contact name, and email. Use the category, priority, and ownership filters to narrow the queue.

Use a development database to exercise conversion and workflow changes. The application points at the database configured in the server environment.

## Architecture

The existing Studio guard, layout, in-memory RTK Query cache, access-token refresh, appearance preferences, navigation components, and plain-text email reader remain the foundation. The Phase 1 live administrator/session check now lives in `studioAccess.ts` and wraps both Express routers. The existing `InboundEmail` and `InboundWebhookEvent` models remain the ingestion records.

| File or component | Role |
| --- | --- |
| `SupportTicket.ts` | Ticket identity, contact and category, original email and linked email IDs, assignment, status and priority, revision, timestamps, private notes, and activity |
| `supportTickets.service.ts` | Conversion, workflow rules, optimistic concurrency, private history, search, and summaries |
| `supportTicketConversation.ts` | Header-based candidate discovery, minimal message projection, and server-side verification before manual linking |
| `supportTickets.routes.ts`, `supportTickets.controller.ts`, `supportTicket.validation.ts` | Protected endpoints, response contracts, and validated inputs |
| `ticketApi.ts` | Injects ticket endpoints into the existing private Studio RTK Query slice. Priority edits are optimistic and roll back on failure. Successful writes and conflicts trigger refreshes. |
| `TicketListPage`, `TicketDetailPage` | Filtered queues, ticket detail, workflow controls, keyboard-accessible tabs, and responsive layouts |
| `TicketConversationPanel`, `TicketHistoryPanels`, `ReaderTicketAction` | Plain-text email history, reviewed linking, private notes, audit timeline, and inbox conversion |
| `AdminLayout`, `AdminOverview` | Ticket navigation and real status totals alongside the inbox |

### Data model and concurrency

- `SupportTicket.reference` is a unique `UW-XXXX-XXXX` reference. The service retries reference collisions. It awaits model index initialization before conversion and linking.
- `originalEmail` has a unique index. `messageIds` includes the source email and has a unique multikey index so one inbound email can belong to only one ticket. Concurrent conversion requests for the same email return the winning ticket.
- Every mutation requires the current `revision`. Ticket fields, activity, and revision advance atomically within one MongoDB document. A stale revision returns HTTP 409. Modifier inputs do not accept an actor, timestamp, or arbitrary fields from the client.
- The service verifies that an assignee is an active administrator. Assignment does not grant permissions. Activity records the authenticated actor, event time, and relevant change. Private notes have their own schema, author, and timestamp. List, detail, activity, and conversation payloads omit note bodies.
- Status, assignee, category, and recently updated indexes support queue queries. Read/unread and archive flags stay on email documents.

### Workflow

| Status | Allowed next statuses |
| --- | --- |
| Open | In progress, Waiting for user, Resolved |
| In progress | Open, Waiting for user, Resolved |
| Waiting for user | Open, In progress, Resolved |
| Resolved | Open, Closed |
| Closed | Open |

Priority can be Low, Normal, High, or Urgent. Resolution and closure set their corresponding timestamps. Reopening clears both current timestamps and leaves the historical events in the timeline.

### Conversation and privacy

Studio matches the stored Internet Message-ID or Message-ID against In-Reply-To and References within the same recorded sender address. Subjects and sender address alone never match a conversation. Header and sender matches are unverified suggestions. An administrator reviews and links a candidate explicitly, and the server checks the evidence and ticket membership again. Mail bodies render as text and use the existing protected inbox endpoint.

Every ticket route enforces the token role, current database role, and active refresh-session record. API responses use `Cache-Control: no-store, private`. The Studio API cache is cleared on logout, account changes, or session rejection. Search terms stay in memory and are omitted from page URLs. Express excludes administrative request URLs from its access log.

## Routes and API contracts

- `/admin/tickets` is the full queue.
- `/admin/tickets/status/:status` accepts `open`, `in_progress`, `waiting_for_user`, `resolved`, or `closed`.
- `/admin/tickets/view/:id` opens the ticket. Queue filters and page remain available through **Back to tickets**.

All paths below are relative to `/api/v1/admin/tickets` and use the existing API `data` envelope. IDs are MongoDB ObjectIds.

| Method and path | Parameters and result |
| --- | --- |
| `GET /` | `page`, `limit`, optional `search`, `status`, `priority`, `category`, `assignedTo`. Returns items and pagination. `assignedTo=unassigned` filters unassigned tickets. |
| `POST /` | `{ emailId }`. Returns the ticket ID and reference. HTTP 201 for a new ticket and HTTP 200 for an existing association. |
| `GET /summary` | Returns total tickets, counts by status, and active unassigned count. |
| `GET /assignees` | Returns active administrator IDs, names, and usernames. |
| `GET /by-email/:id` | Returns the associated ticket ID and reference or `null`. |
| `GET /:id` | Returns ticket details, revision, and allowed next statuses. |
| `PATCH /:id/status` | `{ revision, status }`. Returns updated detail. |
| `PATCH /:id/priority` | `{ revision, priority }`. Returns updated detail. |
| `PATCH /:id/assignment` | `{ revision, assignedTo }`. Send `null` to unassign. |
| `GET /:id/notes` | `page` and `limit`. Returns private notes with authors and timestamps. |
| `POST /:id/notes` | `{ revision, body }`. Returns updated detail without the note body. |
| `GET /:id/activity` | `page` and `limit`. Returns audit events with actors and timestamps. |
| `GET /:id/conversation` | Returns linked inbound email summaries and candidate summaries. |
| `POST /:id/conversation` | `{ revision, emailId }`. Links a reviewed candidate and returns updated detail. |

## Run the tests locally

Start a dedicated MongoDB instance bound to `127.0.0.1`, with a separate data directory and port. The fixture rejects non-loopback URLs and uses a randomly named database that it drops on teardown. It disables real mail credentials and uses synthetic accounts and messages.

```powershell
cd server
$env:STUDIO_TEST_MONGO_URL = "mongodb://127.0.0.1:27216"
node --import tsx --test tests/supportTickets.test.mjs
```

The browser test uses Playwright and Chromium. With Playwright available locally, run the following from `server`. If it lives in a separate test installation, set `STUDIO_PLAYWRIGHT_MODULE` to that module directory. The script starts its own loopback API and Vite instance. Set `STUDIO_CHROMIUM_PATH` only when using an existing Chromium executable instead of Playwright’s installation.

```powershell
node --import tsx tests/studioTickets.browser.mjs
```

## Limits and next phase

Ticket conversion is manual for support, feedback, and bug reports. Conversation discovery currently covers inbound mail and exact stored header matches. Missing or malformed identifiers may prevent discovery. Each ticket supports up to 100 linked messages, 250 private notes, and 2,000 activity events to keep atomic single-document writes bounded. The API rejects writes at those limits and preserves existing history.

For two-way communication, introduce an explicitly authorized outbound message path with the official sending identities, persisted outbound Message-IDs, and idempotent sending. Keep public conversation records and private notes in separate read models when adding reply tools. Move notes and activity to paginated event collections if operational volume requires higher per-ticket limits.
