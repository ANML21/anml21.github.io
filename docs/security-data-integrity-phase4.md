# Phase 4 — Server-side data integrity (v24)

> **Historical design record:** this document describes its original phase, not the current deployment procedure. For v26 and later, follow the [current README release checklist](../README.md#v26-이후-운영-승인-체크리스트). A pinned CODE_RELEASE_SHA and isolated preview origin are mandatory; do not unset the SHA or disable isolation as a rollback. Roll back only to a compatible known-good Worker and approved release.

## Scope

The existing generated per-file JSON contract now includes PI original-entry identifiers and summary references, bilingual PI fields, profile URL and email constraints, site page structures, lecture bounds, homepage selection shapes and seminar speaker structure/duplicates. It remains synchronized across the admin, Worker and public data loader. The existing admin reference rules have been moved into a canonical generated reference contract shared with the Worker, preserving the client's explicit detach confirmation.

For save and restore, the Worker independently validates all submitted JSON. When one of the six related data files changes, it reads the six files from the exact submitted HEAD after checking the repository's current HEAD. A single Git tree lookup supplies their expected blob IDs, sizes and file modes; raw reads are checked against the Git blob SHA-1 and size. It compares the original and final atomic candidate (including all changed files) and rejects newly introduced broken references before creating a Git tree or commit. The checked connections are featured/recent publications (published or in press), research topic/subtopic papers, pinned/manual news, homepage gallery album/photo pairs, and future seminar speakers registered as active members. Historical seminar speakers and pre-existing broken references are not automatically detached. A deliberately coordinated save that removes a publication and its references together is accepted.

This is not a general audit of every asset path's physical existence or every possible semantic field. Existing image upload/restore path, receipt and maintenance deletion protections remain in effect. Unrelated archive-only saves do not incur the extra reference snapshot reads. Unreadable base data or a truncated tree fail closed; a concurrently advanced HEAD still triggers the existing conflict checks. No data migration or new storage service is required.

## Deployment and validation

- Run the full GitHub workflow, including check-data-integrity.cjs (actual Worker save/restore functions with mocked immutable GitHub responses) and existing browser tests.
- After merge, deploy v24 to both Workers and promote the same approved merge SHA through CODE_RELEASE_SHA. Preserve PREVIEW_ISOLATION=1 on the admin Worker; never copy auth secrets to preview.
- Test ordinary save, batch save, reference detach confirmation, owner restore, PI edit, and draft preview. Existing content is not rewritten by deploying this version. A rejected transaction never creates a Git tree or commit (preuploaded image blobs may remain unreferenced, as before).
- Roll back to the last compatible v23 source and its approved SHA on both Workers if needed. This disables the added server checks but does not revert content commits.

The checked-in fixtures must pass the new shared file contract before release. Actual production data at deployment time and live Worker latency still require verification.
