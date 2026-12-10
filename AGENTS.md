<!-- BEGIN:nextjs-agent-rules -->

## This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` (resolved from this file's directory; in monorepos the `next` package may not be visible from the repo root) before writing any code. Heed deprecation notices.

This block is written and re-added by `next dev` — verify at `node_modules/next/dist/server/lib/generate-agent-files.js`. Removing it from a diff only re-creates the uncommitted change; committing it with your work keeps the tree clean.

<!-- END:nextjs-agent-rules -->

## Development workflow

- Once the workflow is on protected `main` and the approved `FeatureProtection` rule covers `feature/*`, create a dedicated `feature/<slug>` integration branch for each new feature from the latest protected `main` in the private canonical repository. Use a flat slug and verify that both required checks passed on the exact seed SHA before creating the feature branch. Use the [seed validation procedure](README.md#work-across-devices) when checks are missing or stale. Keep the original local history outside this repository.
- Create a temporary `ezcodeofc/<slug>` implementation branch from the dedicated feature branch. Commit and push the initial changes there, then open a draft PR into that feature branch. Keep related refinements on that branch and PR. Include scope, validation, limitations, financial and security implications, and migration, dependency and configuration status. Include checkpoint documentation in the reviewed PR wherever practical.
- Rebase unpublished temporary `ezcodeofc/*` implementation branches onto their current feature target as needed. Rebase a published temporary development branch only if it is exclusively controlled by the person rebasing it, has no dependent work, and its remote tip has been verified before the rebase. Publish rewritten history with `--force-with-lease=refs/heads/<branch>:<expected-remote-sha>` using that verified SHA. Unconditional force pushes are prohibited.
- Perform routine rebases before final review and approval. Rebasing a reviewed branch invalidates its previous approval. Rerun validation and obtain fresh explicit approval on the new exact head SHA.
- Use standard GitHub merge commits for implementation PRs into feature branches and release PRs into `main`. GitHub squash merges and rebase-and-merge are prohibited. Never rebase, force-push, or rewrite protected feature branches, `main`, historical checkpoints, or approved merged history. Route implementation changes through reviewed PRs and preserve merged PRs as the permanent review record.
- Immediately before every merge, fetch the latest target branch tip and verify it is an ancestor of the PR head. If the target advanced, update the temporary branch by merging the target tip or by rebasing under the policy above, then rerun required checks on the updated head and obtain approval for that revision. For a release into `main`, bring any missing `main` commits into the protected feature branch through a separate reviewed synchronisation PR.
- After the approved merge, fast-forward the local feature branch, verify source and ancestry, and preserve local evidence. Check both tips, dependent PRs and worktrees, and uncommitted or unmerged work before deleting a merged temporary branch locally and remotely.
- Release through a reviewed PR from the dedicated feature branch into protected `main`. Branch production hotfixes from protected `main`. Bring their ancestry into any affected in-flight feature through a separate reviewed sync PR.
- Preserve `feature/halocloset-2.0` and the `checkpoint/*` tags. Phase 8A used PR #15 and its original feature target. Retain completed protected feature branches while deletion protection applies, and record the release PR and final tip.
- Use the commands and supported tooling in [README.md](README.md). Run type, format, unit, isolated database, browser and build checks as relevant to the change.
- Keep the dependency lockfile and checked-in migration files together with their application changes. Add new migration files for later approved releases and preserve the contents of migrations already released.

## Data and releases

- Use demo data, synthetic fixtures or a dedicated development project for local work. Keep credentials, real environment files, private media, receipts, exports, backups and release evidence out of Git, including commit messages and test artifacts.
- Treat the live tracker, production Supabase and the storefront as separate targets. Production deployments, promotions, database migrations, permission changes and live-data tests require explicit approval for the named target and exact scope.
- Keep the Vercel Git connection and automatic production deployment behind separate explicit activation approval. Until activation, merging into protected `main` and manually deploying to production require separate explicit approvals. After activation, obtain explicit approval for both the release merge and its automatic production deployment before merging into `main`. Follow [the release procedure](README.md#prepare-an-explicitly-approved-production-release).
