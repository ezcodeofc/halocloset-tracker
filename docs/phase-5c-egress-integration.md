# Phase 5C · Photo egress integration

## Checkpoints and ancestry

Phase 5C starts from the approved Phase 5B commit `1488b51ed0ea79f7dd482e809198d3fe754015e3`. Its integration merge brings in canonical `main` at `15b18d3417ec053a02788455184975a2d924d1a9`, whose source tree is `bfdaaea7c5819f0cbe1ccba811bc5e6377461914`. [Production PR #8](https://github.com/ezcodeofc/halocloset-tracker/pull/8) preserved the reviewed hotfix `744eaba1b8bc9f23de55c127a10f11deb464511c` in its ancestry. Phase 5C uses both histories without replaying any redesign commit.

The hotfix went live on 3 December 2026 at 23:35:37 GMT as `dpl_9wP2TsP4BhEjSDZcShJZXamZ7ixm`. The previous production deployment was `dpl_2amr9sMHgk5xMYSbnsecko51Tvz2`. The release smoke used one existing photograph (176,648 bytes) and verified exact-URL reuse on a warm Stock reopen. [Egress hotfix and production follow-ups](egress-hotfix.md)

## Conflict resolutions

- `tracker.tsx` keeps the Phase 5B shell, Reports entry, navigation and workspace-switch loading, error and retry states. Its URL cache follows the verified account session, workspace and role. The app retires the cache before switching, after a detected permission change and when signing out. A failed workspace switch still hides the previous snapshot while the user retries or returns through the existing controls.
- `visuals.tsx` keeps the redesigned photo layout and loading, missing and unavailable states. Stock, Sales, the sale picker and their detail views defer signing to near-viewport images and share concurrent and recent signatures. Saved-photo previews use the same URL as the corresponding card when it remains valid. When an image fails, its exact URL is evicted and the existing unavailable state is shown.
- The automatic `forms.tsx` merge applies the released compressor before a new or replacement photo is persisted. The redesigned picker still previews the selected original locally and keeps it selected on upload failure. JPEG orientation, browser decoding and compression fallback follow the released helper. Receipts continue to upload their original bytes.

The cache stays in memory and keeps the released 600-second signing lifetime with a 30-second reuse margin. Existing private Storage checks still apply when Supabase signs a path. A previously issued URL remains usable until expiry, and the browser controls HTTP cache eviction. The first visible legacy image still transfers its original size. Purchase attachment links remain explicit downloads. The schema, dependency lockfile, Reports calculations and reporting fixtures have identical files at the approved Phase 5B and Phase 5C trees.

## Production deployment metadata

Vercel resolved the live alias to the intended READY deployment. Its raw metadata reports `source: cli`, the verified `releaseCommit` and `releaseTree` above, and separate `githubCommitRef` and `githubCommitSha` that point to Phase 5B. The previous release staged a Git archive inside the Phase 5B checkout. A local `git rev-parse --show-toplevel HEAD` from that staging directory resolves to the enclosing repository and the Phase 5B commit. This explains how CLI Git discovery could label the deployment with Phase 5B while uploading the archived hotfix files.

The reported deployment file inventory includes the hotfix and original tracker, and the five sampled source excerpts match the reviewed main. The Reports components from the redesign are absent from that inventory. These checks corroborate the retained archive provenance and candidate checks. The connector's truncated excerpts leave a full independent deployment-file comparison unverified.

For a future release, stage the clean verified commit outside any unrelated Git checkout, or use a detached worktree whose detected `HEAD` and tree both match the approved source. Record the SHA-256 of the archive and a manifest of the runtime files and hashes included in the CLI dry run. Check CLI Git metadata and explicit release metadata on the unaliased candidate against the source manifest before promotion. Retain the manifest, verifier output, deployment ID and alias timestamp outside Git. [Vercel CLI deployment reference](https://vercel.com/docs/cli/deploy)

## Synthetic network comparison

The [benchmark](../scripts/measure-photo-egress.mjs) ran Microsoft Edge against local production-mode builds of the two redesign checkpoints. The fixture used 30 available items, six sales and distinct private paths backed by the same 4,534,338-byte textile JPEG. Each run started in a fresh browser context with HTTP caching enabled. The fixture counts successful image GETs and response body bytes, excluding headers. It issues a unique URL for each signature and uses private HTTP caching, so the results depend on viewport and browser retention.

| Workflow                       | Desktop image GETs / bytes, before → after | Mobile image GETs / bytes, before → after | Desktop signs | Mobile signs |
| ------------------------------ | -----------------------------------------: | ----------------------------------------: | ------------: | -----------: |
| First Stock open               |           15 / 68,015,070 → 6 / 27,206,028 |          10 / 45,343,380 → 4 / 18,137,352 |        30 → 6 |       30 → 4 |
| Scroll Stock one viewport      |            8 / 36,274,704 → 8 / 36,274,704 |           6 / 27,206,028 → 6 / 27,206,028 |         0 → 8 |        0 → 6 |
| First Sales open               |            6 / 27,206,028 → 6 / 27,206,028 |           6 / 27,206,028 → 6 / 27,206,028 |         6 → 6 |        6 → 6 |
| Three warm Stock/Sales reopens |          36 / 163,236,168 → 6 / 27,206,028 |         26 / 117,892,788 → 4 / 18,137,352 |        66 → 0 |       66 → 0 |
| Item details                   |                      1 / 4,534,338 → 0 / 0 |                     1 / 4,534,338 → 0 / 0 |         1 → 0 |        1 → 0 |
| Sale details                   |                      1 / 4,534,338 → 0 / 0 |                     1 / 4,534,338 → 0 / 0 |         1 → 0 |        1 → 0 |
| Sale picker after browsing     |          27 / 122,427,126 → 5 / 22,671,690 |         25 / 113,358,450 → 5 / 22,671,690 |        30 → 0 |       30 → 0 |
| Add Stock photo display        |                1 / 4,534,338 → 1 / 227,305 |               1 / 4,534,338 → 1 / 227,305 |         1 → 1 |        1 → 1 |
| Record sale                    |                     8 / 36,274,704 → 0 / 0 |                    8 / 36,274,704 → 0 / 0 |         8 → 0 |        8 → 0 |

Stock and Sales navigation, through the third reopen, used 60% fewer image bytes on desktop and 58.3% fewer at 390 px. Both detail views reused the exact URL already displayed in the list and made zero extra image GETs in these runs. The compressed gallery upload was 227,305 bytes with a 1,200 px longest edge, a 95.0% reduction. The first Sales visit still needed six original files. Home and focus each used eight PostgREST requests (30,419 body bytes), while Add Stock and Record sale each used seven (30,943 and 31,503 bytes respectively) under both builds. The 62-byte receipt matched the selected PDF byte for byte.

The benchmark also exercises EXIF rotation on camera replacement, retained selection and successful retry after a failed upload, a role-change cache reset, workspace switching and logout. Test it with fixture-only builds on separate localhost ports and `NEXT_PUBLIC_SUPABASE_URL=http://127.0.0.1:55391`. Run the modes sequentially. Pass `mobile` as the final argument for 390 px and set `HALO_EGRESS_SCREENSHOTS` to an ignored or external directory to capture the light and dark screenshots.

## Build and regression checks

- TypeScript, Prettier and the supported local webpack production build passed. Vitest passed 133 tests across 14 files, including financial reconciliation, Storage URL lifetime and isolation, and the PGlite migration and policy suite. A separate disposable PostgreSQL 18 cluster passed five concurrency races.
- The full Edge and WebKit development suite passed 298 cases. The 34 expected skips are viewport-specific, LAN-only or production probes. All four local production probes passed and returned 404 for the development-only design preview.
- With the same saved synthetic snapshot, all five Reports downloads matched Phase 5B byte for byte, including filenames. The Reports screen and its accounting and CSV implementation match the approved source. The final photo check also exercised a saved demo item with an omitted photo path.
- The network benchmark captured 20 synthetic screenshots across 390 px mobile and 1,440 px desktop in light and dark modes. The set covers Stock, Sales, the saved-photo preview, sale details and the sale picker. The screenshots and raw measurements are local review artifacts.

## Remaining acceptance

- The production hotfix's native iPhone camera and gallery check passed in its local synthetic demo. Phase 5C still needs a physical iPhone walkthrough of the redesigned capture, gallery and dialog controls, including safe areas, keyboards and VoiceOver. Physical Android capture and gallery checks remain open.
- Live private Storage acceptance for Phase 5C requires an authorised isolated Supabase project with synthetic owner and member accounts. Browser fixtures covered URL signing, cache reuse and upload behaviour. Production Supabase was outside the integration test scope.
- Legacy-photo derivatives and the metadata-only investigation remain separately approved follow-ups. Phase 6 starts after review of this integrated checkpoint.
