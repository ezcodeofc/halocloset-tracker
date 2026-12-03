# HaloCloset 2.0 · Phase 5A Financial Reports

## Review

Phase 5A starts at the approved Phase 4C checkpoint `10bd35d31dd069fd46292cc5830816fdf735de79` on `ezcodeofc/halocloset-2-more`. The Reports branch is `ezcodeofc/halocloset-2-reports`, with implementation commit `263ac562082794ea07d0e13c41e3f8ccc50ca07d`. Its stacked draft targets the Phase 4C branch. [Phase 4C review](https://github.com/ezcodeofc/halocloset-tracker/pull/5) · [Development checkpoint](halocloset-2-progress.md)

In the local review demo, choose **Explore the local demo**, then **More → Reports**. On another checkout, run `npm run dev` and open the default local address. Use `npm run dev -- --webpack` if the local Turbopack worker fails. The screenshot gallery is at `test-results-phase-5a-evidence/index.html` in the review checkout. The gallery and run logs use synthetic records and stay outside Git. [Local review demo](http://127.0.0.1:3105) · [Default local address](http://localhost:3000)

## Screen and interactions

Reports uses HaloCloset's warm light theme, charcoal dark theme and shared System preference. The Reports header links to CSV exports. The period selector stays above the chart, with exact dates visible. Profit opens by default. Sales, Spending and Received show the same dates. A tap or keyboard activation on a month shows its exact amount and included dates. Selecting the month again or choosing **Show period total** returns to the period figure. Changing chart pages clears the month inspection. Changing the reporting period keeps the metric selection and resets the inspected month.

Each chart page shows up to six calendar months, including zero-activity months, on the same scale for the selected metric across the period. It initially opens on the page containing today or the nearest month in the period. The zero baseline separates positive and negative bars. Spent and received share that baseline and scale. Each bar is a button whose accessible name gives its month and exact value. The Received buttons also include spending and net cash movement. In the separate Monthly figures list, periods are grouped chronologically into six-month pages starting with the earliest month. Both the chart and the list have a month-group selector for jumping directly across long histories. Expanding a month exposes all ten exact figures and leaves the reporting dates intact.

Period summary and Cash movement show dated flows. Current balances show the workspace's present outstanding payout and unsold stock. Separate profit and cash disclosures explain how dated entries contribute. Business expense history follows the period and uses the established Add expense dialog. CSV exports remain available at the bottom of the screen.

## Inclusive reporting dates

Recorded financial dates are compared as `YYYY-MM-DD` calendar days. Reports takes today's business date in Europe/London. Calendar arithmetic and English UK display formatting operate on those date-only values in UTC, independently of the device timezone.

| Selector               | Inclusive boundaries                                                                                                                                                                                                                                |
| ---------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| This month             | First of the current calendar month through today. The Home Monthly activity shortcut opens this range.                                                                                                                                             |
| Last month             | First through last day of the previous calendar month.                                                                                                                                                                                              |
| Last 3, 6 or 12 months | First day of the earliest included calendar month through today, counting the current month. Six months is the default when opening Reports or using Expenses → Dates & exports.                                                                    |
| This calendar year     | 1 January through 31 December of the current year.                                                                                                                                                                                                  |
| UK tax year            | 6 April of the selected start year through 5 April of the following year. Home and More shortcuts open the current UK tax year. The selector lists the current and five previous tax years, plus any other tax years represented by active records. |
| All time               | Earliest through latest recorded purchase, sale, payout, reversal or expense day. A workspace with no dated records shows today and can export empty CSVs with headers.                                                                             |
| Custom                 | Exactly the two entered dates. Missing, impossible or reversed dates suspend period figures and downloads while current balances stay visible.                                                                                                      |

The calendar year and tax year keep their full endpoints while in progress. A month clipped by either selected boundary is marked partial. A complete calendar-month range that includes dates after today is marked in progress for the current month. Future dates show only recorded activity. A UK tax year spans 13 month rows with both Aprils clipped to the selected tax-year dates.

## Accounting specification

All calculations use integer pence from the existing totals engine and shared financial definitions. Reports applies that same engine to the entire selected period and each month's intersection with it. [Totals engine](../src/lib/money.ts) · [Shared financial definitions](../src/lib/overview.ts) · [Period and monthly logic](../src/lib/reporting.ts)

| Figure                         | Calculation and timing                                                                                                                                                                                                                                          |
| ------------------------------ | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Sales before refunds           | Gross original sale prices booked on their sale dates.                                                                                                                                                                                                          |
| Refunds and cancellations      | Full sale prices reversed on their reversal dates.                                                                                                                                                                                                              |
| Total sales                    | Gross minus reversed revenue, before marketplace fees.                                                                                                                                                                                                          |
| Cost of items sold             | Allocated cost booked on sale dates, reduced by the allocated cost of stock restored on reversal dates.                                                                                                                                                         |
| Profit on sold items           | Total sales less net sold-item cost and direct selling costs, including marketplace fees. Direct costs stay on the original sale date, including retained costs from later refunds and cancellations.                                                           |
| Overall profit                 | Profit on sold items less general business expenses.                                                                                                                                                                                                            |
| Money spent on stock           | Purchase prices and acquisition costs on purchase dates, once per active lot. Voided purchases are excluded. Archived purchases keep their historical spending without an automatic profit write-off.                                                           |
| Other selling costs            | Total spending minus stock spending and general business expenses. Includes postage, packaging and other costs paid by the business on the sale date.                                                                                                           |
| Marketplace fees               | Direct selling costs minus other selling costs. Withheld fees reduce recorded payout receipts.                                                                                                                                                                  |
| Money spent in total           | Stock spending plus other selling costs and general business expenses.                                                                                                                                                                                          |
| Money received                 | Recorded payouts after withheld fees, dated by payout, less cash refunds on reversal dates. An unpaid cancellation reverses sale revenue. A recorded payout changes cash and the outstanding payout, while revenue and profit retain their sale-date treatment. |
| Net cash movement              | Money received minus money spent in total during the selected dates.                                                                                                                                                                                            |
| All-time tracker cash position | The same cash calculation across the full recorded history. A bank balance also reflects opening balances and transactions outside the tracker.                                                                                                                 |
| Current balances               | Awaiting payout is the net value of completed, unpaid sales. Unsold stock is its currently allocated purchase cost, including restored items and excluding archived items.                                                                                      |

Historical periods use the latest corrected records. Purchase corrections and sale price edits therefore appear on their original event dates. Bundle allocations, retained fees, cancellations, stock restoration and resale use their established bookkeeping treatment.

## Expenses and CSV compatibility

- Items retains the purchase-date filter and current item fields.
- Purchases retains the purchase-date filter and a row per lot.
- Sales includes lines whose parent sale, payout or reversal date is in range. Its original gross values can include sales made outside the report. Use Total sales in Reports for the period amount after reversals.
- Expenses retains the paid-date filter, description, amount and notes.

The four exports preserve field names and ordering, UTF-8 BOM, quoted CSV, spreadsheet formula escaping, filenames and date-filter semantics. Month inspection leaves the CSV range intact. General expenses are entered on their paid date through the existing workflow.

## Financial regression

| Approved synthetic fixture | Baseline | Record £855 payout | Add £20 expense to baseline |
| -------------------------- | -------: | -----------------: | --------------------------: |
| Sales before refunds       |   £1,780 |             £1,780 |                      £1,780 |
| Refunds and cancellations  |     £180 |               £180 |                        £180 |
| Total sales                |   £1,600 |             £1,600 |                      £1,600 |
| Cost of items sold         |     £575 |               £575 |                        £575 |
| Marketplace fees           |      £80 |                £80 |                         £80 |
| Other selling costs        |      £60 |                £60 |                         £60 |
| Profit on sold items       |     £885 |               £885 |                        £885 |
| General business expenses  |      £35 |                £35 |                         £55 |
| Overall profit             |     £850 |               £850 |                        £830 |
| Money spent on stock       |     £825 |               £825 |                        £825 |
| Money spent in total       |     £920 |               £920 |                        £940 |
| Money received             |     £665 |             £1,520 |                        £665 |
| Awaiting payout            |     £855 |                 £0 |                        £855 |
| Money in unsold stock      |     £250 |               £250 |                        £250 |
| Cash position              |    −£255 |               £600 |                       −£275 |

The October purchase spends £20. The November sale books £50 sales and £25 profit with a £5 withheld fee. The December payout records £45 received. The January refund books −£50 sales, −£30 profit and −£50 received, and restores £20 in stock. The combined period shows −£5 overall profit and −£25 net cash movement. The equivalent tax-year fixture places purchase and payout on 5 April and sale and reversal on 6 April across three tax years. Both fixtures sum every additive monthly figure exactly to the period figure. [Financial regression tests](../tests/reports.test.ts)

## Feature preservation

| Area                                          | Verification                                                                                                                                                             |
| --------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| Home, navigation, More, Expenses and Settings | Existing Home, appearance, navigation and workspace browser regressions. Home and Expenses shortcuts open the intended Reports settings.                                 |
| Stock and attachments                         | Existing single/bundle purchase, exact allocation, purchase corrections, archival, mistaken-entry removal, camera input, gallery, photo and local PDF receipt workflows. |
| Sales and reversals                           | Existing sale recording, price corrections, unpaid cancellation, payout filtering and receipt recording, retained direct costs, refunded stock restoration and resale.   |
| Authentication and workspace isolation        | Intercepted sign-in, password recovery, invitations, switching and failed workspace loads. Reports withholds figures and exports during incomplete sale snapshots.       |
| RLS, private Storage and audit history        | Existing isolated PostgreSQL checks, including role-scoped policies, attachment paths and audit persistence.                                                             |
| Reporting and exports                         | Approved fixture, exact inclusive periods, current balances, empty periods, negative bars, keyboard inspection, date validation and existing dated CSVs.                 |

## Validation

- TypeScript and Prettier checks passed.
- Vitest passed 123 tests, including the isolated PGlite database and Reports reconciliation suites. All five sale-price concurrency cases passed in a disposable PostgreSQL 18 cluster.
- Edge and WebKit passed 285 distinct development cases across the full run and focused reruns. The full run recorded 277 passes and 31 expected skips for project-specific coverage, LAN-only demo and production probes. Three failures were ambiguous test selectors and passed after the selectors were scoped. The existing WebKit Home theme and viewport matrix passed in 32.1 seconds on rerun with a 60-second timeout. Four new incomplete-snapshot cases also passed on the final targeted run.
- The 21 local screenshots cover 320, 375, 390, 430, 768 and 1440px in light and dark modes, with dedicated captures for spending, negative values, partial tax-year dates, custom ranges, empty periods and expanded reconciliations.
- The default Next.js 16.4.6 Turbopack build reproduced the Windows CSS worker failure on `overview.module.css`. `npm run build -- --webpack` passed on the same source. The build scripts and Next.js configuration continue to use their existing defaults.
- All four local production probes returned 404 for `/design-preview`. The generated production JavaScript, HTML and RSC assets contained none of the five checked preview markers.

## Outstanding acceptance

Physical iPhone checks remain for touch, VoiceOver, native date controls and keyboards, safe areas and scrolling. Camera and gallery acceptance still needs physical iPhone and Android. Connected private Storage uploads and signed links need a separately authorised isolated development project with synthetic workspaces. The desktop viewport and WebKit checks simulate mobile layouts. The connected browser tests use intercepted workspace responses.

Phase 5A ends at draft review. Monthly summary CSV, other analytics and Self Assessment belong to later phases. Production release approval remains separate.
