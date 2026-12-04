# HaloCloset 2.0 development checkpoint

## Baseline and historical review order

The canonical private repository is [ezcodeofc/halocloset-tracker](https://github.com/ezcodeofc/halocloset-tracker). The production tracker at [halocloset-tracker.vercel.app](https://halocloset-tracker.vercel.app) has served HaloCloset 2.0 since 4 December 2026 at 14:58 GMT. The released commit is `cd8016f070a9594fc3717d7ffb929b400267a85a` and its tree is `ae59b4f4415805722b49334ab4f85991e585a617`. The tracker uses Next.js 16.4.6, Supabase Free and Vercel Hobby. The first release used a manual production promotion with Vercel disconnected from Git. [Release acceptance](phase-7a-readiness.md#first-production-release-acceptance) · [Release workflow](../README.md#prepare-an-explicitly-approved-production-release)

| Phase                            | Status                | Exact source                                                                             | Draft review and dependency                                                                        |
| -------------------------------- | --------------------- | ---------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------- |
| 1 · Canonical migration          | Approved              | `main` · `8b924528734fcb676c82a9b186f00fcfe2482790`                                      | Stable baseline                                                                                    |
| 2 · Design preview               | Approved              | `ezcodeofc/halocloset-2-ui` · `92ffdbcb06497954abac889ccf9d1cd840137f5b`                 | PR [#1](https://github.com/ezcodeofc/halocloset-tracker/pull/1) → main                             |
| 2.1 · Financial clarity          | Approved              | `ezcodeofc/halocloset-2-ui` · `8aee6aa2ddd1863fc8f3f291568138ae3f0ffc0a`                 | PR [#1](https://github.com/ezcodeofc/halocloset-tracker/pull/1)                                    |
| 3 · Home                         | Approved              | `ezcodeofc/halocloset-2-home` · `13e12d2c37df58e485f4cee4f5455615d33c8561`               | PR [#2](https://github.com/ezcodeofc/halocloset-tracker/pull/2) → UI                               |
| 4A · Stock and Add Stock         | Approved              | `ezcodeofc/halocloset-2-stock` · `8559e9594a6063b32b1c66457a038676b0c18dfc`              | PR [#3](https://github.com/ezcodeofc/halocloset-tracker/pull/3) → Home                             |
| 4A.1 · Mobile Stock refinement   | Approved              | `ezcodeofc/halocloset-2-stock` · `01bb8e992900d87777636d9e353090e3030b4aff`              | PR [#3](https://github.com/ezcodeofc/halocloset-tracker/pull/3)                                    |
| 4B · Sales                       | Approved              | `ezcodeofc/halocloset-2-sales` · `0059fd795861125394ae07e1ef35f2d0dcc213b1`              | PR [#4](https://github.com/ezcodeofc/halocloset-tracker/pull/4) → Stock                            |
| 4C · More, Expenses and Settings | Approved              | `ezcodeofc/halocloset-2-more` · `10bd35d31dd069fd46292cc5830816fdf735de79`               | PR [#5](https://github.com/ezcodeofc/halocloset-tracker/pull/5) → Sales                            |
| 5A · Financial Reports           | Approved              | `ezcodeofc/halocloset-2-reports` · `cbb22ce2cedcd83ec5e99b2fa229474362b6122f`            | PR [#6](https://github.com/ezcodeofc/halocloset-tracker/pull/6) → More                             |
| 5B · Business Insights           | Approved              | `ezcodeofc/halocloset-2-insights` · `1488b51ed0ea79f7dd482e809198d3fe754015e3`           | PR [#7](https://github.com/ezcodeofc/halocloset-tracker/pull/7) → Reports                          |
| 5C · Photo egress integration    | Approved              | `ezcodeofc/halocloset-2-egress-integration` · `623c93703c485b17d2fe9c11e366bacf602e7665` | PR [#9](https://github.com/ezcodeofc/halocloset-tracker/pull/9) → Insights                         |
| 6 · Self Assessment              | Approved and complete | `5a89771e2fad2ecfb2d073d47640653db726486f`                                               | Fast-forwarded into `feature/halocloset-2.0`. The `checkpoint/phase-6` tag includes this handover. |

The earlier phase rows are historical references. PRs #1–#7 and #9 closed as superseded after Phase 5C approval. Their commits are preserved on [the primary feature branch](https://github.com/ezcodeofc/halocloset-tracker/tree/feature/halocloset-2.0). [Branch consolidation and retained refs](halocloset-2-branch-consolidation.md)

## Development and release workflow

- Start ongoing development from the latest approved `feature/halocloset-2.0` checkpoint on a temporary `ezcodeofc/` branch. Commit and push the initial changes, then open a draft PR into the feature branch. Continue related refinements in that branch and PR. Record scope, validation, limitations, financial and security implications, and migration, dependency and configuration status. Include checkpoint updates in the reviewed PR wherever practical.
- Require successful **Tracker validation** and **Secret scan**, then merge with a standard GitHub merge commit after explicit user approval. Preserve approved history and merged PRs. Direct implementation pushes to the feature branch, squash merges, rebases, force pushes and history rewrites are prohibited.
- After merging, fast-forward the local feature branch, verify source and ancestry, and keep local evidence outside Git. Check dependent worktrees and uncommitted or unmerged work before deleting the merged temporary branch locally and remotely. Protected tags `checkpoint/phase-5c`, `checkpoint/phase-6`, `checkpoint/phase-7a` and `checkpoint/halocloset-2.0-production` retain the approved milestones.
- Open a consolidated feature-to-`main` release PR and require the same successful checks. After separate Git integration activation approval, obtain explicit approval for each release merge and its automatic production deployment. Branch hotfixes from protected `main` and integrate them into the feature branch through a separate reviewed PR. [Release procedure](../README.md#prepare-an-explicitly-approved-production-release)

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

## Phase 6 · Self Assessment

The approved summary uses London business dates for the UK tax year and current-year cutoff. Recorded net sales use sale and reversal dates. The provisional profit deducts recorded purchase-lot costs once, plus direct selling costs and general expenses, in integer pence. Payouts and the current awaiting-payout balance are shown separately. The trading allowance comparison assumes eligibility and confirmed income. Before filing, confirm actual receipt and payment dates, refunds and allowable expenses, especially around 5 April. [Full calculation assumptions and review evidence](phase-6b-self-assessment.md)

The Phase 6 fixture reconciles £1,600 net recorded sales and £1,000 recorded costs to £600 provisional profit. The £855 payout leaves that profit at £600. A further £20 expense reduces it to £580. Approval evidence includes 140 Vitest passes, five isolated PostgreSQL concurrency passes, 318 distinct Edge and WebKit passes across the main runs and reruns, and a Webpack production-mode build with four successful preview exclusion probes. All five Reports CSVs matched the preceding checkpoint byte for byte across 60 comparisons. The detailed record retains the expected skips, timeouts and reruns. [Phase 6 validation](phase-6b-self-assessment.md#validation)

Phase 6 consolidation preserves the approved implementation and prior checkpoints in Git ancestry. The handover changes only this progress log. The application tree, schema, dependency lockfile and Phase 5C photo egress code match the approved sources. All 45 targeted Self Assessment, financial, Reports, Insights and photo URL tests passed during consolidation.

## Design principles

- Mobile-first, with iPhone as the primary device and Home, Stock, Add, Sales and More in the mobile navigation.
- Warm off-white surfaces, charcoal dark mode and restrained navy, with consistent type, icon dimensions, touch targets, safe-area spacing and scrollable dialogs.
- Progressive disclosure for optional fields, advanced settings and detailed financial explanations. Keep everyday entry points prominent and preserve established actions, fields and historical records.
- Browser-local Light, Dark and System settings, including live device theme changes, and the existing Stock Grid/List preference.

## Acceptance and remaining phases

- The released hotfix passed native iPhone camera and gallery checks in its synthetic demo. The HaloCloset 2.0 iPhone walkthrough covers those inputs, keyboards, safe areas, scrolling, Home Screen reopening and VoiceOver. Physical Android acceptance is excluded from this release.
- Connected private Storage upload and signed-link acceptance against an authorised isolated project with synthetic workspaces. Production deployments, database migrations, permissions and live-data checks require separate approval for the named target and scope.
- Expense editing, deletion, categorisation and receipts are possible later additions. Paid dates and manual entries drive current expense reports.
- Phase 5A gives Reports one inclusive date range for monthly Profit, Sales, Spending and Received, period totals, expense history and exports. Current stock and payout balances follow the workspace independently. [Reports design and validation](phase-5a-reports.md)
- Phase 5B adds period sales and sold-item profit by platform, current stock age by purchase date and the monthly financial summary CSV. [Business Insights design and validation](phase-5b-insights.md)
- Phase 5C brings the released photo compression and private signed URL cache to the redesign. [Integration design and validation](phase-5c-egress-integration.md)
- Phase 7A starts from the approved `checkpoint/phase-6` commit `e76cf54cc225a85c8c47c200c25309b4393dfc4c` and ends at approved implementation `78978acbecb2004328daf48b6e470edcbaca440d`. Phase 7B consolidated [PR #10](https://github.com/ezcodeofc/halocloset-tracker/pull/10) at `checkpoint/phase-7a`, merge `095ce8d7882bdc13e04921b894e287e8e8544198`, tree `fb65798d2c90e98889d1da46d3b6c4015edd5c38`. Phase 7C merged [release PR #11](https://github.com/ezcodeofc/halocloset-tracker/pull/11). Phase 7D promoted deployment `dpl_61dNAduZQys1NaThTvg75nRNjpE9`, with `dpl_9wP2TsP4BhEjSDZcShJZXamZ7ixm` retained as the previous READY deployment. Both users accepted their production workspace checks and resumed normal business activity. [Release acceptance and outstanding checks](phase-7a-readiness.md#first-production-release-acceptance)
- Phase 8 defers sold-stock photo retention until a separate review. [Retention scope](phase-7a-readiness.md#phase-8--deferred-photo-retention)
