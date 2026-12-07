# Phase 1 — Public/admin origin boundary (2026-12-07)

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
