# Phase 4B Sales review

Open [the local tracker](http://localhost:3016/), select **Explore the local demo**, then open **Sales**. This opens the working tracker with browser-local synthetic records. You can also run `npm run dev` and open the URL it prints.

Sales is on `ezcodeofc/halocloset-2-sales`, based on the approved Stock commit `01bb8e992900d87777636d9e353090e3030b4aff`. The draft review targets `ezcodeofc/halocloset-2-stock`.

## What to review

- **Sales** opens on **Awaiting payout**. The three all-time workspace figures stay fixed when you search or switch to **All sales**. Search matches item names, platforms and order references. Results keep the established newest-first order.
- Tap a photographed row or its placeholder to open **Sale details**. Use **Record payout** or **Edit sale price** there. Financial breakdown holds costs, order information and payout or reversal dates. Original purchase and stock opens the existing item editor and purchase history.
- **Record Sale** opens the eligible stock picker from Sales, Home and the centre Add menu. Stock retains its direct **Mark Sold** action. Selling costs and payout or order fields appear in separate optional sections. The profit estimate uses the same integer-pence calculation as the sale totals.
- **Edit sale price** shows the current and corrected prices and the updated profit. It is available for completed single-item sales awaiting payout. The connected save uses the expected original price and the existing audited database correction. On a successful save, Sales and Home read the updated workspace snapshot.
- **Record payout** shows the recorded sale value after withheld fees and asks for the date the money arrived. **Cancel sale** and **Return / refund** ask for the reversal date and explain what happens to stock and costs. The reversed row labels the original price, and detail shows the retained costs and their effect on profit.

Open `test-results-phase-4b-evidence/index.html` for 56 local review screenshots. They show Awaiting payout and All sales at 320, 375, 390, 430, 768 and 1440px in light and dark. The 390px and 1440px captures also show the details, record form and optional costs, price correction, payout, refund and cancellation. The screenshots and browser reports are kept outside Git.

## Financial reconciliation

The browser checks use synthetic records in the working tracker. The payout example records £855.00 after withheld fees, with the receipt dated after the sale.

| Figure                | Before payout | After payout |
| --------------------- | ------------: | -----------: |
| Total sales           |     £1,600.00 |    £1,600.00 |
| Profit on sold items  |       £885.00 |      £885.00 |
| Overall profit        |       £850.00 |      £850.00 |
| Money spent on stock  |       £825.00 |      £825.00 |
| Money spent in total  |       £920.00 |      £920.00 |
| Money received        |       £665.00 |    £1,520.00 |
| Awaiting payout       |       £855.00 |        £0.00 |
| Money in unsold stock |       £250.00 |      £250.00 |
| Cash position         |      −£255.00 |      £600.00 |

The price correction scenario has a £6.14 purchase cost. Editing the £20.00 sale to £24.00 moves sold-item profit from £13.86 to £17.86. The browser checks persistence in Sales, updated Home and Reports, CSV output and the unpaid status. The isolated database checks confirm the £20.00 and £24.00 audit values, workspace access, the fee floor and stale-value rejection. Five disposable PostgreSQL races cover correction, payout, cancellation and stale updates.

The multi-item example records a £76.00 net payout against an £84.00 sale, then refunds £84.00 in a later month. Its £38.00 original profit is shown in the breakdown. The refunded sale contributes £0.00 to Total sales and −£16.00 to Profit on sold items for retained selling costs. The returned stock can be sold again while the original sale stays in All sales. A separate cancellation retains £4.00 of selling costs and checks that an unpaid sale with withheld fees cannot be cancelled through this workflow. Report regressions cover earlier-period sales and later-period reversals.

## Feature-preservation checklist

The checks carry forward the [Phase 2.1 feature gates](phase-2.1-financial-clarity.md#feature-preservation-checklist-for-implementation), the [Home review](phase-3-home.md), and the [Stock review](phase-4a-stock.md).

| Area                              | Working tracker and regression coverage                                                                                                                                                                     |
| --------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Stock photos and documents        | Individual and bundle photos, gallery input, rear-camera capture wiring, receipt selection, and re-opening demo attachments after reload. Browser file inputs use synthetic image and PDF files.            |
| Stock purchases and preferences   | Individual and bundle purchases, optional fields, exact penny allocations, Date added and Purchase date, sorting, and Grid/List preferences.                                                                |
| Stock corrections and removal     | Standalone purchase corrections, bundle allocations, archive and mistaken-entry removal, and sale history restrictions.                                                                                     |
| Home                              | Reconciliation before and after a payout, Home updates after a sale price correction, large financial values, recovery from incomplete data, and date-range links.                                          |
| Record sale                       | Eligible stock picker, photos, optional fields and remembered platform, all four entry points, and cash versus profit treatment for sales recorded as already paid.                                         |
| Edit sale price                   | Current and proposed selling price, fee floor, zero and invalid amounts, unpaid single-item eligibility, atomic correction, expected-price safeguards, workspace membership and before/after audit history. |
| Payouts and historical sales      | Default and All sales views, keyboard selection, search, recorded date, removal from the unpaid list, and payout history for single- and multi-item sales.                                                  |
| Cancellations, refunds and resale | Eligible unpaid cancellation and paid return/refund, retained selling costs, reversal dates, excluded reversed revenue, existing history and returned stock available to resell.                            |
| Expenses, Reports and exports     | Expense entry, monthly and UK tax-year reports, CSV output and cross-period movement.                                                                                                                       |
| Auth and workspace isolation      | Intercepted sign-in, recovery, invitation and workspace switching workflows, plus isolated database role and private Storage policy assertions.                                                             |
| Appearance and accessibility      | Light, dark and System preferences, keyboard disclosure, focus containment and restoration, narrow rows, four- and five-digit figures and larger balances, and touch-target spacing.                        |

## Changed files

- `src/components/sales.tsx` and `src/app/sales.css` present the Sales workspace and details. `src/app/layout.tsx` loads the styling. `src/app/inventory.css` makes the approved Stock palette available to Sales.
- `src/components/tracker.tsx`, `forms.tsx`, `simple-ui.tsx` and `modal.tsx` connect the picker, forms, detail actions, submission feedback and focus. The connected command endpoint, migration contents and workspace and Storage policies are preserved.
- `src/lib/money.ts` accepts amount-only inputs for the existing profit calculation so the form preview can call it before creating a sale line.
- `tests/browser/sales-redesign.spec.ts` exercises the new surfaces. Existing Home, payout, correction, presentation and workflow specifications follow the new Sales entry points while retaining their financial assertions.

## Validation

- TypeScript and Prettier passed. Vitest passed all 115 tests, including the PGlite database, workspace and private Storage policy checks. The disposable PostgreSQL 18 concurrency harness passed all five races.
- The full Edge and WebKit development run finished with 251 passes, 27 skips and six failures. Five failures came from locators that still expected the old cash panel or matched both Record Sale entry points. Final reruns passed those five cases and four new incomplete-snapshot checks, for 260 distinct passes. The remaining failure reproduces on the Stock baseline. The skips cover project-specific cases, the LAN-only demo and production-only checks run separately below.
- The final Sales-only Edge and WebKit run passed 20 tests. Its four project-specific skips avoid repeating the six-width checks in additional Edge projects. The responsive checks cover 320, 375, 390, 430, 768 and 1440px, with keyboard focus, axe accessibility and mobile navigation clearance.
- The Turbopack production build passed. Four production browser checks returned 404 for `/design-preview`. The production asset scan found none of the checked preview fixture markers.
- The development-only design preview's WebKit Add stock keyboard test timed out waiting for its dialog. The same test failed at the same assertion on a clean copy of the approved Stock commit. The actual tracker’s Add Stock and Sales keyboard tests passed.

## Outstanding acceptance

- Verify native camera and photo-library selection, native date and decimal keyboards, safe areas and form scrolling on a physical iPhone. Physical Android camera and gallery acceptance also carries over from Stock.
- Verify connected private Storage uploads and signed links in a separately authorised isolated project using synthetic workspaces. Browser regressions use local demo storage or intercepted service calls. Database tests run with synthetic data in memory and a disposable local cluster.
- Recorded payouts use the amounts and dates entered in the tracker. Marketplace statement reconciliation remains outside this phase.
