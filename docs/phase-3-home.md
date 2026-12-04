# Phase 3 Home review

Run `npm run dev`, open `/` and choose **Explore the local demo**. The new Home also renders from the existing connected workspace loader. `/design-preview` remains the development-only reference. It uses the shared financial presentation with synthetic records and its separate Self Assessment concept. The tracker’s **Tax-year reports** entry opens the existing bookkeeping reports for the current UK tax year. **Monthly activity** opens Reports for the current month and expands the historical chart.

## Review order

| Reference          | Branch or commit                                                          |
| ------------------ | ------------------------------------------------------------------------- |
| Stable main        | `8b924528734fcb676c82a9b186f00fcfe2482790`                                |
| Approved Phase 2.1 | `8aee6aa2ddd1863fc8f3f291568138ae3f0ffc0a` on `ezcodeofc/halocloset-2-ui` |
| Phase 3            | `ezcodeofc/halocloset-2-home` based on the approved preview branch        |

Review the Phase 3 draft with the Phase 2.1 branch as its base. Its diff shows the Home integration and excludes the original preview work. Both branches remain separate from `main` pending review.

## Financial reconciliation

Home derives its presentation from `totals()` and uses GBP integer pence. The five primary figures cover all time. The breakdown also uses all-time transactions and shows the current unsold-stock and outstanding-payout figures. Reports applies its own date range and keeps period movements separate from those balances.

| Figure                    | Approved sample | After recording the payout |
| ------------------------- | --------------: | -------------------------: |
| Original sales            |       £1,780.00 |                  £1,780.00 |
| Refunds and cancellations |        −£180.00 |                   −£180.00 |
| Total sales               |       £1,600.00 |                  £1,600.00 |
| Cost of items sold        |         £575.00 |                    £575.00 |
| Platform fees             |          £80.00 |                     £80.00 |
| Other selling costs       |          £60.00 |                     £60.00 |
| Profit on sold items      |         £885.00 |                    £885.00 |
| General business expenses |          £35.00 |                     £35.00 |
| Overall profit            |         £850.00 |                    £850.00 |
| Money spent on stock      |         £825.00 |                    £825.00 |
| Money spent in total      |         £920.00 |                    £920.00 |
| Money received            |         £665.00 |                  £1,520.00 |
| Awaiting payout           |         £855.00 |                      £0.00 |
| Money in unsold stock     |         £250.00 |                    £250.00 |
| Cash position             |        −£255.00 |                    £600.00 |

The bar compares non-negative net receipts and net payouts still due. Home retains the signed amounts and omits the bar when either side is negative or when the total is zero. A recorded payout changes receipts and cash. Existing sales totals and profit follow the sale, refund and cancellation records.

## Feature-preservation checklist

Use the [Phase 2.1 checklist](phase-2.1-financial-clarity.md#feature-preservation-checklist-for-implementation) as the baseline for later screen changes. Phase 3 adds a shared Overview and keeps the original command and navigation entry points.

| Area                                    | Phase 3 evidence                                                                                                                                                                                                                                                                                  |
| --------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Add Stock, camera, gallery and receipts | Existing forms remain reachable through the five-tab navigation and Home shortcut. The demo regression selects photos through the gallery and camera inputs, saves optional fields and reopens a PDF bundle receipt after reload. The camera test supplies a synthetic file to the browser input. |
| Stock and bundles                       | Existing stock dates, filters, purchase price corrections, exact bundle allocations, mistaken-entry removal and archive regressions apply. Home spending is checked before and after a standalone purchase correction and against the existing archive and removal expectations.                  |
| Sales and expenses                      | Home regression uses the real forms to add a purchase, correct its price, record and edit a sale and save an expense. It checks the new figures after each action. Existing payout, refund, cancellation and resale paths are exercised by the application regressions.                           |
| Reports and exports                     | Home opens the existing monthly chart and the UK tax-year date range. Reports, expenses and CSV exports keep their own routes through More.                                                                                                                                                       |
| Authentication and workspaces           | Auth checks intercept service requests. A delayed or failed switch displays a distinct recovery screen without showing the previous snapshot. Retry loads the selected workspace. A missing sale line or item suppresses Home balances and offers a reload.                                       |
| Themes and navigation                   | The tracker uses the existing light, dark and system theme settings and the existing five-tab mobile navigation. Stock, sales tools and recent record shortcuts remain reachable from Home.                                                                                                       |

## Limitations and review gates

- Avoid recording the same amount as both a sale cost and a general business expense. Archived stock remains part of purchase spending and does not automatically produce a profit write-off.
- Recorded payouts are derived from sale prices and fees. They lack independent statement reconciliation. Cash position reflects recorded business activity, and a bank balance may differ.
- Overall profit is a bookkeeping measure. Taxable business profit and Self Assessment belong to the dedicated accounting phase.
- Physical iPhone and Android camera and gallery flows, connected Storage uploads and signed links require an isolated-device or isolated-project acceptance check. PGlite covers the repository's isolated database regressions. Browser auth uses intercepted traffic.
- After Home approval, carry the preservation checklist into the Stock and Add Stock redesign. Start with photos, receipts, purchase allocations and corrections so the existing workflows remain easy to reach.

## Validation results

- TypeScript, Prettier, the default Turbopack production build and 115 Vitest tests passed, including the in-memory PostgreSQL regressions.
- The full Edge and WebKit development run passed 219 checks and skipped 19 by project or environment. Two mobile recovery assertions matched both the recovery alert and Next’s route announcer. After scoping the locator to the Home content, all 22 applicable Home checks passed, including those two cases. The final connected workspace and period checks also passed in a targeted run.
- The Home responsive checks exercised 375, 390, 430, 768 and 1440px in light and dark mode. Edge and WebKit also checked System theme changes, keyboard disclosure and large figures. Axe covered the 375 and 1440px Home layouts. The layout reviews and attachment checks used synthetic data.
- Four production browser checks returned 404 for `/design-preview`. The inspected production files contained no synthetic preview markers. The full development skips included the production-only probes, LAN-only demo tests and checks assigned to a specific viewport or browser.

## Changed files

`src/components/home.tsx`, `src/components/overview.tsx`, and their styles present the new Home. `src/lib/overview.ts` derives display figures from the existing totals. `src/components/tracker.tsx` connects Reports and hides figures during workspace changes. The preview reuses the display components. Browser and fixture checks cover Home and the existing tracker workflows.
