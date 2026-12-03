# HaloCloset 2.0 development checkpoint

## Baseline and review order

The canonical private repository is [ezcodeofc/halocloset-tracker](https://github.com/ezcodeofc/halocloset-tracker). The production tracker is [halocloset-tracker.vercel.app](https://halocloset-tracker.vercel.app). It carries the sanitised Edit sale release source `dc7c9e50b7751a504eb447002f65335ce5d8d2c8`. Stable `main` is `8b924528734fcb676c82a9b186f00fcfe2482790`. The tracker uses Next.js 16.4.6, Supabase and Vercel Hobby. The manual release workflow keeps Vercel disconnected from Git. [Production baseline](production-baseline.md) · [Release workflow](../README.md#prepare-an-explicitly-approved-production-release)

| Phase                            | Status           | Exact source                                                                                | Draft review and dependency                                             |
| -------------------------------- | ---------------- | ------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------- |
| 1 · Canonical migration          | Approved         | `main` · `8b924528734fcb676c82a9b186f00fcfe2482790`                                         | Stable baseline                                                         |
| 2 · Design preview               | Approved         | `ezcodeofc/halocloset-2-ui` · `92ffdbcb06497954abac889ccf9d1cd840137f5b`                    | PR [#1](https://github.com/ezcodeofc/halocloset-tracker/pull/1) → main  |
| 2.1 · Financial clarity          | Approved         | `ezcodeofc/halocloset-2-ui` · `8aee6aa2ddd1863fc8f3f291568138ae3f0ffc0a`                    | PR [#1](https://github.com/ezcodeofc/halocloset-tracker/pull/1)         |
| 3 · Home                         | Approved         | `ezcodeofc/halocloset-2-home` · `13e12d2c37df58e485f4cee4f5455615d33c8561`                  | PR [#2](https://github.com/ezcodeofc/halocloset-tracker/pull/2) → UI    |
| 4A · Stock and Add Stock         | Approved         | `ezcodeofc/halocloset-2-stock` · `8559e9594a6063b32b1c66457a038676b0c18dfc`                 | PR [#3](https://github.com/ezcodeofc/halocloset-tracker/pull/3) → Home  |
| 4A.1 · Mobile Stock refinement   | Approved         | `ezcodeofc/halocloset-2-stock` · `01bb8e992900d87777636d9e353090e3030b4aff`                 | PR [#3](https://github.com/ezcodeofc/halocloset-tracker/pull/3)         |
| 4B · Sales                       | Approved         | `ezcodeofc/halocloset-2-sales` · `0059fd795861125394ae07e1ef35f2d0dcc213b1`                 | PR [#4](https://github.com/ezcodeofc/halocloset-tracker/pull/4) → Stock |
| 4C · More, Expenses and Settings | Ready for review | `ezcodeofc/halocloset-2-more` · `064a2a1b33fb84faeeb729fb663207726a4e0ec9` (implementation) | PR [#5](https://github.com/ezcodeofc/halocloset-tracker/pull/5) → Sales |

## Financial definitions

Calculations use integer pence and the existing recorded event dates.

| Figure               | Meaning                                                                                                                                                                              |
| -------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| Total sales          | Sale prices after refunds and cancellations, before platform fees.                                                                                                                   |
| Profit on sold items | Total sales less the allocated purchase cost of sold items and all direct selling costs. Reversals restore the allocated item cost and retain direct selling costs already recorded. |
| Overall profit       | Profit on sold items less recorded general business expenses.                                                                                                                        |
| Money spent on stock | Purchase prices and acquisition costs, once per purchase. Includes sold, unsold and archived stock. The tracker excludes voided purchase entries.                                    |
| Money spent in total | Stock spending, other selling costs paid by the business and recorded general business expenses. Marketplace fees withheld from payouts are counted on the receipt side.             |
| Cash position        | Recorded payouts after withheld fees, less full cash refunds and total spending. This measures tracker cash movement.                                                                |
| Awaiting payout      | Completed and unpaid sales at gross sale value less recorded marketplace fees.                                                                                                       |

The approved fixture is £1,600 sales, £885 sold-item profit, £850 overall profit, £825 stock spending, £920 total spending and −£255 cash. A £20 general expense changes overall profit to £830, total spending to £940 and cash to −£275. [Financial definitions](phase-2.1-financial-clarity.md) · [Phase 4C reconciliation](phase-4c-more.md#expense-reconciliation)

## Design principles

- Mobile-first, with iPhone as the primary device and Home, Stock, Add, Sales and More in the mobile navigation.
- Warm off-white surfaces, charcoal dark mode and restrained navy, with consistent type, icon dimensions, touch targets, safe-area spacing and scrollable dialogs.
- Progressive disclosure for optional fields, advanced settings and detailed financial explanations. Keep everyday entry points prominent and preserve established actions, fields and historical records.
- Browser-local Light, Dark and System settings, including live device theme changes, and the existing Stock Grid/List preference.

## Acceptance and remaining phases

- Physical iPhone checks for native date and decimal keyboards, camera/gallery, safe areas and dialog scrolling. Carry forward the physical Android camera/gallery checks.
- Connected private Storage upload and signed-link acceptance against an authorised isolated project with synthetic workspaces. Production deployments, database migrations, permissions and live-data checks require separate approval for the named target and scope.
- Expense editing, deletion, categorisation and receipts are possible later additions. Paid dates and manual entries drive current expense reports.
- Current Reports provide bookkeeping totals, monthly activity and UK tax-year date selection. Taxable profit, tax liabilities, adjustments and filing require their own specification. Cash position omits opening balances and external bank activity. Payouts use the recorded amounts and dates, with marketplace statement reconciliation still outstanding.
- Phase 5 covers financial analytics, charts and the substantive Reports redesign. A dedicated Self Assessment phase follows review of the accounting requirements. Phase 4C stops for review before Phase 5.
