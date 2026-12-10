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

Fetch from the private canonical repository. Start each new feature on its own temporary branch from the latest approved checkpoint on `feature/halocloset-2.0`. Verify the checkpoint commit before branching.

```sh
git switch feature/halocloset-2.0
git pull --ff-only
git switch -c ezcodeofc/your-change
# After editing, review the changes and stage each intended file.
git status --short
git add path/to/changed-file
git diff --cached
git commit -m "Describe the change"
git push -u origin ezcodeofc/your-change
```

Open a draft PR into `feature/halocloset-2.0` after the initial push. Continue related refinements in the same branch and PR. Describe scope, validation, limitations, financial and security implications, and migration, dependency and configuration status. Include checkpoint updates in the reviewed PR wherever practical. Review the full diff and check for environment files, real records or media, generated output and deployment settings before publishing. The [PR workflow](.github/workflows/pr-validation.yml) checks dependency installation, types, formatting, Vitest, isolated PostgreSQL concurrency, the production build and secrets. Run browser acceptance locally as the change warrants.

Obtain explicit user approval before merging and select **Create a merge commit** on GitHub. Preserve the approved ancestry and merged PR as the permanent review record. Direct implementation pushes to the feature branch, squash merges, rebases, force pushes and history rewrites are prohibited.

Before merging any PR, fetch the current target tip and verify that it is an ancestor of the PR head. If the target advanced, merge it into the working branch and rerun the required checks on the updated head. For a feature-to-`main` release, integrate missing `main` commits into the protected feature branch through a separate reviewed merge PR, then recheck the release PR.

After the merge, fetch and fast-forward your local feature branch. Compare its tree with the reviewed source, verify the reviewed head is an ancestor, and preserve local evidence outside Git. Check `git worktree list --porcelain`, worktree status and both local and remote tips for dependent checkouts or unmerged work. Once those checks pass, delete the merged temporary branch with `git branch -d` and remove its remote branch. Authenticate on each device and resume work from the existing remote review branch when needed. Keep original local history and backups outside the GitHub clone.

Open a consolidated release PR from the approved feature branch into protected `main`. Require successful **Tracker validation** and **Secret scan** checks on both protected branches. Branch production hotfixes from protected `main`, then integrate the reviewed hotfix into the feature branch through a separate PR.

## Prepare an explicitly approved production release

HaloCloset 2.0 was released manually on 4 December 2026. Until the Git integration and automatic production deployment are separately approved and activated, obtain separate explicit approvals for a protected `main` merge and any manual production deployment. Verify the merged tree, stage its Git archive outside other checkouts, and record the archive SHA-256, build, deployment and rollback target. Keep raw release evidence and archives outside Git. [First release and acceptance](docs/phase-7a-readiness.md#first-production-release-acceptance)

After activation, follow this release procedure.

1. Start from the approved feature checkpoint on a temporary branch. Open a draft PR into `feature/halocloset-2.0`, pass **Tracker validation** and **Secret scan**, and obtain explicit user approval. Use a standard GitHub merge commit and follow the [safe branch cleanup procedure](#work-across-devices).
2. Open a consolidated release PR from the protected feature branch into protected `main`. Verify the exact source and successful **Tracker validation** and **Secret scan** on the final PR revision. Record the production targets, expected changes, verification and rollback. Obtain separate explicit approval for any migration or live-data test in the release scope.
3. Obtain explicit user approval to merge the reviewed revision **and automatically deploy it** to the production tracker. Use **Create a merge commit**. GitHub gates the merge. Vercel builds `main` and promotes a successful production deployment.
4. Verify the merged SHA, the Vercel deployment’s source SHA and READY status, and the deployment serving the production hostname. Run the authorised smoke checks, record acceptance and retain rollback evidence.

Use the existing `ezofc/halocloset-tracker` Vercel project. The production branch is `main` and [vercel.json](vercel.json) suppresses automatic Git deployments from all other branches that carry the policy. Set the project’s **Ignored Build Step** to **Only build production** as a fallback for older branches that lack the policy. Use Node.js 24.x, `npm ci` and `npm run build -- --webpack`. Keep production environment variables scoped to Production and use synthetic fixtures or a dedicated development Supabase project elsewhere. GitHub Actions runs validation with no deployment credentials. [Git integration activation procedure](docs/phase-7a-readiness.md#git-integration-activation)
