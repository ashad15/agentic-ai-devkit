# Workflow directory layout

Per-task artifacts mirror the `plans/` pattern: one `task_id` slug, one file set per build.

## Top-level folders

| Folder | Purpose | Naming |
|--------|---------|--------|
| [`instructions/`](instructions/) | Agent pipeline contracts | `agent-instructions.md` |
| [`plans/`](plans/) | Dense plan + human review brief | `<task_id>.plan.md`, `<task_id>.plan-brief.md` |
| [`handoffs/`](handoffs/) | Stage handoff JSON (machine-validated) | `<task_id>-<stage_id>.json` |
| [`intake/`](intake/) | Purified intake artifacts + intake/MCP contracts | `<task_id>-figma-intake.json`, `<task_id>-sheet-intake.json` |
| [`test-cases/`](test-cases/) | Validator checklist per build | `<task_id>-test-case.json` |
| [`writeback/`](writeback/) | Human-gated sheet write-back plans (generated) | `<task_id>-sheet-writeback.plan.json` |
| [`schemas/`](schemas/) | JSON schemas |

## Context bundles

Cross-session context under [`../context/`](../context/) — intake JSON + **`importantFiles.json`** (intake paths + repo code files). Resume via `/from-context <id>`.

## Contracts (root `.md` files)

| File | Owns |
|------|------|
| [`plan-format.md`](plan-format.md) | Plan artifact shape |

## Path helpers (tools)

`tools/intake/workflowPaths.js` resolves paths from `task_id`:

- `testCasePath(taskId)` → `docs/workflow/test-cases/<task_id>-test-case.json`
- `sheetIntakePath(taskId)` → `docs/workflow/intake/<task_id>-sheet-intake.json`
- `figmaIntakePath(taskId)` → `docs/workflow/intake/<task_id>-figma-intake.json`
- `writebackPlanPath(taskId)` → `docs/workflow/writeback/<task_id>-sheet-writeback.plan.json`
- `contextBundleDir(cid, slug)` → `docs/context/<id>-<slug>/`
- `contextIndexPath(bundleDir)` → `docs/context/<id>-<slug>/context.index.json`
- `importantFilesPath(bundleDir)` → `docs/context/<id>-<slug>/importantFiles.json`

Context bundle helpers: `tools/context/contextBundle.js` (`createContextBundle`, `syncContextBundle`, `resolveContextBundle`). Handoffs stay in `docs/workflow/handoffs/` only.

## Do not use (legacy)

- `docs/workflow/test-cases.json` — replaced by per-task files under `test-cases/`
- `docs/workflow/figma-intake.json` / `sheet-intake.json` at workflow root — use `intake/<task_id>-*.json`
- `docs/workflow/sheet-writeback.plan.json` at workflow root — use `writeback/<task_id>-*.plan.json`
- Root-level `agent-instructions.md`, `intake-readonly-contract.md`, `mcp-allowlist.md`, `test-case-format.md` — moved under `instructions/`, `intake/`, `test-cases/`
