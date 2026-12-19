# Upwrite resume review and handoff

Reviewed: 6 November 2026. Scope: supplied resume PDF, reference screenshot, and the current Upwrite client/server source. This is a source-backed resume review, not a complete security audit or production certification. No application source was changed.

## Recommended project entry

**Upwrite | Full-Stack Knowledge Sharing & Learning Platform**  
**React, TypeScript, Redux Toolkit, Node.js, Express.js, MongoDB, OpenRouter, Gemini**  
Date supplied in existing resume: June 2026. Project repository and deployment URLs still need to be supplied/verified; do not substitute the GitHub profile for a project repository.

- Built a full-stack publishing platform with Markdown editing, local draft autosave, personalized feeds, and bookmark collections using React, TypeScript, Express.js, and MongoDB.
- Implemented JWT authentication with refresh-token rotation, bcrypt password hashing, HTTP-only cookies, session revocation, and security-event logging.
- Integrated OpenRouter and optional Gemini fallback for article summaries, contextual Q&A, translation, and flashcard generation, with response caching and rate-limit handling.
- Developed passage-linked highlights, private notes, and synchronized reading progress, alongside flashcard review scheduling to support continued learning.

Keep four concise bullets. A role-specific alternative for a frontend role: "Managed server state with RTK Query caching, optimistic follow/unfollow updates with rollback, and automatic access-token refresh."

## Existing resume claims to revise

| Existing claim | Evidence and decision |
| --- | --- |
| Approximately 40% fewer API calls | No before/after benchmark located. Remove the percentage unless a reproducible measurement is supplied. |
| RTK Query normalized caching | Query caching and tag invalidation exist, but no application entity-normalization layer was found. Say RTK Query caching. |
| 3-layer authentication / full authentication lifecycle | Arbitrary layer count; password reset explicitly returns HTTP 501. Describe concrete implemented mechanisms. |
| Improved read performance through feed/search indexes | Index definitions exist, but performance improvement is not measured. Search uses regular expressions; feed pagination occurs after loading matching records. Avoid measured/scalable performance claims. |
| Adaptive flashcard generation | Generation uses article prompts. Review scheduling changes based on user ratings; this is distinct from adaptive generation. Say flashcard generation and review scheduling. |
| 8+ collections / 20+ components | Counts undersell or distract from actual capabilities and become stale. Prefer user-facing features and technical mechanisms. |
| Real-time systems | No WebSocket implementation found in this Upwrite source. Attendance claims require its own source or evidence. |

## Implementation review: strengths and limitations

1. **Publishing and ownership:** article draft/publish/edit/delete flows, owner checks, slug generation and MongoDB indexes exist (`server/src/services/article.service.ts`, `server/src/models/Article.ts`). Editor autosaves locally after 800 ms and offers version snapshots (`client/src/components/article/ArticleEditor.tsx:175`). Do not call this automatic cloud saving.
2. **Authentication:** token hashing, refresh rotation, bcrypt cost 12, HTTP-only refresh cookie, OAuth identity checks, session management and security events exist. Password recovery is incomplete (`server/src/services/auth.service.ts:292`), and login does not enforce the configured TOTP setting even though setup exists (`server/src/services/settings.service.ts:206`, `server/src/services/auth.service.ts:158`). Do not claim complete MFA protection.
3. **Session semantics and concurrency:** revocation invalidates refresh records, while access-token middleware checks JWT validity without session lookup (`server/src/middleware/auth.ts`). Existing access tokens can remain valid until expiry. Client refresh requests have no shared in-flight lock (`client/src/services/baseApi.ts:31`); server rotation reads and revokes in separate operations (`server/src/services/auth.service.ts:240`). Concurrent refresh races are a code-review risk, not a reproduced production incident.
4. **AI:** OpenRouter is primary; Gemini is attempted when `allowFallback` is true. Quota errors can be surfaced for user action. Local fallback extracts sentences and cannot provide actual translation or reliable arbitrary question answering (`server/src/services/ai.service.ts`). It must not be described as equivalent AI service availability.
5. **AI cache correctness:** cache hits always label the provider as OpenRouter, even for cached Gemini/local results (`server/src/services/ai.service.ts:293`). Cache entries store no provider. The in-memory map has no size bound or periodic expiry eviction, and provider fetches have no explicit timeout. These are implementation limitations; distributed caching and guaranteed failover are unsupported claims.
6. **Feed/search scale:** latest/trending queries load all matching posts/articles and sort/slice in application memory (`server/src/services/feed.service.ts:20`, `:97`). Search uses case-insensitive regular expressions instead of the declared text index (`server/src/services/search.service.ts:14`). Index presence alone does not prove performance or scale.
7. **Reader reliability:** highlights and private notes enforce user/article checks; progress writes guard against stale updates. Local reading progress, passage anchors and throttled sync are implemented (`server/src/controllers/learning.controller.ts`, `client/src/components/article/useReaderProgress.ts`). Existing tests cover selected ownership and race cases with mocks.
8. **Learning API validation:** flashcard/study-pack write routes lack the explicit Zod request schemas used by notes/progress. Some updates spread `req.body` into `$set`, including schema-known ownership fields (`server/src/controllers/learning.controller.ts:79`, `:87`, `:99`, `:106`; `server/src/routes/learning.routes.ts`). Owner-filtered lookup does not make the update payload safe. Add field allowlists and related-resource ownership validation before claiming uniformly validated APIs.
9. **Draft isolation:** article draft/history localStorage keys use article ID or `new`, without user ID (`client/src/components/article/ArticleEditor.tsx:63`, `client/src/utils/draftHistory.ts:11`). Account switching in the same browser can expose another local new-article draft. Reader-note drafts are separately user-scoped. Do not describe all local storage as isolated per user.
10. **Flashcard scheduling:** user ratings change the next interval using fixed multipliers (`client/src/features/flashcards/flashcardsApi.ts:19`). An ease factor is updated but not used by the interval formula. Describe simple rating-based review scheduling, not SM-2 or a validated adaptive algorithm.
11. **PWA scope:** service worker configuration caches the application shell, not private API responses (`client/vite.config.ts`). Local drafts and offline shell support do not imply fully offline server features.
12. **Other implemented areas:** Cloudinary uploads, follow/unfollow optimistic patches with rollback, collections, comments and notifications are present. Contact submissions persist before email delivery, with failure status recorded. These support the project description but do not need separate resume bullets.

## Checks performed

- Client: `npm run typecheck` passed; reader tests 8/8; dock tests 26/26.
- Server: `npm run typecheck` passed; reader tests 5/5.
- Total: 39 existing tests passed. Server emitted a Mongoose warning about the reserved `collection` schema pathname.
- Tests are focused unit/mocked-controller tests, not a live MongoDB integration suite or a comprehensive authentication audit.
- No provider calls, live deployment verification, database integration, browser acceptance test, or throughput benchmark was performed.
- Existing PDF text and embedded URLs were extracted, and its rendered page was visually reviewed. Reference screenshot was visually reviewed.

## Personal facts carried forward from the supplied resume

These are user-supplied resume facts, not independently verified credentials.

- Name: Vishesh Khandal
- Phone: +91-9256771844
- Email: visheshkhandal2007@gmail.com
- Location: Jaipur, India
- LinkedIn: https://www.linkedin.com/in/vishesh-khandal-451826310
- GitHub: https://github.com/VisheshKhandal
- Education: JECRC Foundation, Jaipur; B.Tech in Electronics & Communication Engineering; 2024-2028; CGPA 8.2/10.
- School: Senior Secondary, RBSE, 80%, 2023; Secondary, RBSE, 73%, 2021. Can be condensed if space is needed.
- Training: Internshala, Full Stack Web Development with AI, Industrial Training (Remote), May-July 2026. Label as training, not employment. Reuse specific claimed work only when attribution is confirmed.
- Achievement: 300+ DSA problems solved in C++, user-stated. LeetCode profile URL is absent.
- Attendance Management System: October 2025; source unavailable in the current workspace. Existing 10+ concurrent clients, 12+ endpoints, all-edge-case testing and server-load claims are unverified. Carry forward the project cautiously; do not present those measurements as audited.
- Languages/skills in supplied resume include C++, C, JavaScript, TypeScript, React, Redux Toolkit, RTK Query, Tailwind, Node.js, Express, MongoDB, SQL, Git and Postman. Retain skills relevant to the target job and the user's ability to discuss them.

## Final resume plan after DSA Club is supplied

Use the reference's plain single-column appearance, left-aligned name, contact/link header, centered uppercase section headings, horizontal dividers, compact bullets, and right-aligned dates. Sections: Education, Skills Summary, Training, Projects, Achievements. No invented employment, credentials, percentages or project links. Aim for one readable page with Upwrite, Attendance and DSA Club, adjusting bullet count after reviewing DSA Club. Reference appearance does not establish an ATS score.

Deliver a complete standalone `main.tex` and verified PDF after DSA Club review. The user requested final full code at that later stage. Use selectable text and hyperlinks; verify visual layout and extracted reading order after compilation.

Overleaf workflow: New Project > Blank Project > paste the complete source into main.tex > Recompile > Download PDF.

Official guidance: https://docs.overleaf.com/getting-started/your-first-project and https://docs.overleaf.com/managing-projects-and-files/downloading-a-project

ATS scores depend on the checker and target job. Jobscan explicitly defines its match score against the selected job description: https://www.jobscan.co/jobscan-tutorial . Do not promise 95+ from copying a template or infer the reference's actual score from its screenshot.

Next inputs: DSA Club source/ZIP or repository link; actual project repository/live links; optional target job description for tailoring. If Attendance metrics are to be retained, its source or test evidence is also needed.
