# Private Storage egress hotfix

## Production evidence

The Supabase dashboard figures below are for the `halocloset-tracker` project. The daily Storage chart includes cached and uncached traffic.

| Day in 2026 |            Storage | PostgREST |       Auth |
| ----------- | -----------------: | --------: | ---------: |
| 14 November | 608.211 MB (99.3%) |  4.056 MB | 262.726 KB |
| 2 December  |  953.15 MB (99.0%) |  9.174 MB | 397.186 KB |

The two Storage readings total 1,561.361 MB. The separately reported organisation-wide totals for 10 November to 10 December were 5.12 GB uncached and about 0.033 GB cached. The project-day readings leave the organisation's uncached share and individual request attribution unresolved. Supabase reports Supavisor/shared-pooler traffic separately from PostgREST. Storage delivery takes priority for this release. [Supabase egress accounting](https://supabase.com/docs/guides/platform/manage-your-usage/egress)

Canonical GitHub `main` was verified at `8b924528734fcb676c82a9b186f00fcfe2482790`. Its `src`, `supabase` and `tests` Git trees and dependency-lockfile blob matched the recorded original Edit sale commit in the historical local repository. The documented configuration difference removes a machine-specific development origin. An authenticated Vercel metadata lookup resolved the production hostname to READY CLI deployment `dpl_2amr9sMHgk5xMYSbnsecko51Tvz2`. Vercel supplied no Git SHA for that CLI deployment, so source equivalence comes from the documented provenance and local tree comparison. [Production baseline](production-baseline.md)

### Confirmed paths and open hypotheses

- Stock, Sales and the sale picker use `ItemPhoto` and request full files. Previously each mounted item with a photo called Storage for a 600-second signed URL, even if its image remained below the browser's lazy-load threshold. Changing tabs remounted the lists. Fresh signed URLs can prevent browser cache reuse. The local comparison exercises that mechanism, and production log counts are still unknown.
- Home has no stock-photo grid. On stable main the individual item detail action opens the Edit item form without requesting a separate larger photo. Opening a bundle detail signs its separate photo and receipt links. The browser downloads those files when the user opens a link. Receipts accept JPEG, PNG, WebP or PDF. Photo selection accepts JPEG, PNG and WebP. Both use the existing 10 MiB cap. Before the hotfix, upload sent the selected bytes directly. App uploads use unique workspace-prefixed object keys.
- Initialisation and browser focus recheck Auth and memberships, query pending invitations and load six workspace-filtered tables. Supabase sign-in for a different user initialises again. Successful commands reload the six-table snapshot. Each query paginates in 1,000-row pages. These paths were measured and kept as-is for the hotfix.
- The 2 December local backup status records 317 Storage objects and **162,030,173 downloaded object bytes** between **19:54:10 and 19:56:53 GMT**. That payload is about **17.0%** of the reported 953.15 MB, using decimal MB. This comparison establishes the scale of a confirmed transfer. It does not identify the exact dashboard contribution, cache classification or how the rest was split among app views, receipts and release checks.
- The historical native backup script explicitly downloads every object in the backup. The historical signed-out production smoke script loads the app and static assets while blocking Auth and PostgREST requests. It does not enter the stock workflow. Authenticated verification could load photos, but its 2 December request count and bytes are unverified. The cause of the 14 November spike and the routine-photo share on both dates remain open.
- Supabase Free uses Basic CDN. The documented behaviour for private access and distinct URL tokens limits cache sharing. Smart CDN and server-side image transformations are available on Pro and above. Browser reuse of the exact URL can reduce requests reaching Supabase on Free. [CDN fundamentals](https://supabase.com/docs/guides/storage/cdn/fundamentals), [signed URL cache keys](https://supabase.com/docs/guides/storage/cdn/smart-cdn), [image transformation availability](https://supabase.com/docs/guides/storage/serving/image-transformations)

## Implemented changes

New photos selected in Add Stock, bundles and the item photo replacement flow pass through browser compression before upload or local demo persistence. The longest edge target is 1,200 px and the preferred size is up to 300,000 bytes. The client starts at quality 0.86 and steps down to 0.78 and 0.70 when needed. It keeps the smallest valid output it produced, provided it improves on the selected file size. JPEG stays JPEG. Static PNG and WebP can encode as WebP with transparency. The browser honours image orientation during decoding and scales the image proportionally. The selected file is used if animation is detected, encoding is unavailable, the output is no smaller, the image exceeds the decode-size guard or processing fails. This fallback can exceed the size and dimension targets. Upload failures remain visible and the selected input remains in the form for retry. Receipts bypass the compressor.

Stock and Sales continue to render photos in the same card layout. The card waits until it is within 160 px of the viewport before requesting a signature, with native lazy loading still enabled for the image. The sale picker uses the same path. A bounded in-memory cache shares pending and successful signatures across these views during the authenticated workspace session. Tokens still expire after 600 seconds. The app stops offering a cached URL to newly opened cards 30 seconds before that deadline. A failed image removes the matching URL from the cache so a later view can sign again. A replacement receives a new key and displays independently of the old file.

Existing photographs remain available in Stock and Sales and benefit from deferred signing and warm-browser reuse. The first view of a visible legacy original still transfers the full file. A browser reload, tab in a separate browsing context, role or workspace transition, session change, cache eviction or token expiry can require a new URL. Bundle links are separate from the hotfix's photo-card cache.

## Security and privacy

The private bucket and its read/insert policies are unchanged. Storage still authorises each new signature against authenticated membership. The URL cache accepts only paths prefixed with the active workspace, checks which session and workspace it belongs to, and is retired on logout, account changes, switching workspaces or a detected role/access change. Late completions from retired caches are discarded. The app holds signed URLs only in page memory. The service worker caches the static offline shell and does not cache Storage responses. Browser-managed HTTP caching remains subject to Storage's response headers. Signing provides bearer access for the token's existing lifetime, and logout or a membership change cannot claw back a URL or bytes already delivered to a browser. Remote role changes are recognised through the existing membership refresh, such as when the window regains focus.

## Legacy photos and backups

The 2 December status records a locally verified encrypted Storage archive. Its age decryption and payload hash matched during capture. That status did not record off-device verification or a restoration for this capture. The historical workflow records an object-by-object key, stored MIME, byte count and SHA-256 inside the archive alongside the Storage inventory. This design can support offline thumbnail preparation without another full Supabase download. The current archive contents, exact path coverage and representative legacy photo sizes have yet to be checked against current references.

Proposed next investigation, subject to separate approval for production reads:

1. For **production Supabase project `halocloset-tracker` only**, run one read-only metadata report joining distinct `inventory_items.photo_path` and `purchase_lots.photo_path` references to the `tracker-private` bucket's `storage.objects` rows and classifying `purchase_lots.receipt_path` separately. Report only counts, total bytes, median/p90/max from `metadata.size`, MIME counts, missing references, and counts changed since the backup. Exclude titles, clients, paths, URLs, credentials and file contents from the report.
2. If dashboard attribution remains necessary and logs are retained, query aggregate Storage GET/HEAD/sign counts and known response bytes for 14 November and 2 December GMT, broken down by 15-minute interval, signed/authenticated route type and available cache classification. Compare the 19:54–19:57 GMT backup window and any release verification timestamps supplied by the operator. Keep request URLs, tokens, object names, IP addresses and raw log rows out of the output. No file downloads, production schema changes or backfills are part of these reads.
3. To confirm local archive coverage, use the existing key custody workflow to decrypt/stream the archive locally into its restricted backup area, verify its ciphertext and plaintext hashes, and audit the manifest's per-object size, MIME and SHA-256. Match photos to inventory and purchase references and exclude every receipt path, including image receipts. If a current per-key comparison is needed, separately approve a restricted local comparison against object metadata such as key, size, update time and version/ETag where reliably available. Return counts only. A mismatched or missing object stays on the original delivery path. Keep any extracted files and reports outside Git.

### Thumbnail and detail option

Storage transformations would require a paid tier. A free option is a versioned private sibling key derived from each immutable original path, under the same workspace prefix. A controlled rollout could upload a 30–80 KB derivative for Stock and Sales and retain the original for fallback and explicit detail viewing. New compressed photos already serve as the 1,200 px detail-sized source. For legacy photos, an optional detail derivative could target 150–300 KB. Resizing an original only after the browser has fetched it spends the initial network transfer, so it does not solve cold legacy delivery.

A deterministic key can avoid a schema change, but signing a missing sibling and falling back would add requests if coverage is incomplete. The design needs a reliable way to know derivative availability, idempotent writes, verification of per-object hash and dimensions, access tests, and rules for handling partial uploads, retries and unreferenced derivatives. A future proposal must choose how to publish availability, bound batches, keep both versions recoverable and roll back reads. Use the verified encrypted backup as the source for matching originals if approved. Production conversion, writing derivatives, changing record paths or replacing any existing object need separate approval.

## Local network measurements

The benchmark uses production-mode builds of stable main and the hotfix, Microsoft Edge, and a local HTTP fixture with 30 available items, 6 sold items and unique private paths. It uses the same synthetic 3,000 × 2,200 textile-pattern JPEG, **4,534,338 bytes**, for each legacy photograph. A fresh browser context starts each run, HTTP caching is enabled, and each step settles before the next starts. The fixture issues a distinct token per signing call and serves the signed response with private browser caching for 600 seconds. Actual production object sizes, response headers, CDN behaviour and mobile browsers may differ.

Image requests count fixture GET responses, and image bytes count transferred response bodies. Browser cache hits therefore transfer zero fixture bytes. These figures exclude transport and HTTP headers, use synthetic content, and do not estimate CDN bills. DB columns count PostgREST response bodies, including the server-side mutation RPC, without headers or compression. Browser command requests are counted separately.

| Desktop workflow            | Image GETs before → after | Image body bytes before → after | Sign calls before → after | DB requests before → after | DB bytes before → after |
| --------------------------- | ------------------------: | ------------------------------: | ------------------------: | -------------------------: | ----------------------: |
| Home / fresh context        |                     0 → 0 |                           0 → 0 |                     0 → 0 |                      8 → 8 |         30,419 → 30,419 |
| Stock / first open          |                    16 → 8 |         72,549,408 → 36,274,704 |                    30 → 8 |                      0 → 0 |                   0 → 0 |
| Stock / one viewport scroll |                     4 → 8 |         18,137,352 → 36,274,704 |                     0 → 8 |                      0 → 0 |                   0 → 0 |
| Sales / first open          |                     6 → 6 |         27,206,028 → 27,206,028 |                     6 → 6 |                      0 → 0 |                   0 → 0 |
| Stock / reopen              |                    16 → 8 |         72,549,408 → 36,274,704 |                    30 → 0 |                      0 → 0 |                   0 → 0 |
| Sales / reopen              |                     6 → 0 |                  27,206,028 → 0 |                     6 → 0 |                      0 → 0 |                   0 → 0 |
| Stock / reopen again        |                    16 → 0 |                  72,549,408 → 0 |                    30 → 0 |                      0 → 0 |                   0 → 0 |
| Item details                |                     0 → 0 |                           0 → 0 |                     0 → 0 |                      0 → 0 |                   0 → 0 |
| Browser focus               |                     0 → 0 |                           0 → 0 |                     0 → 0 |                      8 → 8 |         30,419 → 30,419 |
| Add Stock / gallery         |                     1 → 1 |             4,534,338 → 227,305 |                     1 → 1 |                      7 → 7 |         30,943 → 30,943 |
| Record sale                 |                     7 → 1 |          31,740,366 → 4,534,338 |                     7 → 0 |                      7 → 7 |         31,503 → 31,503 |

The three desktop warm reopens fell from **172,304,844 to 36,274,704 bytes** in the table above and to **zero** in a second hotfix run. Both hotfix runs signed zero new URLs on those reopens. The differing GET counts show why URL reuse still depends on the browser retaining the image responses. Cold Stock plus the first scroll fell from **90,686,760 to 72,549,408 bytes (20%)** because remaining legacy originals downloaded as they approached the viewport. The first Sales visit still transferred six originals. The navigation sequence before mutations fell from **290,197,632 to 136,030,140 bytes (53.1%)** and to **99,755,436 bytes (65.6%)** in the other hotfix run. The new gallery JPEG fell from **4,534,338 to 227,305 bytes (95.0%)** and displayed at a 1,200 px longest edge. Home used four Auth calls, and focus and each command used two in both versions. Add Stock and Record sale each used one browser command request in both versions.

| Mobile workflow at 390 px   | Image GETs before → after | Image body bytes before → after | Sign calls before → after |
| --------------------------- | ------------------------: | ------------------------------: | ------------------------: |
| Stock / first open          |                     8 → 4 |         36,274,704 → 18,137,352 |                    30 → 4 |
| Stock / one viewport scroll |                     4 → 4 |         18,137,352 → 18,137,352 |                     0 → 4 |
| Sales / first open          |                     6 → 5 |         27,206,028 → 22,671,690 |                     6 → 5 |
| Stock / reopen              |                     8 → 2 |          36,274,704 → 9,068,676 |                    30 → 0 |
| Sales / reopen              |                     6 → 0 |                  27,206,028 → 0 |                     6 → 0 |
| Stock / reopen again        |                     8 → 0 |                  36,274,704 → 0 |                    30 → 0 |
| Add Stock / gallery         |                     1 → 1 |             4,534,338 → 227,305 |                     1 → 1 |
| Record sale                 |                     8 → 1 |          36,274,704 → 4,534,338 |                     7 → 0 |

Mobile Home, item details and focus transferred zero image bytes and made zero signing calls, as on desktop. PostgREST, Auth and browser command counts and PostgREST body bytes matched the desktop values on these workflows. The mobile warm reopens fell from **99,755,436 to 9,068,676 bytes (90.9%)**. Mobile navigation before mutations fell from **181,373,520 to 68,015,070 bytes (62.5%)**. These fixture gains represent the tested viewport, URL reuse and browser cache state. Cold legacy photo traffic remains the target for an approved derivative workflow.

To reproduce, build the stable and hotfix worktrees with `NEXT_PUBLIC_SUPABASE_URL=http://127.0.0.1:55391`, `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY=fixture-publishable-key` and `NEXT_PUBLIC_ENABLE_DEMO=true`. Start the stable and hotfix builds on localhost ports 3035 and 3036, respectively. Run from the hotfix worktree. Add the optional final argument `mobile` for the 390 px viewport. Run them sequentially because the fixture uses one port.

```sh
node scripts/measure-photo-egress.mjs http://localhost:3035 baseline
node scripts/measure-photo-egress.mjs http://localhost:3036 hotfix
```

## Validation

- TypeScript, Prettier, the normal production build and the fixture builds passed. Vitest passed 114 tests, including the isolated migration and database suite. PostgreSQL 18 passed all five independent concurrency races.
- The localhost benchmark passed on desktop and at 390 px. It verified signed URL reuse, a role-change cache reset, workspace switches, logout, the existing gallery and camera inputs, EXIF rotation on a camera replacement, failed upload and retry, byte-for-byte PDF receipt preservation, and a sale that retained the expected £13.00 profit.
- Four targeted local WebKit tests passed, covering cross-tab logout, unavailable attachment storage, and photo replacement in single and bundle workflows. Native iPhone/Android capture and visual review on real garment photographs remain release-review items.
- The full Edge browser suite passed 135 tests across desktop and two mobile viewport widths. The three LAN HTTP cases skipped on loopback by design.

## Release, rollback and integration

Review the draft PR and merge to main only through the repository workflow. Obtain separate approval for the reviewed commit and manual Vercel release to `halocloset-tracker`. The hotfix requires no database or media migration. Use synthetic coverage for repeated browsing and mutation before release. For an approved live smoke check, agree on a small request budget and test one existing photo, a warm reopen and normal sign-in/logout. Use existing dashboard windows afterward to compare Storage traffic. Keep a timestamp record of any backups or verification performed during the comparison. If the hotfix regresses visibility or access, restore the previous deployment `dpl_2amr9sMHgk5xMYSbnsecko51Tvz2` through the separately authorised Vercel rollback. Newly uploaded JPEG or WebP files use the existing bucket types and record paths and remain readable by the previous app. [Manual release checklist](../README.md)

After the hotfix is reviewed, carry its commit into a separate HaloCloset 2.0 integration branch created from the approved Phase 5B checkpoint, or merge the reviewed main once the stacked PR strategy allows it. Resolve UI overlaps by keeping the redesigned card, picker and attachment form while wiring in the session-scoped photo URL cache and compression helper. Verify the redesigned navigation, file paths and current financial workflows against the same synthetic fixture before updating the redesign stack.
