# Phase 2 — Code release approval and content editing

> **Historical design record:** this document describes its original phase, not the current deployment procedure. For v26 and later, follow the [current README release checklist](../README.md#v26-이후-운영-승인-체크리스트). A pinned CODE_RELEASE_SHA and isolated preview origin are mandatory; do not unset the SHA or disable isolation as a rollback. Roll back only to a compatible known-good Worker and approved release.

## Trust boundaries

- The GitHub App currently needs repository-level contents:write to create content commits. GitHub does not grant this token per-file permissions. Worker server-side save/restore/delete allowlists remain mandatory; they are not GitHub-level restrictions on the token itself.
- The ordinary public Pages deployment continues to track main. The authenticated admin renderer and isolated preview renderer can instead use a Cloudflare-controlled immutable commit. This limits the effect of an unauthorized change to main on the authenticated admin UI and the renderer deliberately entrusted with preview snapshots.
- CODE_RELEASE_SHA is a plain-text, full 40-character lowercase Git commit SHA configured on both Workers. It is not read from a mutable repository file or browser request. When configured, admin HTML, preview HTML/JS/CSS/fonts, other non-content static files and admin navigation-source HTML use that exact commit. Runtime data JSON and images remain live through the existing public source. The approved release must be reviewed and compatible with current Worker/data schemas.
- No new OAuth secrets or GitHub App credentials are needed on the preview Worker. Existing authorization, non-force writes, validation and deletion restrictions stay intact. Invalid release values or missing pinned resources fail closed rather than silently running main code. Unset configuration deliberately retains legacy behavior for migration only.
- The official Pages site can still be changed by an attacker with repository-wide write access. A compromised Worker or a compromised approved release is also outside the protection of pinning. This step does not claim full GitHub-level separation. If strict token-level isolation is needed, move mutable data to a dedicated content repository and authorize the App only there, after a separate migration plan.
- Review repository collaborators, GitHub App installation permissions, main rulesets/branch protection, and bypass actors in GitHub Settings. Do not blindly impose a required PR on every main write; ordinary admin saves currently commit directly and must remain functional. Prefer limiting code review/deployment to authorized maintainers. The repository connector does not expose ruleset/bypass settings for independent verification.

## Deployment and future changes

1. Merge only after the full validation workflow passes. Record the reviewed merge commit, not a short SHA or branch name.
2. Deploy v22 Worker source to both the admin and preview Workers. Preserve PREVIEW_ISOLATION=1 on the admin Worker; never copy secrets to preview.
3. Add the same CODE_RELEASE_SHA value (Text) to both Workers. Verify /version on both reports codeMode:pinned and the same codeRelease. Verify public data updates, admin login, save, preview and tab navigation. Close stale editing/preview tabs before changing the release; do not switch releases while a draft operation is in progress.
4. Routine publication/news/photo/data saves do not change this setting. For a future code release, review CI and promote its full SHA on both Workers; refresh both admin and preview pages. Worker source changes also require the existing deployment procedure. This introduces an explicit approval step for code releases; it is not an automatic main deployment.
5. Prefer rollback to the previous known-good approved SHA on both Workers, and a compatible Worker version if needed. Removing CODE_RELEASE_SHA returns to the weaker legacy mode and is only a deliberate emergency migration fallback.

The approved code commit and data schema must remain compatible. A later incompatible schema migration requires a coordinated release, not separate arbitrary SHA changes. Source modularization should update the executable asset policy together with its approved release.

## Verification

scripts/check-release.cjs exercises the actual Worker handler with deterministic GitHub, OAuth session, and Pages fixtures. It checks that admin HTML does not resolve mutable main in pinned mode, approved HTML and JS/CSS load from the exact SHA, JSON and images remain live, invalid live MIME is denied, privileged preview routes are denied, bad release configuration fails closed, and explicit legacy rollback remains available. Existing browser tests still validate the editing workflows. Live Cloudflare deployment and repository policy inspection remain manual release gates.
