# Cloudflare Deployment Plan

This project currently runs as a local Node.js app:

- Vite serves the React frontend.
- Express serves `/api/*`.
- `better-sqlite3` stores data in a local SQLite file.

Cloudflare Pages and D1 need a different runtime shape. Pages can host the Vite frontend, but the backend must move from Express/Node SQLite to Pages Functions or a Worker using D1 bindings.

## Target Architecture

Recommended first Cloudflare architecture:

- Cloudflare Pages hosts the React/Vite static frontend.
- Pages Functions implement `/api/*`.
- D1 replaces local SQLite.
- Secrets and environment variables are stored in Cloudflare Workers & Pages settings.
- YouTube API calls run inside Pages Functions.

Worker split is optional at first. Add a standalone Worker later only if background jobs, queues, cron, or service reuse become necessary.

## Why Refactor Is Required

The current backend uses:

- `express`
- `better-sqlite3`
- local filesystem paths for database and XLSX exports

Cloudflare Pages Functions and Workers do not run a persistent Node server and cannot use `better-sqlite3`. D1 is accessed through a binding such as `env.DB`.

XLSX export also needs a storage decision:

- MVP option: generate XLSX in-memory and return it directly from a Function response.
- Scalable option: generate export content in a Worker and store files in R2, then keep export metadata in D1.

## Deployment Phases

## Phase 1: Prepare Static Pages Deployment

Goal: deploy the current frontend shell to Pages while keeping API migration explicit.

1. Connect GitHub repository `keithhegit/youtube_scrap` to Cloudflare Pages.
2. Configure Pages:
   - Framework preset: `Vite`
   - Build command: `npm run build:web`
   - Build output directory: `dist/web`
   - Root directory: repository root
3. Add a Pages project name such as `youtube-scrap`.
4. Verify the frontend loads on the Pages preview URL.

Reference: Cloudflare's Pages build configuration lists React/Vite builds as `npm run build` with `dist` output by default. This project uses `dist/web`, so set the output directory explicitly.

## Phase 2: Add Wrangler Configuration

Create a `wrangler.toml` or `wrangler.jsonc` when API migration begins.

Example `wrangler.toml`:

```toml
"$schema" = "./node_modules/wrangler/config-schema.json"
name = "youtube-scrap"
pages_build_output_dir = "dist/web"
compatibility_date = "2026-04-24"

[[d1_databases]]
binding = "DB"
database_name = "youtube_scrap"
database_id = "<PRODUCTION_DATABASE_ID>"

[vars]
YOUTUBE_DATA_SOURCE = "youtube"
YOUTUBE_QUOTA_LIMIT = "10000"
```

Secrets should not go into the file:

```bash
npx wrangler pages secret put YOUTUBE_API_KEY
```

Cloudflare recommends treating Wrangler configuration as the source of truth when using Wrangler.

## Phase 3: Create D1 Database

Create the production database:

```bash
npx wrangler d1 create youtube_scrap
```

Copy the returned `database_id` into `wrangler.toml`.

Recommended local database binding name:

```text
DB
```

## Phase 4: Convert SQLite Schema To D1 Migrations

Create D1 migrations:

```bash
npx wrangler d1 migrations create youtube_scrap init
```

Move the current table definitions from `src/server/db.ts` into SQL migration files under `migrations/`.

Schema changes needed:

- Keep `jobs`.
- Keep `job_events`.
- Keep `video_candidates`.
- Keep `results`.
- Keep `exports`.
- Keep `quota_usage_logs`.
- Store JSON fields as `TEXT`, as the current app already does.
- Keep version fields:
  - `scoring_version`
  - `filter_version`
  - `dedupe_version`

Apply migrations locally:

```bash
npx wrangler d1 migrations apply youtube_scrap --local
```

Apply migrations remotely:

```bash
npx wrangler d1 migrations apply youtube_scrap --remote
```

## Phase 5: Move API From Express To Pages Functions

Target file layout:

```text
functions/
  api/
    health.ts
    dashboard.ts
    jobs/
      search.ts
      [jobId]/
        shortlist.ts
        export.ts
```

Map current endpoints:

- `GET /api/health` -> `functions/api/health.ts`
- `GET /api/dashboard` -> `functions/api/dashboard.ts`
- `POST /api/jobs/search` -> `functions/api/jobs/search.ts`
- `POST /api/jobs/:jobId/shortlist` -> `functions/api/jobs/[jobId]/shortlist.ts`
- `POST /api/jobs/:jobId/export` -> `functions/api/jobs/[jobId]/export.ts`

Refactor repository layer:

- Replace `better-sqlite3` synchronous calls with D1 async calls.
- Replace `Database.prepare(...).run/get/all` with `env.DB.prepare(...).bind(...).run/first/all`.
- Keep shared rule logic in `src/shared`.
- Keep provider logic that uses `fetch`, because it works in the Cloudflare runtime.

Pages Functions can access D1 on `context.env.DB` after the binding is configured.

## Phase 6: Export Strategy

Start with direct response export:

- Query rows from D1.
- Build XLSX in memory.
- Return `Response` with XLSX content headers.

If export files must be persistent:

- Add R2 bucket binding, for example `EXPORTS`.
- Store XLSX files in R2.
- Store export metadata in D1.
- Return signed or public download URLs according to access policy.

## Phase 7: Optional Worker Split

Keep API inside Pages Functions until there is a concrete need.

Add a standalone Worker if:

- search jobs become long-running
- export generation needs background execution
- quota usage needs scheduled reconciliation
- multiple frontends need the same API
- queue-based retries are needed

Possible Worker architecture:

- Pages serves frontend only.
- Pages Functions proxy lightweight requests to Worker through a service binding.
- Worker owns D1, queue consumers, YouTube calls, and export generation.
- D1 remains the system of record.

## Phase 8: Cloudflare Environment Setup

Production variables:

- `YOUTUBE_DATA_SOURCE=youtube`
- `YOUTUBE_QUOTA_LIMIT=10000`

Production secrets:

- `YOUTUBE_API_KEY`

Preview environment:

- Use a separate D1 preview database.
- Use a separate YouTube API key or set `YOUTUBE_DATA_SOURCE=mock`.
- Re-declare preview bindings explicitly in Wrangler config if using environment overrides.

## Phase 9: CI And Deployment Flow

Recommended GitHub -> Pages flow:

1. Push to `main`.
2. Cloudflare Pages installs dependencies.
3. Cloudflare Pages runs `npm run build:web`.
4. Pages deploys `dist/web`.
5. Functions deploy with the Pages project.

Recommended manual validation commands:

```bash
npm test
npm run build:web
npx wrangler pages dev dist/web
npx wrangler d1 migrations apply youtube_scrap --local
```

Recommended release checklist:

- migrations applied remotely
- production D1 binding exists
- preview D1 binding exists
- `YOUTUBE_API_KEY` secret exists
- `GET /api/health` passes on preview
- create job works in preview
- shortlist works in preview
- export returns a valid XLSX

## Phase 10: Suggested Refactor Order

1. Add `wrangler.toml`.
2. Add D1 migrations.
3. Introduce a `Repository` interface shared by local and D1 implementations.
4. Keep current local repository as `SqliteRepository`.
5. Add `D1Repository`.
6. Move Express route handlers into reusable request handler functions.
7. Create Pages Functions that call those handlers with `D1Repository`.
8. Switch export to in-memory response or R2-backed storage.
9. Remove Node-only runtime assumptions from production path.
10. Deploy preview and verify.

## Official References

- Cloudflare Pages build configuration: https://developers.cloudflare.com/pages/configuration/build-configuration/
- Cloudflare Pages Functions: https://developers.cloudflare.com/pages/functions/
- Pages Function bindings and D1 bindings: https://developers.cloudflare.com/pages/functions/bindings/
- Pages Wrangler configuration: https://developers.cloudflare.com/pages/functions/wrangler-configuration/
- Wrangler D1 commands: https://developers.cloudflare.com/workers/wrangler/commands/d1/
- Workers Wrangler configuration and D1 bindings: https://developers.cloudflare.com/workers/wrangler/configuration/
