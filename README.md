# YouTube Scrap

`YouTube Scrap` is a local-first creator discovery workbench for finding small to mid-sized YouTube channels with strong relative performance instead of headline view counts.

## What Ships

- React + TypeScript + Vite frontend with:
  - home search hero
  - workbench dashboard
  - quota sidebar
  - sortable candidate table
  - creator detail panel
  - shortlist and XLSX export actions
- Node.js + TypeScript backend with:
  - SQLite persistence
  - job stage tracking
  - quota usage ledger
  - raw API snapshot storage
  - scoring, dedupe, shortlist, export services
- Dual data source strategy:
  - `mock` mode for deterministic demos
  - `youtube` mode for real YouTube Data API calls when `YOUTUBE_API_KEY` is configured

## MVP Chain

`search -> enrich -> score -> shortlist -> export`

The MVP intentionally excludes contact scraping and AI analysis so the core path stays explainable, reproducible, and easy to audit.

## Engineering Guardrails Added

- Versioned scoring, filter, dedupe, and task-state rules
- Channel-level dedupe so one creator does not flood the shortlist
- Persistent job events for state-machine replay
- Raw search/video/channel snapshots stored with each result
- Pacific Time quota ledger for daily YouTube quota accounting
- Deterministic export context with rule-version metadata embedded

## Quick Start

```bash
npm install
npm run dev
```

Frontend: `http://localhost:5173`

Backend: `http://localhost:8787`

Production build:

```bash
npm run build
npm start
```

## Environment

Copy `.env.example` to `.env` and adjust as needed.

Important variables:

- `YOUTUBE_DATA_SOURCE=mock|youtube`
- `YOUTUBE_API_KEY=...`
- `YOUTUBE_QUOTA_LIMIT=10000`
- `DATABASE_PATH=./data/youtube_scrap.db`

If `sourceMode=auto`, the app uses real YouTube mode only when both `YOUTUBE_DATA_SOURCE=youtube` and `YOUTUBE_API_KEY` are present. Otherwise it falls back to `mock`.

## Key Files

- `src/server/app.ts`: REST API and static asset wiring
- `src/server/db.ts`: SQLite schema and repository
- `src/server/services/job-runner.ts`: end-to-end pipeline orchestration
- `src/server/services/providers/`: mock and real provider adapters
- `src/shared/rules.ts`: scoring formula and rule versions
- `src/web/App.tsx`: workbench UI
- `codex_task_method.md`: Codex App long-task method for Teammate
- `docs/ultra/`: ultra-vNext planning, risk, QA, and delivery artifacts

## Verification

- `npm test`
- `npm run build`
- Dynamic API smoke flow in mock mode:
  - create job
  - verify dashboard readiness
  - generate shortlist
  - export XLSX

## Reference Docs

- [search.list quota cost](https://developers.google.com/youtube/v3/docs/search/list)
- [videos.list quota cost](https://developers.google.com/youtube/v3/docs/videos/list)
- [quota reset and daily 10,000-unit default](https://developers.google.com/youtube/v3/determine_quota_cost)
