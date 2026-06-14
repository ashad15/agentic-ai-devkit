# Agent handoff guardrails

Machine-runnable checks for **stage handoff JSON**, aligned with `docs/workflow/schemas/stage-handoff.schema.json` and `docs/workflow/instructions/agent-instructions.md`.

## Commands

| Command | Purpose |
|---------|---------|
| `yarn agent:guardrails` | Smoke: runs `validate-handoff.js` on `tools/agent-guardrails/fixtures/stage-handoff.smoke.json`. |
| `yarn agent:guardrails:validate-handoff <path>` | Validate one handoff file (repo-relative or absolute). Pipeline stages use this on `docs/workflow/handoffs/<task_id>-<stage>.json`. |
| `yarn agent:guardrails:consistency-report` | Prints pass/fail trends from `docs/workflow/handoffs/consistency-log.jsonl`. |
| `yarn agent:open-plan-brief <path>` | Opens a `.plan-brief.md` in the editor (Cursor CLI → macOS `open` fallbacks). Used at `/t` STEP 1.5. |

## What `validate-handoff.js` checks

1. **Secrets** — Pattern scan on the raw JSON text (Stripe, AWS keys, GitHub PATs, generic secret-like strings).
2. **Schema shape enforcement** — Required fields, type checks, and **unknown-field rejection** (`additionalProperties` behavior) for top-level, `scope_contract`, and `evidence_refs`.
3. **`evidence_refs`** — Must be an array; each item needs `kind`, `ref`, `captured_at` (optional `graph_query_id`).
4. **Graph or skip** — Non-empty `graphify_skip_reason`, or graph evidence (`kind: graph_query` and/or `ref` / `graph_query_id` matching the query-id pattern).
5. **Drift guardrails** — Stage ID validity, planner-presence for non-planner stages, and task-scope similarity checks against planner handoff.
6. **Scope** — For `implementer` / `testCaseWriter`, `files_to_modify` must stay inside planner `scope_contract.allowed_write_roots` and outside `forbidden_prefixes`.
7. **Per-file** (only if the path exists) — Raw `axios` in `*Actions.js` (except axios helper from kit-profile); **`handleException` only on new implementer code** (git-added lines that introduce `try` + `_axios` + `catch` without `handleException` — legacy catches in touched files are not scanned); React Router v6 APIs when importing `react-router-dom`.
8. **Execution consistency telemetry** — Appends one JSON row per run to `docs/workflow/handoffs/consistency-log.jsonl` (status, error_count, top errors, stage/task metadata).
