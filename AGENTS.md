<!-- BEGIN:nextjs-agent-rules -->

## This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` (resolved from this file's directory; in monorepos the `next` package may not be visible from the repo root) before writing any code. Heed deprecation notices.

This block is written and re-added by `next dev` — verify at `node_modules/next/dist/server/lib/generate-agent-files.js`. Removing it from a diff only re-creates the uncommitted change; committing it with your work keeps the tree clean.

<!-- END:nextjs-agent-rules -->

## Development workflow

- Start each new feature on its own short-lived `ezcodeofc/` branch from the latest approved `feature/halocloset-2.0` checkpoint in the private canonical repository. Keep the original local history outside this repository.
- Commit and push the initial changes on the temporary branch, then open a draft PR targeting `feature/halocloset-2.0`. Keep related refinements on that branch and PR. Include scope, validation, limitations, financial and security implications, and migration, dependency and configuration status. Include checkpoint documentation in the reviewed PR wherever practical.
- Obtain explicit user approval before merging and use a standard GitHub merge commit. Direct implementation pushes to the feature branch, squash merges, rebases, force pushes and history rewrites are prohibited. Preserve merged PRs as the permanent review record.
- Before merging any PR, verify that its head includes the current target branch tip. If the target advanced, merge its tip into the working branch and rerun required checks on the updated head. For a release into `main`, bring any missing `main` commits into the protected feature branch through a separate reviewed merge PR.
- After the approved merge, fast-forward the local feature branch, verify source and ancestry, and preserve local evidence. Check dependent worktrees and uncommitted or unmerged work before safely deleting the merged temporary branch locally and remotely.
- Release through a consolidated feature-to-`main` PR. Branch production hotfixes from protected `main` and integrate them into the feature branch through a separate reviewed PR.
- Use the commands and supported tooling in [README.md](README.md). Run type, format, unit, isolated database, browser and build checks as relevant to the change.
- Keep the dependency lockfile and checked-in migration files together with their application changes. Add new migration files for later approved releases and preserve the contents of migrations already released.

## Data and releases

- Use demo data, synthetic fixtures or a dedicated development project for local work. Keep credentials, real environment files, private media, receipts, exports, backups and release evidence out of Git, including commit messages and test artifacts.
- Treat the live tracker, production Supabase and the storefront as separate targets. Production deployments, promotions, database migrations, permission changes and live-data tests require explicit approval for the named target and exact scope.
- Keep the Vercel Git connection and automatic production deployment behind separate explicit activation approval. Until activation, merging into protected `main` and manually deploying to production require separate explicit approvals. After activation, obtain explicit approval for both the release merge and its automatic production deployment before merging into `main`. Follow [the release procedure](README.md#prepare-an-explicitly-approved-production-release).
