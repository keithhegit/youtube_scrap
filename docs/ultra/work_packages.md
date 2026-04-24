# WorkPackages

## WP-1 Foundation

- Goal: scaffold project, shared rule layer, build chain
- Owned paths:
  - `package.json`
  - `tsconfig.json`
  - `vite.config.ts`
  - `src/shared/*`
  - `index.html`
- Acceptance:
  - dependencies install cleanly
  - test/build scripts exist

## WP-2 Backend Pipeline

- Goal: implement SQLite-backed job pipeline and provider adapters
- Owned paths:
  - `src/server/*`
- Acceptance:
  - search job creation works
  - results persist
  - shortlist persists
  - export persists
  - quota ledger persists

## WP-3 Frontend Workbench

- Goal: implement search, dashboard, table, detail, export interactions
- Owned paths:
  - `src/web/*`
- Acceptance:
  - UI can create jobs
  - UI can show results and statuses
  - UI can trigger shortlist and export

## WP-4 Documentation And Delivery

- Goal: document runtime, method, planning, QA, and delivery
- Owned paths:
  - `README.md`
  - `codex_task_method.md`
  - `docs/ultra/*`
- Acceptance:
  - Teammate-oriented method is explicit
  - final deliverable and evidence are auditable

## Serial / Parallel Notes

- WP-1 had to finish before WP-2 and WP-3.
- WP-2 and WP-3 were developed in sequence because the UI depended on the API contract.
- WP-4 ran after implementation and verification stabilized.
