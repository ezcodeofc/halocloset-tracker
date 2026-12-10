# Phase 8A awaiting payout profit

Phase 8A adds **Profit on awaiting payout items** below the existing **Awaiting payout** figure in Sales. It answers how much sold-item profit is tied to sales that still have no recorded payout.

## Checkpoint

- Development branch `ezcodeofc/phase-8a-awaiting-payout-profit` targets the approved `feature/halocloset-2.0` commit `6305a1c12477dffa0a6963e0727fcaacf38dde46`.
- Protected `main` was `06a1f6a5b879ea618eac71c69a2e55c0c7f355c2`, one commit ahead of the feature checkpoint. Both had source tree `65c985274db38ce3a3dc1cf99b25dfb7fd171768`.
- The production tag `checkpoint/halocloset-2.0-production` resolves to `cd8016f070a9594fc3717d7ffb929b400267a85a`. Vercel returned `dpl_61dNAduZQys1NaThTvg75nRNjpE9` as the latest deployment, READY with target Production.

## Financial definition

For each line of a completed sale whose payout date is null, add the existing `profit(line)` in integer pence. It subtracts the line's recorded stock cost, marketplace fee, postage, packaging and other direct selling costs from gross proceeds. Every eligible line contributes once, including losses and zero-value sales. Paid, cancelled and refunded sales are excluded. A resale contributes through its new eligible sale record. Recording payout removes its payout and profit from the outstanding figures while preserving total sold-item profit.

The full workspace snapshot supplies the all-time amount, independently of list filters, search and the Home period selector. The accounting pass exposes it as `unpaidProfit` alongside `unpaid`. Existing totals and export columns keep their established inputs. General business expenses are excluded from this sold-item profit measure.

Sales uses the short explanation **Money still due to you** under the primary amount. A divider separates it from the smaller profit figure inside the same hero. Both use the existing GBP formatter, and the profit figure reuses the semantic amount component and positive-profit colour. Losses use the existing currency minus sign and neutral tone. Home provides **Total sales** and **Profit on sold items**. The current incomplete-snapshot guard keeps partial totals from rendering.

## Review evidence

- `npm run typecheck` and `npm run format:check` passed. `npm test` passed all 145 tests in 16 files, including the in-memory PostgreSQL suite.
- `node scripts/test-sale-price-concurrency.mjs` passed five independent races against a disposable PostgreSQL 18 loopback cluster. `npm run build -- --webpack` passed without any development or production credentials.
- The browser suite uses Edge at 375px, 390px and 1440px with synthetic records and mock auth. The Sales cases exercise search, payout filters, Home period selection, price correction, cancellations, refunds, resales, multi-item payouts and a 1,001-sale workspace. Axe WCAG 2 A/AA, keyboard focus and overflow are checked on the existing paths.
- The local production-build smoke test verified both themes, no summary shift after payout, and no horizontal overflow at 320px, 375px or 390px with a £2,345,000,000.00 synthetic balance. The primary amount wrapped to two lines at 320px.
- A synthetic checkpoint-to-Phase 8A comparison found byte-identical output for each of the five Reports CSVs across 12 scenario/range combinations and for the Self Assessment CSV across four scenarios. Reports' existing financial results and the Self Assessment result also matched the checkpoint in those comparisons.
- Open the [local synthetic demo](http://127.0.0.1:3103/phase-8a-review.html), start a sample in either theme, select **Explore the local demo**, then open **Sales**. The sample starts at £100.00 awaiting payout and £50.00 profit. Recording the jacket payout leaves £0.00 awaiting payout and a £10.00 loss from the remaining zero-value sale. Recording that payout clears the outstanding loss. Sold-item profit remains £80.00 throughout. The screenshot gallery is `test-results-phase-8a-evidence/index.html` on the review machine.

The draft PR records GitHub Actions status and any verification limitations. This review uses synthetic fixtures only. Phase 8A requires no database migration, dependency changes, production configuration changes or deployment. It introduces no new endpoints, network requests or permissions.
