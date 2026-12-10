# HaloCloset Tracker

A private Next.js application for tracking clothing inventory, sales, payouts and expenses. The initial GitHub baseline includes the Edit sale release and its database migration. See [Production baseline](docs/production-baseline.md) for source provenance.

## Set up a new computer

Install Git and Node.js 24 with npm 11. The migration was verified with Node.js 24.14.0 and npm 11.9.0. Install Microsoft Edge for the default Playwright projects. On Windows, use `npm.cmd` and `npx.cmd` if PowerShell blocks npm's script shims.

Sign in to GitHub using Git Credential Manager, GitHub CLI or an SSH key registered on that computer. Clone from GitHub into a new folder.

```sh
git clone https://github.com/ezcodeofc/halocloset-tracker.git
cd halocloset-tracker
npm ci
npm run dev
```

Open `http://localhost:3000` and choose **Explore the local demo** to work with browser-local data. Demo development works without a Supabase account or `.env.local`.

### HaloCloset 2.0 design preview

With `npm run dev` running, open [the design preview](http://localhost:3000/design-preview). The account button opens the sample scenarios. The sun and moon switch the preview theme. The preview uses its own synthetic records, and sample edits reset on refresh or when switching scenarios. It returns a 404 in production builds.

See the [Phase 2 design review](docs/phase-2-design-preview.md) for the tracker audit and design system, and the [Phase 2.1 review](docs/phase-2.1-financial-clarity.md) for the proposed financial labels and feature-preservation checklist.

See the [Phase 3 Home review](docs/phase-3-home.md) for the actual dashboard, reconciliation and test coverage.

See the [Phase 4A Stock review](docs/phase-4a-stock.md) for Stock and Add Stock, workflow preservation and financial reconciliation.

See the [Phase 4B Sales review](docs/phase-4b-sales.md) for the Sales workspace and the sale, correction, payout and reversal workflows.

### Optional development Supabase project

Copy `.env.example` to `.env.local` with `cp .env.example .env.local` on macOS or Linux, or `Copy-Item .env.example .env.local` in PowerShell. Enter the URL and publishable key from a dedicated development Supabase project. Obtain credentials directly from its dashboard on the new device, or retrieve them from your password manager. Keep administrative credentials, service-role keys and database passwords in the password manager. The browser receives `NEXT_PUBLIC_` values and the app only needs the publishable client key.

For an empty, isolated development project, prepare its schema from the checked-in SQL in filename order. Use synthetic data and test accounts. Set the development Auth site URL and callback allowlist to match your local address, including `http://localhost:3000/auth/callback` at the default port.

1. `supabase/migrations/202610130001_tracker.sql`
2. `supabase/migrations/202610150001_inventory_corrections.sql`
3. `supabase/migrations/20261202192100_sale_price_correction.sql`

Keep `.env.local` and any local Supabase or Vercel state on the computer. Use GitHub to transfer source and the placeholder-only `.env.example`.

## Validate a change

From the repository root, with production credentials absent from your shell and local environment files, run these checks.

```sh
npm run typecheck
npm run format:check
npm test
npm run build -- --webpack
```

`npm test` runs Vitest, including an in-memory PostgreSQL suite that exercises the checked-in SQL with fixtures. The project uses TypeScript and Prettier checks and has no separate lint script. The supported production-mode check uses Webpack.

For the full browser suite, start from a clean test shell and stop any server on port 3000. Use the settings below so the auth specs can intercept fake Supabase requests and the demo specs can use synthetic browser-local records.

```sh
NEXT_PUBLIC_SUPABASE_URL=https://supabase.example.invalid \
  NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY=fixture-publishable-key \
  NEXT_PUBLIC_ENABLE_DEMO=true npm run test:browser
```

```powershell
$env:NEXT_PUBLIC_SUPABASE_URL = 'https://supabase.example.invalid'
$env:NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY = 'fixture-publishable-key'
$env:NEXT_PUBLIC_ENABLE_DEMO = 'true'
npm.cmd run test:browser
```

Clear any overrides for `PLAYWRIGHT_BASE_URL` and `PLAYWRIGHT_PRODUCTION` to use a fresh local dev server. Close the test shell when finished. The default projects cover Edge at two mobile widths and one desktop width. For optional WebKit coverage, install it with `npx playwright install webkit`, set `PLAYWRIGHT_WEBKIT=1`, and run `npm run test:browser -- --project=webkit-mobile`.

For multi-session sale-price tests, initialise a disposable PostgreSQL 17 or 18 cluster and create an empty `sale_price_concurrency_test` database owned by `postgres`. Bind the cluster to loopback on port `55492`, make `psql` available on `PATH`, and run `node scripts/test-sale-price-concurrency.mjs`. Set `SALE_PRICE_TEST_DB_PORT` or `SALE_PRICE_TEST_PSQL` if you choose a different local port or executable. The harness loads the schema and synthetic fixtures into the disposable database. Stop and discard that cluster after testing.

## Work across devices

Use the dedicated feature workflow once the validation workflow is on protected `main` and the approved `FeatureProtection` ruleset covers `feature/*`. Create one `feature/<slug>` integration branch per feature from the latest protected `main`. Use a single slug, such as `feature/photo-cleanup`. Phase 8A keeps [PR #15](https://github.com/ezcodeofc/halocloset-tracker/pull/15) and `feature/halocloset-2.0` as its review and integration records.

For rollout, verify the seed workflow on `main` before seeking explicit approval to widen FeatureProtection. Then verify the effective rules for the historical branch and a new `feature/<slug>` name, and confirm both checks appear on the first implementation PR.

Fetch from the private canonical repository and verify both required GitHub Actions checks succeeded on the exact `origin/main` SHA. If the checks are missing or stale, create a fresh temporary seed ref pointing at that SHA. Its push runs **Tracker validation** and **Secret scan**. Verify both results on the seed SHA from that push, then fetch again and confirm `main` still points at it before creating the protected feature branch. If `main` advanced, validate the new tip. The following Bash example uses `your-change` as the slug.

```sh
slug=your-change
main_sha=$(git fetch --no-tags origin >&2 && git rev-parse --verify origin/main)
```

If that SHA needs fresh checks, push the temporary seed ref.

```sh
seed_ref="ezcodeofc/feature-seed-${slug}-$(git rev-parse --short "$main_sha")-$(date -u +%Y%m%d%H%M%S)"
test -n "$main_sha" && git push origin "$main_sha:refs/heads/$seed_ref"
```

Once the seed SHA is verified, create the integration branch at that commit, publish the new ref, and make implementation commits on a separate branch.

```sh
git fetch --no-tags origin &&
  test "$(git rev-parse origin/main)" = "$main_sha" &&
  git switch -c "feature/$slug" "$main_sha" &&
  git push -u origin "feature/$slug" &&
  git switch -c "ezcodeofc/$slug"
```

After editing on the implementation branch, review and stage each intended file.

```sh
git status --short
git add path/to/changed-file
git diff --cached
git commit -m "Describe the change"
git push -u origin "ezcodeofc/$slug"
```

Open a draft PR into the dedicated `feature/<slug>` branch after the initial push. Continue related refinements in the same branch and PR. Describe scope, validation, limitations, financial and security implications, and migration, dependency and configuration status. Include checkpoint updates in the reviewed PR wherever practical. Review the full diff and check for environment files, real records or media, generated output and deployment settings before publishing. The [PR workflow](.github/workflows/pr-validation.yml) checks dependency installation, types, formatting, Vitest, isolated PostgreSQL concurrency, the production build and secrets. Run browser acceptance locally as the change warrants.

Rebase an unpublished temporary `ezcodeofc/*` implementation branch onto its current feature target as needed. For a published temporary development branch, rebase only when you control it exclusively and have confirmed that no other work depends on it. Verify and record its remote tip SHA before rebasing. When publishing the rewritten history, set `branch` to that temporary branch name and `expected_sha` to the verified remote SHA.

```sh
git push --force-with-lease="refs/heads/$branch:$expected_sha" origin "HEAD:refs/heads/$branch"
```

If the lease is rejected, inspect the remote changes before proceeding. Unconditional force pushes are prohibited. Perform routine rebases before final review and approval. Rebasing an already reviewed branch invalidates its previous approval. Rerun validation and obtain fresh explicit approval for the new exact head SHA.

Use **Create a merge commit** for implementation PRs into feature branches and release PRs into `main`, after explicit user approval. GitHub squash merges and rebase-and-merge are prohibited. Never rebase, force-push, or rewrite protected feature branches, `main`, historical checkpoints, or approved merged history. Route implementation changes through reviewed PRs and preserve merged PRs as the permanent review record.

Immediately before every merge, fetch the latest target branch tip and verify it is an ancestor of the PR head. If the target advanced, merge it into the temporary branch or rebase that branch under the policy above. Rerun the required checks and obtain approval for the updated head. For a feature-to-`main` release, start a temporary sync branch from the protected feature tip, merge `origin/main` into it, and open a separate sync PR into the feature branch. Review its tree and ancestry, run the required checks and obtain explicit approval before merging. Recheck the release PR against the latest `main`.

After the merge, fetch and fast-forward your local feature branch. Compare its tree with the reviewed source, verify the reviewed head is an ancestor, and preserve local evidence outside Git. Check `git worktree list --porcelain`, worktree status and both local and remote tips for dependent checkouts or unmerged work. Once those checks pass, delete the merged temporary branch with `git branch -d` and remove its remote branch. Authenticate on each device and resume work from the existing remote review branch when needed. Keep original local history and backups outside the GitHub clone.

Open a release PR from the approved integration branch into protected `main`. Require successful **Tracker validation** and **Secret scan** on the final reviewed revision. Branch production hotfixes from protected `main` and bring their ancestry into affected features through a separate reviewed sync PR.

Preserve `feature/halocloset-2.0` and the `checkpoint/*` tags. With deletion protection active, retain completed remote feature branches and record their final tips and merged release PRs. Retire their local branches and temporary implementation or seed refs only after verifying that their exact tips are reachable from a retained protected branch and that no open PR, worktree or unmerged work depends on them. Keep deletion rules and bypass settings in force during cleanup.

## Prepare an explicitly approved production release

HaloCloset 2.0 was released manually on 4 December 2026. Until the Git integration and automatic production deployment are separately approved and activated, obtain separate explicit approvals for a protected `main` merge and any manual production deployment. Verify the merged tree, stage its Git archive outside other checkouts, and record the archive SHA-256, build, deployment and rollback target. Keep raw release evidence and archives outside Git. [First release and acceptance](docs/phase-7a-readiness.md#first-production-release-acceptance)

After activation, follow this release procedure.

1. Complete the implementation PR into its dedicated protected feature branch using the [feature workflow](#work-across-devices). Pass **Tracker validation** and **Secret scan**, obtain explicit user approval, and use a standard GitHub merge commit.
2. Open a release PR from the protected feature branch into protected `main`. Fetch both refs immediately before merging. The first count from `git rev-list --left-right --count origin/main...origin/feature/your-change` must be zero. Verify the exact source and successful **Tracker validation** and **Secret scan** on the final revision. If `main` advances, repeat the reviewed sync and refresh the checks and approval. Record the production targets, expected changes, verification and rollback. Obtain separate explicit approval for any migration or live-data test in the release scope.
3. Obtain explicit user approval to merge the reviewed revision **and automatically deploy it** to the production tracker. Use **Create a merge commit**. GitHub gates the merge. Vercel builds `main` and promotes a successful production deployment.
4. Verify the merged SHA, the Vercel deployment’s source SHA and READY status, and the deployment serving the production hostname. Run the authorised smoke checks, record acceptance and retain rollback evidence.

Use the existing `ezofc/halocloset-tracker` Vercel project. The production branch is `main` and [vercel.json](vercel.json) suppresses automatic Git deployments from all other branches that carry the policy. Set the project’s **Ignored Build Step** to **Only build production** as a fallback for older branches that lack the policy. Use Node.js 24.x, `npm ci` and `npm run build -- --webpack`. Keep production environment variables scoped to Production and use synthetic fixtures or a dedicated development Supabase project elsewhere. GitHub Actions runs validation with no deployment credentials. [Git integration activation procedure](docs/phase-7a-readiness.md#git-integration-activation)
