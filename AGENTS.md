<!-- BEGIN:nextjs-agent-rules -->

## This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` (resolved from this file's directory; in monorepos the `next` package may not be visible from the repo root) before writing any code. Heed deprecation notices.

This block is written and re-added by `next dev` — verify at `node_modules/next/dist/server/lib/generate-agent-files.js`. Removing it from a diff only re-creates the uncommitted change; committing it with your work keeps the tree clean.

<!-- END:nextjs-agent-rules -->

## Development workflow

- Start from the private canonical repository, create a development branch from `main`, and use a reviewed pull request to merge. Keep the original local history outside this repository.
- Use the commands and supported tooling in [README.md](README.md). Run type, format, unit, isolated database, browser and build checks as relevant to the change.
- Keep the dependency lockfile and checked-in migration files together with their application changes. Add new migration files for later approved releases and preserve the contents of migrations already released.

## Data and releases

- Use demo data, synthetic fixtures or a dedicated development project for local work. Keep credentials, real environment files, private media, receipts, exports, backups and release evidence out of Git, including commit messages and test artifacts.
- Treat the live tracker, production Supabase and the storefront as separate targets. Production deployments, promotions, database migrations, permission changes and live-data tests require explicit approval for the named target and exact scope.
- Keep automatic production deployment disabled. Merging a pull request updates the source baseline. Follow the manual release checklist in [README.md](README.md) for a separately approved release.
