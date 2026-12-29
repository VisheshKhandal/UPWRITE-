# Upwrite Studio

## Local access

1. Use the existing Upwrite development configuration. The server needs its configured MongoDB connection and normal authentication secrets. Keep the environment files out of version control. For the default Vite proxy, the client can use `VITE_API_URL=/api/v1`. A direct API URL of `http://localhost:5000/api/v1` also works with the existing local CORS configuration.
2. From `server`, run `npm run dev`. From `client`, run `npm run dev`. Install dependencies with `npm ci` in each directory if needed.
3. Open [Upwrite Studio locally](http://localhost:5173/admin). Sign in through Upwrite with an administrator account. The regular Upwrite account menu also shows **Upwrite Studio** to administrators.
4. Use **Back to Upwrite** to return to the main application. **Studio** in the main account menu still opens Creator Studio.

### Provision the first administrator

Studio does not provision or promote users at startup. The configured database had inbound mail and no active administrator when checked. An authorized database operator should perform this procedure once, after confirming the intended account owner and database. Use a verified, active Upwrite account controlled by the intended administrator. If an account is needed, create and verify it through the normal Upwrite flow first. Set up two-factor authentication in Upwrite settings for the administrator account.

Connect through the authorized MongoDB shell or Atlas shell for the database configured in `server/.env`. Confirm the selected database using `db.getName()`. Obtain the intended user's exact MongoDB `_id` in that database and verify it privately with the account owner. Run this block as one operator during provisioning.

```javascript
const targetId = ObjectId("REPLACE_WITH_THE_CONFIRMED_USER_ID");
const eligible = {
  _id: targetId,
  role: "user",
  emailVerified: true,
  deletedAt: { $exists: false },
  suspendedAt: { $exists: false }
};

if (db.users.findOne({ role: "admin" }, { _id: 1 })) {
  throw new Error("An administrator already exists. Use your operator-controlled role management procedure.");
}
if (!db.users.findOne(eligible, { _id: 1 })) {
  throw new Error("The account is not an active, verified regular Upwrite user.");
}
const changed = db.users.updateOne(eligible, { $set: { role: "admin", updatedAt: new Date() } });
if (changed.modifiedCount !== 1) throw new Error("Administrator provisioning did not complete.");
db.refreshtokens.updateMany(
  { user: targetId, revokedAt: { $exists: false } },
  { $set: { revokedAt: new Date() } }
);
```

Sign out of the target account and sign in again to obtain a fresh administrator session. To revoke Studio access, an authorized operator can set the user back to `role: "user"` and revoke that user's refresh sessions. Studio checks the current role against MongoDB on every API request. Use an explicit account ID and keep credentials and user identifiers out of shared logs or screenshots.

## Architecture audit and implementation

| Area | Existing Upwrite foundation | Studio integration |
| --- | --- | --- |
| Application shell | React Router, lazy route modules, shared `RootLayout`, and Redux Toolkit | An independent `AdminRoute` and nested `AdminLayout` beneath the shared root. The ordinary protected route has development editor-preview behavior and is separate from the Studio guard. |
| Authentication | In-memory bearer access token, rotating HttpOnly refresh cookie, `AuthBootstrap`, MongoDB users, and `UserRole.ADMIN` | Studio checks the authenticated Redux user before rendering. The server checks the access token, current user role and account status, and the corresponding active refresh session. |
| Navigation | Responsive app shell, account menu, and Creator Studio at `/studio` | Administrator-only account entry, Studio overview and inbox navigation, and a Studio account menu with settings and sign-out. |
| Appearance | Document-level theme, surface and accent palettes, radius, density, contrast, reader size, line spacing, and motion preferences | Studio inherits the same tokens and follows the active appearance. The reader uses Upwrite’s body size and reading preferences. |
| Inbound email | Recipient classification, ingestion, stored plain text and sanitized HTML, attachment metadata, MongoDB, and an Express administration router | The existing data path powers read-only browsing and read/archive mutations. Recipient categories come from the stored `InboundEmail.category` values. |

### Routes

| Route | View |
| --- | --- |
| `/admin` | Overview with real totals, category counts, and recent active inbox mail |
| `/admin/inbox` | Unified active inbox |
| `/admin/inbox/:id` | Message reader with the inbox context |
| `/admin/support`, `/admin/feedback`, `/admin/bugs`, `/admin/general`, `/admin/unclassified` | Recipient category views |
| `/admin/unread`, `/admin/archived` | Unread active mail and archived mail |
| `/admin/:folder/:id` | Reader within any supported folder, preserving category, read status, and page |

### Components and services

- `client/src/routes/AdminRoute.tsx` protects Studio. `AppRouter.tsx` mounts its lazy route modules. `TopBar.tsx` adds the administrator entry. `PublicOnlyRoute.tsx` and the login OAuth entry preserve direct Studio destinations through sign-in. The existing toast viewport has a Studio-specific placement below the workspace controls.
- `client/src/pages/admin/` contains `AdminLayout`, `AdminOverview`, `AdminInbox`, `AdminReader`, shared interaction components in `StudioUi`, folder definitions in `studioNavigation`, and scoped styling in `studio.css`.
- `client/src/features/admin/adminApi.ts` defines Studio queries and mutations. The store aborts and clears Studio requests on logout, authorization failure, or session replacement. The shared `baseApi` coordinates concurrent refresh requests.
- `server/src/routes/adminInboundEmails.routes.ts` applies authentication and live role and session checks before all five handlers. The service limits list and detail fields, escapes search input, and uses stable ordering for pagination. The auth service issues an administrator access token tied to its refresh session. The profile service applies an explicit field allowlist in addition to request validation.

### Design system

Studio uses [the original Upwrite PNG](client/public/UPWRITE%20logo.png) through the existing `BrandLogo` component, the Inter/system font stack, and Lucide icons. Default light and dark values come from Upwrite’s Botanical Charcoal and Mint theme.

| Token | Light | Dark |
| --- | --- | --- |
| `--bg-canvas` | `#f6f7f6` | `#0d0f0e` |
| `--bg-surface` | `#ffffff` | `#141716` |
| `--bg-surface-subtle` | `#eef1ef` | `#1a1e1d` |
| `--border-subtle` | `#dfe4e1` | `#232927` |
| `--text-primary` | `#121615` | `#eef2f0` |
| `--text-secondary` | `#3d4643` | `#b8c2be` |
| `--text-muted` | `#56615d` | `#94a09b` |
| `--accent-primary` | `#246b53` | `#45b28d` |
| `--accent-text` | `#21634d` | `#63c7a5` |

The UI uses the existing `--space-1` through `--space-10` spacing scale, `--radius-sm/md/lg`, `--control-sm/md/lg`, and the app’s `--focus-ring`. Sidebar, selection, and reading transitions use the shared 140 ms, 180 ms, and 240 ms motion durations. The desktop message split supports pointer and keyboard resizing. At widths below 960 px, the inbox and reader occupy separate full-width views.

### API and handling private data

All paths below extend `/api/v1/admin/inbound-emails`. Responses use the app’s existing `data` envelope.

| Request | Studio usage |
| --- | --- |
| `GET /` | Fetch 20 messages per page with optional `category`, `isRead`, `isArchived`, and `search`. Search matches literal text in sender name, sender email, subject, or preview. |
| `GET /summary` | Calculate total received from active and archived counts. Unread and category counts cover active mail. |
| `GET /:id` | Fetch a single message and attachment metadata. The API returns plain text without the stored HTML or attachment identifiers. |
| `PATCH /:id/read` | Send `{ isRead }`. The reader applies an optimistic change, rolls it back on failure, and invalidates affected data. |
| `PATCH /:id/archive` | Send `{ isArchived }`. Studio confirms the write before reflecting it, and refreshes the list and counts. |

The API returns `Cache-Control: no-store, private`, including authorization failures. Studio uses a separate, non-persisted Redux cache and disables Redux DevTools history for the store. Workbox caches the public application shell only. The reader displays text nodes and attachment metadata. Studio does not render email HTML or provide attachment downloads. Search terms stay in memory and are sent only as API query parameters. Express omits administration URLs from request logs.

## Verification

| Check | Result |
| --- | --- |
| Configured MongoDB | Read-only checks passed for summary, paginated list, stored recipient category, escaped literal search, and projected message detail. Existing messages and accounts were left unchanged. |
| Chromium with isolated MongoDB | Verified guest redirect, administrator sign-in and direct message reload, ordinary-user UI and API denial, real API counts, search and filters, pagination, reader navigation, read/unread and archive/restore, and refresh-token recovery. Verified expired-session and logout cache cleanup. |
| Browser rendering | Exercised 1,440 px desktop and 768, 390, and 320 px viewport widths. Verified split resizing by keyboard, list focus movement, compact-width reader controls, mobile return navigation, light and dark themes, and reduced motion. Synthetic HTML-like text stayed inert, generated no tracking request, and attachments appeared as metadata. |
| TypeScript and production builds | Client and server passed. Vite reported a bundle-size warning for the main bundle. |
| Automated server tests | 51 passed. Inbound coverage includes HTTP role enforcement, revoked sessions, demotion, cache headers, escalation prevention, and raw webhook handling. |
| Automated client tests | 77 passed. One pre-existing test failed because the unchanged What’s New title “A better place to pick up your reading day” contains nine words where the test allows six to eight. |

## Scope and next phase

- Studio polls existing MongoDB data every 60 seconds while the applicable view is open and focused. Manual refresh also reads MongoDB. The prior historical import and eventual webhook activation determine when new messages enter MongoDB.
- Read status changes explicitly through the reader controls. Previous and next operate within the current result page. The existing API caps browsing at 1,000 pages per filter. Search covers the stored preview, not the full message body.
- After production webhook activation is authorized, verify delivery against the production configuration before relying on the inbox for live operations. Future ticket and audit workflows should build on the protected Studio shell and use explicit, separately authorized APIs.
