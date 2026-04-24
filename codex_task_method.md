# Codex Task Method

This document explains how a Teammate agent should use Codex App to execute long-running engineering tasks in a way that is deliberate, recoverable, and easy for the next agent to continue.

## Purpose

The goal is not just to finish code. The goal is to finish code with:

- clear task decomposition
- visible progress
- bounded tool usage
- verification evidence
- reusable delivery artifacts

## When To Use This Method

Use this method when a task:

- spans multiple files or layers
- needs planning, review, QA, and delivery gates
- includes product, backend, frontend, or data-model work together
- benefits from an auditable run history

Use a lighter flow for one-line edits.

## Core Flow

Treat the run as a finite-state machine:

```text
Intake -> Plan -> Risk -> Execute -> Review -> QA -> Deliver -> Retro
```

If QA fails, route back to Execute. If the failure exposes a bad assumption, route back to Plan.

## Tooling Pattern

### 1. Read before writing

Inspect the repo layout, existing files, user-provided specs, and relevant skill instructions before editing.

### 2. Parallelize safe reads

Use parallel reads for independent file inspection, version checks, or status checks. Do not parallelize edits.

### 3. Track the run

Keep a small plan visible while working. Mark one step in progress at a time and update status when the work moves.

### 4. Edit with apply_patch

Use `apply_patch` for manual file edits. Use shell commands for dependency installation, builds, tests, and local server execution.

### 5. Browse only when needed

Use current official docs for external platform behavior, API limits, or deployment rules that may have changed.

## Recommended Artifact Set

For long tasks, create:

- `docs/ultra/task_manifest.md`
- `docs/ultra/work_packages.md`
- `docs/ultra/vetter_report.md`
- `docs/ultra/orchestration_log.md`
- `docs/ultra/qa_summary.md`
- `docs/ultra/final_deliverable.md`

These files are the context handoff. They let a future agent continue without reconstructing intent from raw chat.

## Task Decomposition Rules

Good work packages have:

- a clear goal
- explicit owned paths
- known dependencies
- concrete acceptance checks
- a retry assumption

Avoid vague packages like "do backend stuff" or "finish the UI".

## Execution Rules

During implementation, Teammate should:

- keep write scope narrow and explicit
- preserve existing user changes
- avoid destructive git or filesystem actions
- store behavior in code and docs, not only in chat
- prefer deterministic fallbacks over blocking on unavailable credentials

In this project, that meant:

- adding `mock` mode so the app is runnable without a YouTube API key
- versioning scoring and shortlist rules
- persisting raw snapshots and job events for replay

## Review Rules

Review should answer:

- Did the implementation satisfy the spec?
- What could regress?
- What evidence exists?
- What remains unverified?

If evidence is weak, do not promote the task to done.

## QA Rules

QA should include static verification and dynamic verification when the project is runnable.

For this project, the dynamic flow was:

1. Start the local server.
2. Hit `/api/health`.
3. Create a mock search job.
4. Wait for dashboard readiness.
5. Generate a shortlist.
6. Export XLSX.
7. Re-read dashboard to confirm persisted state.

## Delivery Rules

Final delivery should explain:

- what changed
- where the key files are
- what passed verification
- what remains as residual risk

Keep the final chat concise, but keep the repo artifacts detailed.

## This Run As Example

This repository is a reference run:

- spec source: `youtube_scrap_plan.txt`
- implementation output: full-stack MVP
- method output: this document plus `docs/ultra/*`
- deployment planning output: `cf_deployment_plan.md`

Teammate should use this project as a concrete template for future long-running Codex App tasks.
