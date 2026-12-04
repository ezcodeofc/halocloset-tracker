# HaloCloset 2.0 · Phase 5B Business Insights

## Review

Phase 5B starts at approved Phase 5A commit `cbb22ce2cedcd83ec5e99b2fa229474362b6122f` and uses `ezcodeofc/halocloset-2-insights`. The stacked draft targets `ezcodeofc/halocloset-2-reports`. [Approved Reports draft](https://github.com/ezcodeofc/halocloset-tracker/pull/6) · [Development progress](halocloset-2-progress.md)

Choose **Explore the local demo → More → Reports**. Select **All time** to include every dated demo record. **Business insights** appears below the chart and period totals, with two disclosures. Short rows show the numbers and open for detail. The screen uses the tracker's Light, Dark and System appearance. The local screenshot gallery is `test-results-phase-5b-evidence/index.html` in the review checkout. It contains synthetic records and stays outside Git. To start the demo from a fresh checkout on Windows, run `npm.cmd run dev -- --webpack`. [Local review demo](http://127.0.0.1:3106)

## Sales by platform

The report books original prices, allocated stock costs and direct selling costs on the sale date. On the reversal date, it subtracts the original gross price, restores the original allocated stock cost and leaves the direct selling costs on their original date. The reversal uses the original sale channel, including when the sale and reversal fall in different tax years. A resale uses its own recorded channel and sale line. Bookkeeping corrections flow through to those recorded dates.

Each row shows signed **Total sales** and **Profit on sold items**. Opening it shows the original sales, reversed revenue, item costs and selling costs. Payout-only months can have cash movement with no platform rows. General expenses contribute to workspace Overall profit. Platform profit stops at the sold-item subtotal, so every platform's sales and sold-item profit sum exactly to the corresponding workspace totals.

Recorded channel values retain their original spelling and case, including historic labels. Empty or whitespace-only values appear as **Platform not recorded**, separately from **Other**. Amounts are always shown in GBP, including negative and zero results.

## Current stock insights

This disclosure reflects the current workspace snapshot regardless of the selected dates. Its count and value use active, non-voided stock, excluding sold and archived items. Reserved, returned, listed and in-stock items are included. The count measures unsold items and includes reserved stock alongside the sellable count used elsewhere. Each item's existing allocated acquisition cost contributes once, including items bought in bundles.

Stock age uses the original lot's `purchased_on` date. Today is the Europe/London business date. Subtraction uses UTC calendar midnights so daylight-saving transitions count as ordinary calendar days. A return retains the original acquisition date.

| Band                                       | Inclusive age                    |
| ------------------------------------------ | -------------------------------- |
| Under 30 days                              | 0–29 days                        |
| 30–60 days                                 | 30–60 days                       |
| 61–90 days                                 | 61–90 days                       |
| Over 90 days                               | 91 days and older                |
| Purchase date unavailable or in the future | Missing, invalid or future dates |

The exceptional band appears when it contains stock. Its item counts and costs are included in both totals. A missing purchase **record** can indicate an incomplete load. Reports checks item-to-lot references in the raw snapshot before voided stock is filtered, alongside the existing sale-record checks. Reports and its downloads stay out of view during workspace switches and incomplete loads. Each nonempty band opens a paged item list and can launch the existing item details dialog, with keyboard focus returning to the item on close.

## Monthly financial summary CSV

The fifth export covers the full selected reporting period, including when a chart month is being inspected. It writes one chronological row per intersecting calendar month and includes zero-activity months. Dates are inclusive and clipped to the selected boundaries. For example, a UK tax year has 13 rows, and the two April rows cover 6–30 April and 1–5 April respectively.

| Columns in order                                                                                        | Values                                                                                                                                                                               |
| ------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `month`, `period_start`, `period_end`                                                                   | Calendar month in `YYYY-MM` and inclusive intersection dates in `YYYY-MM-DD`.                                                                                                        |
| `sales_before_refunds_gbp`, `refunds_and_cancellations_gbp`, `total_sales_gbp`                          | Original gross sales, the amount deducted for reversals, then gross less reversals.                                                                                                  |
| `cost_of_items_sold_gbp`, `marketplace_fees_gbp`, `other_selling_costs_gbp`, `profit_on_sold_items_gbp` | Net allocated cost after stock restoration, marketplace fees, other direct costs, then total sales less these three deductions. Restored stock can make net sold-item cost negative. |
| `general_business_expenses_gbp`, `overall_profit_gbp`                                                   | The expense amount deducted from sold-item profit, followed by the resulting overall profit.                                                                                         |
| `money_spent_on_stock_gbp`, `money_spent_in_total_gbp`                                                  | Purchase and acquisition costs, then those costs plus other selling costs and general business expenses. Marketplace fees are withheld from payouts.                                 |
| `money_received_gbp`, `net_cash_movement_gbp`                                                           | Recorded payouts after withheld fees, less cash refunds. Net cash movement subtracts total spending from money received. Both figures can be negative.                               |

Amounts are integer pence displayed as signed decimal GBP with two places. Deductions are positive amounts to subtract, except when their own net value is negative, as with restored stock. The CSV uses the tracker’s UTF-8 BOM, quoting and spreadsheet formula protection. Filenames follow `halocloset-[DEMO-]monthly-summary-<start>-<end>.csv`. Current unsold stock and outstanding payouts are current balances, so neither is a CSV column.

## Reconciliation and preservation

The shared accounting engine books each dated entry to the selected period and its month. Sale and reversal entries also book to their platform. The UI and monthly CSV reuse this single monthly calculation. Current balances follow their existing definitions. A malformed legacy date that still falls lexically within a report range is booked to the preceding calendar month if it has no matching calendar month, so it contributes the same amount it did to the period total.

The 2,400-calendar-month range limit bounds month rows and the controls to 400 six-month pages each. An overlong selection gives an explicit date error and requires a shorter range before showing dated figures and enabling downloads. Current stock remains available. Within the limit, the report and CSV include the entire range. Paging through the chart and monthly figures reuses the period calculation. This is an operational bookkeeping report.

The approved Phase 5A baseline continues to reconcile to £1,600 total sales, £885 sold-item profit, £850 overall profit and −£255 cash. The recorded £855 payout changes cash to £600 and clears the payout balance. An additional £20 general expense changes overall profit to £830, total spending to £940 and cash to −£275. Both operations preserve sold-item profit. Existing chart metrics, financial reconciliations, expenses, dates and the four original CSV layouts carry forward. [Approved baseline and detailed figures](phase-5a-reports.md#accounting-specification)

The change uses existing workspace data and stock detail controls. It introduces no schema changes or dependencies. The existing RLS, attachment and audit behavior is covered by the isolated database and browser suites. The release procedure remains separate from this review.

## Validation

- TypeScript and Prettier checks passed. Vitest passed 130 tests across 13 files, including the existing financial regressions, the PGlite isolation and audit suite, and new platform, age and export reconciliations. All five sale-price concurrency cases passed in a disposable PostgreSQL 18 cluster.
- A direct comparison with the approved Phase 5A source matched all 800 totals checks and 3,200 byte-for-byte comparisons of the four original CSVs across 200 synthetic snapshots.
- The full Edge and WebKit development suite passed 298 cases, with 34 expected skips for project-specific cases, the LAN-only demo probe and the separate production probes.
- The focused browser checks passed for signed platform amounts, keyboard disclosures, focus restoration, stock bands, incomplete snapshots and the downloaded CSV. The CSV uses the global date range during chart month inspection. Edge verified both expanded themes with axe at 390 and 1440px. The screenshot gallery contains 16 images covering the Reports entry, expanded insights, the export list and empty states.
- The default Next.js 16.4.6 Turbopack build reproduced the Windows CSS worker failure on `overview.module.css`. The supported `npm run build -- --webpack` passed.
- All four local production browser probes returned 404 for `/design-preview`. The generated production JavaScript, HTML and RSC assets contained none of the five checked preview fixture markers.

## Outstanding acceptance

Physical iPhone review remains for touch, VoiceOver, native date controls, keyboards and safe areas. The inherited physical iPhone and Android camera/gallery checks and connected private Storage acceptance also remain. Browser tests use synthetic local data and intercepted connected workspace responses. Private Storage upload and signed-link acceptance requires an authorised isolated Supabase project.

Phase 5B ends at draft review. Phase 6 Self Assessment requires separate approval.
