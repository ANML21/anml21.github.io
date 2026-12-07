# Phase 1 — Public/admin origin boundary (2026-12-07)

> **Historical design record:** this document describes its original phase, not the current deployment procedure. For v26 and later, follow the [current README release checklist](../README.md#v26-이후-운영-승인-체크리스트). A pinned CODE_RELEASE_SHA and isolated preview origin are mandatory; do not unset the SHA or disable isolation as a rollback. Roll back only to a compatible known-good Worker and approved release.

## Status
Phase 1A is an interim defense-in-depth change, not origin isolation. The existing public proxy and admin UI continue to share the Worker origin. No authorization boundary is created by CSP alone.

- Public proxy HTML receives a restrictive CSP with hashes of the response's inline scripts and explicit approved external script paths. Script count is not a security invariant. The current five external script paths are a transitional allowlist; future source modularization must update the approved asset manifest rather than add arbitrary same-origin script execution.
- Admin CSP, OAuth, session cookies, roles, writes and existing preview/navigation messages are unchanged.
- Fresh HTML responses avoid reusing a previously cached document without the new policy. Static asset caching remains unchanged.
- Hashes computed from the upstream response do not independently authenticate reviewed source code. Compromised source or an approved script remains inside the trust boundary. Code-release integrity is a separate phase.

## Phase 1B — target
Keep the public renderer outside the privileged admin origin. Evaluate a separate preview/visual-edit origin using the existing public Pages site or a dedicated preview host. Draft data must not be sent to an untrusted public release. Bind preview release to reviewed code, restrict postMessage to the exact origin, expected WindowProxy, request type and one-time challenge, minimize snapshot payload, and do not permit public-origin requests to privileged APIs. Do not grant credentialed CORS to the public origin.

The existing same-origin BroadcastChannel and named-window lookup support returning to an already open admin tab without losing its draft. They cannot simply be copied to a different origin. Prototype explicit window messaging / a trusted bridge and verify browser behavior, including when the admin tab was opened independently. If an equivalent flow needs a product decision, do not silently degrade it.

Acceptance: desktop/mobile login, direct edit navigation (including existing tab and unsaved draft), full and mobile preview, real-time preview, logout, cross-origin API denial, invalid message rejection, and no exposure of admin drafts to unrelated contexts. Require actual Worker deployment verification before marking phase 1 complete.

## Release
Run the full validation workflow on a PR. Review and deploy the Worker only after passing CI, then perform logged-in checks. Revert the Worker deployment if existing editing flows regress. Never weaken the existing admin CSP to work around a preview issue.

## Phase 1B — opt-in implementation (v21)

The preview host is `https://anml21-preview.mseanml21.workers.dev` (proposed deployment name, not automatically provisioned). The current admin host stays unchanged. The same Worker source can be deployed to both hosts; **do not copy OAuth secrets, installation credentials or SESSION_SECRET into the preview Worker**. The preview branch runs before any authentication handling and rejects privileged paths. The administrator host keeps existing OAuth and secrets. Enabling `PREVIEW_ISOLATION=1` only on the admin Worker makes public HTML requests redirect to the preview host, blocks public JS and other executable assets on the privileged origin, and exposes a text-only authenticated navigation-source endpoint for the menu editor. Admin image display is retained with image MIME checks and sandboxing.

The public editing surface only selects public element identifiers; its local editing mode is not an authorization claim. Each actual standalone edit opens an exact-origin, nonce-bound navigation bridge on the admin origin. The bridge authenticates with /session and discovers existing admin tabs through an admin-origin BroadcastChannel. When a tab responds it forwards only the target; if none responds it opens the authenticated admin page. The browser may deny focusing an independently opened tab; the existing draft remains intact. Related visual previews and full snapshot previews use explicit WindowProxy, expected origin and existing snapshot nonce checks. Preview drafts remain in memory; no token or admin API is exposed to the preview origin. A compromised renderer can still observe draft data deliberately supplied to it: pinning a reviewed renderer release is a separate phase 2 requirement.

Deployment order:
1. Merge only after PR CI passes; confirm public Pages deployment includes site-content.js?v=30 and editor-navigation.js?v=12.
2. Create a new Cloudflare Worker named anml21-preview, paste the exact v21 auth-worker.js and deploy. Do not add credentials/secrets or custom domains to this Worker. Confirm /version reports mode preview and /admin.html, /session and /api/data-manifest return 404.
3. Update existing admin Worker to v21 while leaving PREVIEW_ISOLATION unset. Existing v20 behavior remains available.
4. Set PREVIEW_ISOLATION (plain text environment variable) to 1 on the existing admin Worker and deploy. Confirm /version exposes previewOrigin. Test existing-tab reuse, new tab/login, mobile preview, edit/restore/labels, logout and both hosts. The admin and preview Worker deployments must remain aligned.
5. Rollback: remove PREVIEW_ISOLATION or set it to 0 and redeploy the existing admin Worker; old same-origin behavior returns without data changes. The credential-free preview Worker can remain deployed or be deleted.

Do not mark phase 1B operationally complete until live authenticated testing passes. The automatic browser tests use local fixtures, not the actual Cloudflare environment.
