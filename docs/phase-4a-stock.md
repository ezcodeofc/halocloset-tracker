# Phase 4A Stock review

Start the tracker with `npm run dev`, open `/` and select **Explore the local demo**, then **Stock**. Use **Add Stock** on the page or the centre **Add** button on mobile. The demo uses synthetic records and browser-local storage. The redesign is part of the actual tracker. Published builds continue to return 404 for `/design-preview`.

Phase 4A uses `ezcodeofc/halocloset-2-stock` and reviews against `ezcodeofc/halocloset-2-home` at approved commit `13e12d2c37df58e485f4cee4f5455615d33c8561`. Stable `main` is `8b924528734fcb676c82a9b186f00fcfe2482790`. See the [Phase 3 Home review](phase-3-home.md) for the approved financial example and the [Phase 2.1 checklist](phase-2.1-financial-clarity.md#feature-preservation-checklist-for-implementation) for the previous baseline.

## Phase 4A.1 mobile refinement

Mobile Stock opens in a two-column grid. Desktop opens in List unless the browser has a saved view choice. The compact toolbar puts **Filters** next to search, and the panel contains all sort, status, purchase and date controls. Its count includes a non-default sort. **Reset filters** keeps the sort, while **Reset all** restores the default sort and clears filters. The panel closes with **Done** or **Escape** and restores focus to the trigger.

Tap the photo or title to open the item, including its purchase and sale history. **Mark Sold** has its own target. The grid keeps the garment in frame, aligns purchase prices and retains dates, status and optional planned prices. The Stock chooser, camera and gallery targets, and stock forms use the existing dialog and save paths. The purchase fields stack on the narrowest phones.

The review compares Phase 4A commit `8559e9594a6063b32b1c66457a038676b0c18dfc` with the refinement using the same synthetic inventory. The captures cover 320, 375, 390, 430, 768 and 1440px in both themes. They include active filters, Add Stock, attachments, item and purchase details, and price correction. The browser suite covers saved view preferences, keyboard use, date and sort preservation, long titles, missing photos, large prices, and the last card above the mobile navigation. Physical-device and connected Storage acceptance requirements are below.

The full development suite passed 241 Edge and WebKit checks with 23 expected skips for project-specific coverage, the LAN-only demo, and the production-only probes. After the final 320px adjustment, the four light and dark responsive checks passed again in Edge and WebKit. TypeScript, formatting, all 115 Vitest checks, and the final Turbopack build passed. Four local production probes confirmed that `/design-preview` returned 404, and the examined production assets contained none of the checked preview fixture markers.

## Feature-preservation checklist

| Area                             | Phase 4A behaviour and evidence                                                                                                                                                                                                                                                                                                                                                                                                             |
| -------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Stock and navigation             | List and Grid show the photo or placeholder, name, brand, category, size, status, added date, allocated cost and planned price when entered. Stock totals cover the whole workspace and stay independent of search and filters. Original purchases are reachable from Stock and item details. The five-tab mobile navigation and workspace control remain available.                                                                        |
| Search and dates                 | Search by inventory metadata, filter by status and purchase, and use all four existing sort orders. Date added uses the item timestamp in London time. Purchase date uses the original lot date. Both date fields support Last 7 days, Last 30 days and custom ranges. Filter reset keeps the chosen sort. Edits, photos, corrections and sales preserve the original added date.                                                           |
| Individual and bundle forms      | The single-item name and bundle name are optional on creation. The forms retain purchase price, date, supplier, extra acquisition costs, item count, brand, category, size, status, SKU, planned price, notes and supported attachments. Secondary details remain available in More Details. Mobile uses a tall scrollable form, with focus management, decimal keyboards for money and save feedback.                                      |
| Gallery, camera and receipts     | The gallery input opens a file chooser. The camera input keeps rear-camera capture and accepts a synthetic test file. The photo preview follows the active input. Clearing a draft selection leaves an existing saved photo in place. The demo saves images and PDFs in IndexedDB, opens them after reload and reports unavailable images. The existing JPEG, PNG, WebP and PDF receipt validation and 10 MB attachment limit are retained. |
| Connected attachment safeguards  | The connected tracker still uploads into the workspace path under `tracker-private` and opens existing attachments through signed links. Workspace policy, permissions, Storage and authentication implementation are inherited from Phase 3. The automated checks exercised the local demo, repository database tests and intercepted workspace traffic. Connected Storage acceptance is listed below.                                     |
| Purchase details and exact costs | Purchase details show original expenditure, price, buying costs, saved attachments and per-item allocations. Invalid splits cannot be submitted successfully. Exact integer-pence splits and corrections continue through the existing commands and atomic database operations. Sale history, including returns and refunds, locks purchase corrections under the existing rules.                                                           |
| Archive and mistaken entries     | Both actions stay under More options with separate confirmation and reason fields. Archive keeps historical spending and makes the item unavailable. Mistaken-entry removal voids the original purchase and all its bundle items, preserves the audit evidence and excludes the relevant records from active totals and exports. Sale history continues to block removal.                                                                   |
| Shared screen regressions        | Edit sale, Mark Sold, payouts, refunds, resale, expenses, Reports, authentication, workspace switching, and shared dialog scroll and focus are covered by the existing application tests. The stock form guard prevents repeated submissions while a save is in progress.                                                                                                                                                                   |
| Appearance and accessibility     | Review captures cover 375, 390, 430, 768 and 1440px in light and dark. Edge and WebKit cover responsive overflow and axe at the narrow and desktop widths. System theme and keyboard dismissal are tested against the Stock item editor.                                                                                                                                                                                                    |

## Financial reconciliation

All amounts below come from synthetic cases in the browser suite. The stock summary and Home both use the existing tracker totals.

| Scenario                                                                | Purchase spending | Money in unsold stock | Cash position | Overall profit |
| ----------------------------------------------------------------------- | ----------------: | --------------------: | ------------: | -------------: |
| Add a single unsold item for £20.00                                     |            £20.00 |                £20.00 |       −£20.00 |          £0.00 |
| Then add a £100.00 three-item bundle                                    |           £120.00 |               £120.00 |      −£120.00 |          £0.00 |
| Correct an unsold £10.00 purchase with £1.25 buying costs to £8.00      |             £9.25 |                 £9.25 |        −£9.25 |          £0.00 |
| Reallocate a £11.25 unsold bundle as £3.25, £4.00 and £4.00             |            £11.25 |                £11.25 |       −£11.25 |          £0.00 |
| Archive an unsold item with allocated cost £11.25                       |            £11.25 |                 £0.00 |       −£11.25 |          £0.00 |
| Void the confirmed mistaken standalone purchase or entire unsold bundle |             £0.00 |                 £0.00 |         £0.00 |          £0.00 |

The bundle creation regression checks that £100.00 splits as £33.34, £33.33 and £33.33, with one purchase in the ledger. The actual Home regression records the £25.00 item at a £50.00 sale, then corrects the sale to £55.00. Sold-item profit moves from £25.00 to £30.00. A £35.00 expense then leaves overall profit at −£5.00. The approved £850.00 Home example keeps the same profit when a payout changes cash from −£255.00 to £600.00.

The existing correction rules offer **Edit purchase price** for eligible standalone purchases and **Adjust bundle cost allocations** for eligible bundles. A bundle adjustment redistributes the recorded expenditure across its items, keeping the bundle total fixed.

## Validation

- TypeScript and Prettier passed. Vitest passed 115 tests, including the in-memory PostgreSQL workspace, private Storage policy, and purchase-correction regressions.
- The full Edge and WebKit run passed 236 checks, skipped 23 and hit one WebKit timeout in the existing Home large-amount check. A single-worker rerun passed 12 checks, including the timed-out Home check and the Stock, purchase and shared-form cases. The full-run skips were project-specific variants, production-only probes and the LAN-only demo test.
- The final Turbopack production build passed. All four local production browser probes returned 404 for `/design-preview`. The production asset scan found none of the checked preview fixture markers.
- The screenshots show the actual tracker with synthetic clothing illustrations and a synthetic PDF receipt. The set contains Stock, filter and sort states, the Add Stock chooser, individual and bundle forms, item details, attachments, allocations and standalone price correction.

## Acceptance still needed

- Select or capture a new image on a physical iPhone and check the native camera and photo-library prompts, file format, saved image, and scrolling with the keyboard open. Repeat gallery and camera acceptance on a supported Android device. Browser file inputs and viewport simulations cover the application wiring.
- In a separately authorised isolated project with synthetic accounts, upload a photo and receipt, open signed links as an authorised user, and verify workspace and unauthorised access boundaries against the connected service. The automated run uses in-memory database tests, intercepted service calls and browser-local attachment persistence.
- Review screenshots and test output are kept out of the development branch. The change is limited to the Stock scope and awaits review before Phase 4B.

## Changed files

- `src/app/layout.tsx` loads the scoped `src/app/inventory.css` styles.
- `src/components/stock.tsx` and `src/lib/stock-dates.ts` present inventory totals, list and grid views, and distinct purchase-date and added-date filters.
- `src/components/forms.tsx`, `stock-attachment.tsx`, `visuals.tsx`, `simple-ui.tsx` and `modal.tsx` cover the stock forms, file selections and previews, choice dialog and save state.
- `src/components/tracker.tsx` connects the stock and purchase detail surfaces to the current record paths and handlers.
- `tests/browser/stock-redesign.spec.ts`, `inventory-corrections.spec.ts` and `workflows.spec.ts` check the redesigned flows and their financial impact.
