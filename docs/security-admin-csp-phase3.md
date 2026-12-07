# Phase 3 — Administrator CSP redesign (v23)

> **Historical design record:** this document describes its original phase, not the current deployment procedure. For v26 and later, follow the [current README release checklist](../README.md#v26-이후-운영-승인-체크리스트). A pinned CODE_RELEASE_SHA and isolated preview origin are mandatory; do not unset the SHA or disable isolation as a rollback. Roll back only to a compatible known-good Worker and approved release.

## Security policy

The exact-two-script rule is removed. Every trusted inline script body is independently hashed after HTML newline normalization. Zero inline scripts, or any practical number, are valid. Unapproved inline code at runtime, inline event attributes, eval, arbitrary external script sources, and generic same-origin JS remain prohibited. Inline CSS stays allowed for the existing dynamic UI.

When CODE_RELEASE_SHA is set, approved source files under admin-code/ can be used as external JavaScript or stylesheets. The authored HTML can use:

```html
<script type="module" src="/admin-code/core/main.mjs"></script>
<link rel="stylesheet" href="/admin-code/ui.css">
```

The Worker rewrites those paths to /admin-code/<approved SHA>/..., generates the HTTP CSP with only that immutable namespace in addition to inline script hashes, and serves JS/MJS/CSS from the matching Git commit. Relative imports within that namespace are supported. The source route rejects other commits, queries, traversal, other extensions, methods other than GET/HEAD, and access through the preview origin. The route is public code only and never returns credentials or content API data. No mutable main fallback is used for modules. Without CODE_RELEASE_SHA the legacy inline-only mode remains available for migration. The approved source is itself trusted; a malicious approved release is outside this protection.

The existing HTML meta CSP is retained in the static source as a fallback, but removed in the Worker-delivered document so the HTTP header is authoritative. A new module's source markup must use the documented limited attributes. Actual code extraction into modules is phase 5; this phase does not modify admin UI or move production scripts.

## Validation and rollout

- check-site.cjs checks hashes for different script counts, approved source rewriting and rejection of unsafe markup.
- check-release.cjs checks actual Worker routing, SHA binding, MIME and disallowed paths.
- check-browser.cjs exercises external module imports, stylesheet application, blocked unauthorized scripts/events, and existing admin functions under the delivered CSP.

Deploy the same v23 Worker source to both Workers after the full PR validation passes. Set the same approved full CODE_RELEASE_SHA on both Workers (the tested merge commit); keep PREVIEW_ISOLATION=1 only on the admin Worker. No secrets on preview. For this release the existing admin HTML still consists of two scripts, so rollback to the known-good v22 Worker and prior approved SHA is available. When later releases externalize scripts, roll back code and Worker together to a compatible version.

The static site syntax checker and content maintenance scanner may need further updates as real admin modules are introduced. Do not interpret the fixture validation as a completed production module split. Live browser and Worker tests remain necessary after deployment.
