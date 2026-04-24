# TaskManifest

## Goal

Build the `youtube_scrap` MVP from the plan file as a working full-stack project and record the Codex App method so a `Teammate` agent can reuse the same long-task workflow.

## Context

- The project folder initially contained only `youtube_scrap_plan.txt`.
- The user explicitly invoked `ultra-vnext-core`.
- The solution needed both implementation and methodology artifacts.

## Success Criteria

- A runnable React + TypeScript + Vite frontend exists.
- A runnable Node + TypeScript + SQLite backend exists.
- The app supports search, enrich, score, shortlist, and XLSX export.
- The app includes engineering guardrails missing from the plan:
  - rule versioning
  - task state machine
  - dedupe strategy
  - raw snapshots
  - quota ledger
- A `codex_task_method.md` file explains how Teammate should run long tasks in Codex App.
- Ultra-style run artifacts are stored in `docs/ultra/`.

## Constraints

- Keep the MVP rule-driven; do not reintroduce AI modules.
- Preserve the scoring formula while making it versioned.
- Use local-first storage and simple deployment.
- Default to safe, reversible local operations.

## Non-Goals

- Contact scraping
- AI analysis or summarization
- Multi-user auth
- Production cloud deployment

## Expected Outputs

- Full project source
- Runtime docs
- Method doc for Teammate
- Ultra planning / QA / delivery artifacts

## Risk Level

`MEDIUM`

Reason:

- broad local writes across a new project
- dependency installation
- local server execution
- no destructive or external production mutations

## Acceptance Checks

- `npm test` passes
- `npm run build` passes
- Local dynamic smoke flow passes in mock mode
- Key docs exist and reflect the implementation

## Retry Assumptions

- transient build/test issues get one bounded retry after local diagnosis
- if YouTube API credentials are missing, fall back to `mock` mode instead of blocking the run
