# HaloCloset 2.0 Phase 7A readiness

## Approved source

Phase 7A started from `checkpoint/phase-6`, commit `e76cf54cc225a85c8c47c200c25309b4393dfc4c`, tree `8d5cb2cd46bab7836e87a58bd42672f59ea76bb9`. That checkpoint was 16 commits ahead of protected `main` at `15b18d3417ec053a02788455184975a2d924d1a9` across 74 changed files. The release comparison preserves the migrations, dependency manifests and lockfiles. The last recorded applied migration is `20261202192100_sale_price_correction.sql`. The recorded production rollback candidate is the released photo egress hotfix, deployment `dpl_9wP2TsP4BhEjSDZcShJZXamZ7ixm`. Confirm the rollback target at the separately approved release. [Phase 5C provenance](phase-5c-egress-integration.md)

Phase 7A adds PR validation and release documentation. The approved application and financial definitions carry forward, including the private photo compression, deferred signing, signed URL reuse and private Storage safeguards. [Phase 6B validation](phase-6b-self-assessment.md#validation)

Phase 7B consolidated approved implementation `78978acbecb2004328daf48b6e470edcbaca440d` through [PR #10](https://github.com/ezcodeofc/halocloset-tracker/pull/10). The protected feature branch and [checkpoint/phase-7a](https://github.com/ezcodeofc/halocloset-tracker/tree/checkpoint/phase-7a) point to merge commit `095ce8d7882bdc13e04921b894e287e8e8544198`. The merge preserves the approved tree `fb65798d2c90e98889d1da46d3b6c4015edd5c38` as the frozen candidate for [draft release PR #11](https://github.com/ezcodeofc/halocloset-tracker/pull/11).

## PR checks and MainProtection

The `PR validation` workflow runs for PRs targeting `feature/halocloset-2.0` or `main`. It uses a pinned Node.js version, `npm ci`, TypeScript, Prettier, Vitest including PGlite, a loopback-only disposable PostgreSQL 18 database and the supported Webpack production build. Gitleaks scans the PR commit range and merged checkout with redaction. The jobs use a read-only GitHub token for checkout and require no service credentials. Browser validation runs locally for release and relevant changes.

Active [MainProtection](https://github.com/ezcodeofc/halocloset-tracker/rules/28695008) covers the default branch `main`. Active [FeatureProtection](https://github.com/ezcodeofc/halocloset-tracker/rules/28750236) covers exactly `refs/heads/feature/halocloset-2.0`. Both require a PR, resolved conversations, up-to-date branches, and successful `Tracker validation` and `Secret scan` checks from GitHub Actions. They block deletion and force pushes and allow standard merge commits only. Both use zero required GitHub approving reviews, zero bypass actors, and no required code-owner review, last-pusher approval, linear history, signed commits, deployment or merge queue. Explicit user approval remains mandatory under the development workflow. Repository settings disable squash merges, rebase merges, automatic merging and automatic branch deletion.

Active [CheckpointTagProtection](https://github.com/ezcodeofc/halocloset-tracker/rules/28750237) blocks updates and deletion for `refs/tags/checkpoint/*` and permits creating new milestones. Both temporary Phase 6 and Phase 7A branches were removed after ancestry, worktree and open PR checks. Retain both historical egress branches through the production release.

## Synthetic regression reference

| Operational figure   | Baseline | After payout | After a £20 expense from baseline |
| -------------------- | -------: | -----------: | --------------------------------: |
| Total sales          |   £1,600 |       £1,600 |                            £1,600 |
| Cost of sold items   |     £575 |         £575 |                              £575 |
| Marketplace fees     |      £80 |          £80 |                               £80 |
| Other selling costs  |      £60 |          £60 |                               £60 |
| Profit on sold items |     £885 |         £885 |                              £885 |
| General expenses     |      £35 |          £35 |                               £55 |
| Overall profit       |     £850 |         £850 |                              £830 |
| Stock spending       |     £825 |         £825 |                              £825 |
| Total spending       |     £920 |         £920 |                              £940 |
| Money received       |     £665 |       £1,520 |                              £665 |
| Awaiting payout      |     £855 |           £0 |                              £855 |
| Unsold stock         |     £250 |         £250 |                              £250 |
| Cash position        |    −£255 |         £600 |                             −£275 |

Self Assessment shows £1,600 net recorded sales, £1,000 recorded costs and £600 provisional profit for the baseline and after the payout. The independent £20 expense raises recorded costs to £1,020 and reduces provisional profit to £580. All calculations use integer pence. Preserve the Sales, Purchases, Receipts, Expenses and Monthly summary Reports CSVs and the annual Self Assessment CSV.

Phase 7A.1 adds All time, This month and This year to Overview. Month-to-date and calendar year-to-date use London business dates and the same dated accounting as Reports for equivalent start and end dates. Awaiting payout, unsold stock and availability are current workspace balances. Restricted periods show Net cash movement and omit the proportional payout bar.

## Physical iPhone walkthrough

Use Safari on the same private Wi-Fi as the computer running the synthetic demo. Open the local review address and tap **Explore the local demo**. Use a plain object or a synthetic image for both pickers.

1. Open **Home**, **Stock**, **Add**, **Sales** and **More**. Check that bottom navigation and page actions clear the home indicator and screen edges.
2. From **Add**, choose **Add Single Item**. Open its date field and a price field to check the native date picker and decimal keyboard. Open **More Details**, take a photo, save the item and reopen it in **Stock**. Repeat with **Photo Library**. Check that the saved attachments display after reopening. Browser evidence covers compression and this physical check confirms the native picker result remains usable.
3. Scroll the Add and Sale dialogs with the keyboard open. Reach the final action, then dismiss each dialog and confirm focus and navigation still work.
4. In Safari, use **Share → Add to Home Screen**. Enable **Open as Web App** if offered. Open the icon and confirm the tracker loads. HTTP LAN access can verify Home Screen reopening when Safari offers it. Service-worker registration needs a trusted HTTPS origin and remains a separate check when the LAN URL uses HTTP.
5. Enable **Settings → Accessibility → VoiceOver**. Swipe through the navigation and an Add dialog. Check spoken labels, focus order, field editing and closing the dialog.

Record the iOS version and any failed or unavailable step. The visual and functional review is approved. Physical iPhone camera and gallery use and trusted HTTPS PWA acceptance remain unverified. Physical Android acceptance is excluded by release scope.

## Connected acceptance and recovery

Complete real Auth, two-workspace membership and private Storage acceptance only against an identified and authorised isolated Supabase environment. Use two synthetic accounts and workspaces, a single synthetic photo and a synthetic receipt. Verify allowed and denied reads and writes, then follow the photo through upload, compression, deferred signing, warm reuse, workspace switch and logout. Check receipt access independently. Intercepted browser responses and isolated SQL cover the app and policy contracts. The disposable Windows Docker stack published ports beyond loopback and was removed before creating test accounts or uploading media. Real Auth and Storage acceptance remains open. Verify loopback binding before populating a replacement stack.

The latest local encrypted capture completed on 2 December 2026 at 19:56 GMT, about two days before Phase 7A on 4 December. Local ciphertext lengths and SHA-256 hashes match its manifest. The historical capture record reports successful decryption and hash verification. Off-device recovery and a restored database and media set remain unverified. The release decision uses the existing capture and skips a fresh full backup. Business changes after the capture are outside its recovery coverage. A device failure can make the only known local copy unavailable. A Vercel rollback restores app code and leaves database and Storage recovery to their respective procedures.

## Controlled first production release

1. Phase 7A passed independent review and the user approved its consolidation through a GitHub merge commit.
2. The protected feature branch was synchronised and verified, and both merged temporary branches were removed using the [development workflow](../README.md#work-across-devices).
3. The approved rulesets and verified GitHub Actions checks are active on both protected branches.
4. Review [release PR #11](https://github.com/ezcodeofc/halocloset-tracker/pull/11). Record CI, iPhone and connected acceptance or explicit acceptance of outstanding risks, the backup decision, Hobby eligibility, exact scope and rollback plan before deployment.
5. Obtain explicit approval to merge into protected `main` using a standard merge commit.
6. Fetch and verify the exact merged commit, reviewed ancestry and expected source tree before preparing the release.
7. Obtain separate release approval for the named Vercel tracker and exact smoke and rollback scope. Archive the verified commit and stage it in a clean location outside unrelated Git checkouts. Check for an enclosing Git repository and verify the archive SHA-256 and staged content. Keep environment files and evidence outside Git.
8. Run the supported build and perform the controlled manual release. Verify the deployment ID, source commit and tree, archive digest, build and authorised smoke results against the intended tracker. Confirm the previous READY deployment is suitable for rollback. The Vercel Git metadata mismatch recorded in Phase 5C makes staging outside other checkouts important. [Phase 5C provenance](phase-5c-egress-integration.md#production-deployment-metadata)
9. Record the completed production checkpoint and keep local release evidence outside Git. The approved comparison requires no database migration. Use the approved rollback procedure if the agreed smoke checks fail.
10. After the controlled release, seek separate approval to connect GitHub to Vercel. The intended production branch is protected `main`, with automatic production deployment after an approved merge and unnecessary preview deployments disabled.

Keep the existing Supabase Free and Vercel Hobby arrangements for preparation. Vercel limits Hobby to personal, non-commercial use. Eligibility for a private tracker that supports resale activity is unresolved and needs a release decision before deploying. [Vercel Fair Use Guidelines](https://vercel.com/docs/limits/fair-use-guidelines#commercial-usage)

## First production release acceptance

HaloCloset 2.0 went live at 14:58 GMT on 4 December 2026. Both users confirmed that their production workspace smoke checks passed and normal business activity resumed. The recorded physical iPhone Safari walkthrough included the expected workspace and existing records, Home, Stock, Sales, More and Reports, the Overview period selector and a month-to-date sales reconciliation. Desktop Edge and iPhone WebKit emulation also rendered the production sign-in screen.

| Release record            | Verified value                             |
| ------------------------- | ------------------------------------------ |
| Released `main` commit    | `cd8016f070a9594fc3717d7ffb929b400267a85a` |
| Released Git tree         | `ae59b4f4415805722b49334ab4f85991e585a617` |
| Existing Vercel project   | `ezofc/halocloset-tracker`                 |
| Vercel project ID         | `prj_pWP95wt7VOKO4oU41F9TILyJLgVm`         |
| Live READY deployment     | `dpl_61dNAduZQys1NaThTvg75nRNjpE9`         |
| Previous READY deployment | `dpl_9wP2TsP4BhEjSDZcShJZXamZ7ixm`         |

The release PR passed **Tracker validation** and **Secret scan**. The production build used Node.js 24.x, `npm ci` and `npm run build -- --webpack`. The release required zero database migrations. [Release PR](https://github.com/ezcodeofc/halocloset-tracker/pull/11) · [Release CI](https://github.com/ezcodeofc/halocloset-tracker/actions/runs/47348267870)

The remaining checks are a fresh production sign-in, native iPhone camera and Photo Library for 2.0, installation and reopening as a PWA over trusted HTTPS, connected Auth and private Storage acceptance against an isolated Supabase project, off-device recovery and complete database and media restoration. The retained encrypted capture is dated 2 December 2026 and covers activity through that capture. Physical Android testing was outside the release scope.

## Git integration activation

The Phase 7E review covers the proposed settings. Installation or permission changes, connecting the project and enabling automatic production deployment each require explicit approval for that scope.

1. Merge the reviewed Phase 7E PR into the protected feature branch. With Git still disconnected, use an approved feature-to-`main` PR to place the deployment policy on protected `main`. Verify the passed checks, the merged SHA and its configuration. The production milestone remains on the released SHA.
2. In [Vercel project settings](https://vercel.com/ezofc/halocloset-tracker/settings), verify the project ID and production alias against the release record. Under **Build and Deployment**, keep Next.js, the repository root and Node.js 24.x. Set the Install Command override to `npm ci` and the Build Command override to `npm run build -- --webpack`. The first release supplied those commands as deployment-specific overrides. Set **Ignored Build Step** to **Don’t build anything** for the connection window.
3. Under **Environments → Production → Branch Tracking**, disable **Auto-assign Custom Production Domains** and set the Production Branch to `main` wherever the setting is available before connection. Verify the current alias after saving. If the promotion control is unavailable before linking or the live alias changes, leave the project disconnected and resolve the safeguard before proceeding.
4. Under **Environment Variables**, inspect scopes without revealing values. Keep the project’s Supabase URL, publishable key and demo flag in Production only. Check for shared variables and integration-provided values as well. Leave Preview and Development without production settings. Keep the production hostname assigned to the Production environment.
5. After approval, the repository owner opens **Settings → Git → Connected Git Repository** on the existing Vercel project, selects GitHub, and uses the `ezcodeofc` account. If GitHub requires installation or expanded access, open the Vercel app under **GitHub → Settings → Applications → Installed GitHub Apps**, select **Only select repositories**, and grant access to `halocloset-tracker` only where supported. Preserve existing grants that other projects depend on and pause for review if narrowing a grant would disrupt one. Return to the existing project’s Git settings, select `ezcodeofc/halocloset-tracker` and choose **Connect**. Vercel documents deployment on subsequent pushes and supplies no guarantee that connecting this existing project queues no deployment.
6. With both safeguards still in place, verify the repository connection, the `main` production branch, environment scopes, the deploy list and whether any candidate was queued or cancelled. Confirm that the live hostname still resolves to the accepted deployment ID. Resolve any unexpected deployment or alias activity before progressing. Keep the build and promotion safeguards in place until activation is approved.
7. After explicit activation approval, confirm the current live deployment and that no unapproved Production candidate is pending or eligible to take the alias. Set **Ignored Build Step** to **Only build production**, then re-enable **Auto-assign Custom Production Domains**. Recheck the live alias after each change. The first Git-triggered production deployment should come from a normal approved release merge. Use the [release workflow](../README.md#prepare-an-explicitly-approved-production-release) to verify it.

The branch configuration suppresses deployment before the build when it is present on the pushed branch. The dashboard preset also skips builds for older branches without the file. Vercel permits a branch to override the Ignore Command in source, so the security boundary for Production variables is the Production environment and protected branch selection. Retain GitHub’s existing required checks and require the Vercel Hobby owner’s linked GitHub identity for production commits. Verify Hobby eligibility with Vercel for resale use before activation. [Git configuration](https://vercel.com/docs/project-configuration/git-configuration) · [Build settings](https://vercel.com/docs/project-configuration/project-settings#ignored-build-step) · [Promotion controls](https://vercel.com/docs/deployments/promoting-a-deployment) · [GitHub App access](https://vercel.com/docs/git/vercel-for-github) · [Commit authorship](https://vercel.com/docs/deployments/troubleshoot-project-collaboration)

## Phase 8 · Deferred photo retention

A future proposal should automatically delete eligible sold-stock photos seven days after full payout is recorded, while preserving financial records, receipts, invoices, sales, refunds, audit history and tax records. Define eligibility for returns, reversed payouts, shared attachments and unresolved disputes. Consider a dry run and an audit trail before enabling automatic deletion. Phase 7A has no photo retention implementation.
