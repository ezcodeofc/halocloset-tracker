# Phase 6B · Self Assessment

The review branch is `ezcodeofc/halocloset-2-phase-6`. It starts at `173c3ee3fe81c98e24a59f5d0eda883aa8c84ed4` on the consolidated `feature/halocloset-2.0` branch. The verified production source baseline is `15b18d3417ec053a02788455184975a2d924d1a9`. This checkpoint is for review before integration.

## Review workflow

Open the tracker’s local demo, then choose **More → Self Assessment**. The same summary opens from both Self Assessment entries in the development-only design preview. The existing Tax-year reports shortcuts still open the date-filtered operational reports.

The summary defaults to the current UK tax year using the London business date. Every tax year spans 6 April to 5 April inclusive. For the current year, the displayed cutoff is today. The tax-year selector includes completed years, and an empty year prompts the owner to check other records. Expenses, income, trading allowance and payment details can be read without downloading photographs or receipts.

## Calculation assumptions

| Figure                        | Basis                                                                                                                                                                                                                                                                   |
| ----------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Recorded trading income       | Gross sale lines on the sale date, less the full recorded sale price on its refund or cancellation date.                                                                                                                                                                |
| Stock                         | Purchase price plus acquisition costs on the lot’s recorded purchase date, once per genuine lot. Includes unsold and archived stock. Voided entries are excluded.                                                                                                       |
| Direct selling costs          | Marketplace fees, postage, packaging and other direct costs on the recorded sale date. Recorded direct costs stay in the estimate when a sale is reversed.                                                                                                              |
| General business expenses     | Recorded expense amount on the entered expense date.                                                                                                                                                                                                                    |
| Provisional profit before tax | Net recorded sales less the above costs. Uses integer pence. Allocated item costs are already covered by the lot’s cost. Fees are deducted once. Losses stay negative.                                                                                                  |
| Recorded money received       | Dated payouts after marketplace fees, less dated cash refunds. These derived amounts are supporting information.                                                                                                                                                        |
| Current awaiting payout       | Balance across the workspace as of today, independent of the selected tax year. Future-dated payouts and reversals take effect for this balance when their dates arrive.                                                                                                |
| Trading allowance             | Illustrative comparison of the actual-cost estimate with recorded income less up to £1,000, capped at income. The comparison assumes eligibility and confirmed income. It is withheld for incomplete income or cost dates, cross-year reversals or non-positive income. |

The estimate uses tracker dates and recorded costs. Cash basis requires actual dates money was received and allowable costs were paid. A marketplace payout or bank withdrawal can occur at a different time from receipt of the income. Review marketplace statements, refunds and expense eligibility before filing, especially for entries around 5 April. [Cash basis](https://www.gov.uk/simpler-income-tax-cash-basis) · [Recording income and expenses](https://www.gov.uk/simpler-income-tax-cash-basis/income-and-expenses-under-cash-basis) · [Allowable expenses](https://www.gov.uk/expenses-if-youre-self-employed) · [Trading allowance](https://www.gov.uk/guidance/tax-free-allowances-on-property-and-trading-income) · [Filing deadlines](https://www.gov.uk/self-assessment-tax-returns/deadlines)

Missing and malformed dates leave affected entries out and can make the estimate or payment information incomplete. Warnings cover undated records even when their year is unknown. Valid amounts with a missing marketplace still contribute. An incomplete workspace snapshot with missing linked purchases or sales prevents display and export. The annual CSV records the reporting dates, generation date, exact GBP amounts, assumptions and warnings. It shares the spreadsheet formula protection used by Reports.

## Synthetic financial reconciliation

| Check                                                                             | Result |
| --------------------------------------------------------------------------------- | -----: |
| Sales before £180 of refunds and cancellations                                    | £1,780 |
| Net recorded sales before marketplace fees                                        | £1,600 |
| Stock £825 + marketplace fees £80 + other direct costs £60 + general expenses £35 | £1,000 |
| Provisional profit                                                                |   £600 |
| Provisional profit after recording the outstanding £855 payout                    |   £600 |
| Provisional profit with an additional £20 general expense                         |   £580 |

The same fixture checks the operational £575 sold-item cost, £885 sold-item profit, £850 overall profit, £920 spent in total, £665 money received, £855 awaiting payout, £250 unsold stock and −£255 cash position. Cross-year tests place sales, refunds and payouts in their recorded periods and surface the need to confirm actual cash dates.

## Source changes

- `src/lib/self-assessment.ts` calculates the tax-year summary and CSV. It shares the existing calendar, workspace integrity and CSV utilities. The Reports CSV uses the same extracted exact GBP formatter as before.
- `src/components/self-assessment.tsx` and its CSS module implement the summary. The tracker and More add the destination. The design preview uses the same view with synthetic records in place of the old static tax figures.
- The unit and browser specs cover reconciliation, cutoffs, data quality, losses and allowances, isolated workspaces, export, accessibility and both themes. The existing Reports, photo handling and receipt workflows remain covered by their regression suites.

The feature uses the existing application snapshot, schema and dependencies. The release checklist in the README applies after separate approval.

## Validation

- **Type and format.** TypeScript and Prettier passed.
- **Unit and database.** 140 Vitest tests passed, including in-memory PostgreSQL tests for access controls and migrations. All five sale-price concurrency cases passed in a disposable PostgreSQL 18 cluster.
- **Reports exports.** All five exports matched the approved checkpoint byte for byte in 60 comparisons across four synthetic snapshots and three reporting periods.
- **Browser.** The local Webpack production build passed 303 Edge and WebKit cases, with 43 expected skips for development-only, viewport-specific or LAN-only tests. Two existing WebKit cases reached their 30-second limit during parallel axe scans and passed isolated reruns. The development preview and focused Self Assessment run passed all 29 applicable cases across the initial Turbopack run and targeted reruns. The targeted runs corrected ambiguous assertions and replaced the old sample export-dialog assertion with checks on the new disclosures and download. The initial Webpack development runs stalled while loading the browser, so the development preview was verified on a fresh Turbopack server.
- **Production build and preview exclusion.** The supported Webpack build passed. All four local production browser projects received a 404 for `/design-preview`. A scan of 72 generated production JavaScript, HTML and RSC assets found none of the five checked preview fixture markers.
- **Review evidence.** Four synthetic screenshots show the tracker summary at 390 px and 1440 px in light and dark modes. Browser coverage uses emulated viewports and intercepted connected-workspace responses. Physical phones and LAN-only access were outside the run. Screenshots and logs stay in ignored review directories.
