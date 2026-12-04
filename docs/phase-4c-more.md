# HaloCloset 2.0 Phase 4C · More, Expenses and Settings

## Review

The Phase 4C development branch is `ezcodeofc/halocloset-2-more`. The implementation commit is `064a2a1b33fb84faeeb729fb663207726a4e0ec9`, based on the approved Sales commit `0059fd795861125394ae07e1ef35f2d0dcc213b1`. The stacked review targets `ezcodeofc/halocloset-2-sales`. [Phase 4C draft PR](https://github.com/ezcodeofc/halocloset-tracker/pull/5) · [Sales draft PR](https://github.com/ezcodeofc/halocloset-tracker/pull/4)

Open the [local tracker](http://127.0.0.1:3104) and choose **Explore the local demo**. The review server serves the Phase 4C source with synthetic settings. For a fresh session from the checkout, run `npm run dev` and open [the default local address](http://localhost:3000).

The local gallery is at `test-results-phase-4c-evidence/index.html`. Its 32 screenshots include light and dark captures at 390px and 1440px for More, Expenses, Add expense, Appearance, Account & security, password management and Workspace settings. Account and workspace captures use intercepted synthetic responses. Screenshots and test output stay outside Git.

## Screen changes

| Surface            | Review details                                                                                                                                                                                                                                                                                                                 |
| ------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| More               | Business groups Expenses, Reports, Tax-year reports and Purchases & Bundles. Preferences opens Appearance and Workspace settings. Account opens details and password management or signs out. The existing mobile and desktop navigation remains available.                                                                    |
| Expenses           | The all-time recorded business expense total is followed by payment history, newest paid date first. Rows show description, payment date, amount and optional notes. The primary action also serves the empty state. Dates & exports opens the existing Reports filters and export section.                                    |
| Add expense        | The existing description, decimal amount, payment date default and optional notes persist through the same form validation and write path. The form distinguishes general spending from costs already tracked against stock or sales. Notes expand on request, and the dialog keeps its header visible while the form scrolls. |
| Appearance         | Light, Dark and System share one group with a visible selection. The same preference reaches all screens and responds to live device theme changes. Grid and List preferences are still managed in Stock.                                                                                                                      |
| Workspace settings | The active workspace selector is available on mobile as well as desktop. Workspace details, members, owner invitations and pending invitations remain available. Creation, local demo reset and installation guidance use disclosure rows.                                                                                     |
| Account & security | Account details show the signed-in email. The existing password controls are available in a dedicated section, and sign-out is available from More and the desktop sidebar.                                                                                                                                                    |
| Reports            | Tax-year reports opens the existing UK date selector. Reports retains the monthly chart, bookkeeping reconciliations, expense history and item, purchase, sale and expense exports. The report explains its tax-preparation boundaries.                                                                                        |

Expense editing, deletion, categories and attachments are potential future improvements. Expense records currently use a description, amount, paid date and optional notes.

## Expense reconciliation

All four browser projects open the approved fixture in the actual tracker, verify the baseline, save a £20 expense dated 1 December 2026 and verify the resulting figures.

| Figure                                                       |    Before |     After |
| ------------------------------------------------------------ | --------: | --------: |
| Home · Total sales                                           | £1,600.00 | £1,600.00 |
| Home · Profit on sold items                                  |   £885.00 |   £885.00 |
| Home · Overall profit                                        |   £850.00 |   £830.00 |
| Home · Money spent on stock                                  |   £825.00 |   £825.00 |
| Home · Money spent in total                                  |   £920.00 |   £940.00 |
| Home · Cash position                                         |  −£255.00 |  −£275.00 |
| Expenses · Recorded business expenses                        |    £35.00 |    £55.00 |
| Reports · General business expenses for the fixture tax year |    £35.00 |    £55.00 |

Reports still shows £885.00 in realised item profit and £825.00 in purchase spending. Net cash movement is −£275.00. The single-day CSV contains the new expense for 1 December with £20.00. The test also verifies the default payment date, amount validation, optional notes, save feedback and restored focus. [Browser reconciliation](../tests/browser/home.spec.ts)

## Feature preservation

This checklist carries forward the [financial and workflow gates](phase-2.1-financial-clarity.md#feature-preservation-checklist-for-implementation), [Home review](phase-3-home.md), [Stock review](phase-4a-stock.md) and [Sales review](phase-4b-sales.md).

| Gate                             | Evidence                                                                                                                                                                                                                                                      |
| -------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Stock, Add Stock and attachments | Browser coverage checks individual and bundle purchases, exact costs and allocations, optional metadata, photographs, synthetic PDF receipts, file persistence, added dates, filters, sorting and Grid/List.                                                  |
| Inventory corrections and audit  | Browser and isolated database cases exercise purchase-price correction, whole-bundle reallocation, mistaken purchase removal, archiving, sale-history restrictions, retained reasons and audit data.                                                          |
| Sales and reversals              | Browser and isolated database cases cover recorded sales, eligible Edit sale, expected-price and fee guards, payout dates and filters, refunds, cancellations, stock restoration and retained direct costs.                                                   |
| Expenses and Reports             | Browser reconciliation verifies saved fields, tracked cash and profit, date ranges, chronological display, and the existing dated expense export. Existing report regressions cover monthly data and the other CSVs.                                          |
| Account and workspace            | Password and email link, recovery, reauthentication, sign out across tabs, invitations, switching and role visibility are exercised with intercepted auth and workspace requests. Delayed and failed switches keep earlier financial records out of view.     |
| Private Storage and membership   | Existing in-memory PostgreSQL tests cover workspace row scope, member and owner permissions, private Storage paths, attachment references and audit preservation.                                                                                             |
| Responsive and accessible layout | Edge and WebKit cover 320, 375, 390, 430, 768 and 1440px in both themes. The targeted cases check row targets, large amounts and long notes, page focus, keyboard dialog containment and restoration, navigation clearance and axe scans at 320px and 1440px. |

## Changed files

- `src/components/secondary.tsx` contains More, Expenses, workspace management and account details. `src/components/tracker.tsx` wires the existing state, navigation, reporting and actions.
- `src/components/forms.tsx`, `theme.tsx` and `auth.tsx` update expense entry, appearance and the password presentation. Existing auth, storage, persistence and financial commands remain in their existing modules.
- `src/app/secondary.css`, `inventory.css` and `layout.tsx` apply shared light and dark styling. `globals.css`, `mobile-redesign.css` and `theme.css` drop superseded layout rules.
- `src/app/design-preview/design-preview.tsx` gates the preview Add control on hydration. Browser specifications in `tests/browser/` cover the revised entry points, reconciliation, responsive layout and workspace permissions.

## Checks and remaining acceptance

- TypeScript and Prettier passed. All 115 Vitest checks passed, including the isolated PGlite database suite.
- Edge and WebKit passed 272 distinct development cases across the full run and targeted reruns. The full run logged 258 passes and 14 failures. The reruns recovered the More locator ambiguity, the timeouts during the parallel and interrupted run, and the preview readiness timeout. The 28 skips cover project-specific variants, the LAN-only demo and the four production-only probes run separately.
- The production build passed using Next.js’s Webpack option. The default Turbopack build exited while connecting to its CSS worker on this host. All four local production browser probes returned 404 for `/design-preview`, and a scan of generated production JavaScript, HTML and RSC assets found none of the five checked fixture markers.
- A controlled WebKit test reproduced the preview failure when Next.js scripts were held. The preview Add button accepted focus before its handler was available. The regression now holds scripts, checks the disabled state, releases scripts and waits for the page load. It verifies keyboard activation, focus containment, validation and the resulting stock and cash changes. The final check passed in all four browser projects and in three additional WebKit repetitions.
- Physical iPhone acceptance still covers native date and decimal keyboards, safe areas, scrolling and camera/gallery workflows. Physical Android attachment acceptance carries forward from Stock.
- Connected private Storage uploads and signed links still need acceptance in an authorised isolated project using synthetic workspaces. Local demo files and intercepted requests supply browser coverage.

Phase 4C ends at review. Release approval and Phase 5 approval remain separate.
