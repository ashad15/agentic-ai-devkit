# Workflow directory layout

Per-task artifacts mirror the `plans/` pattern: one `task_id` slug, one file set per build.

## Top-level folders

| Folder | Purpose | Naming |
|--------|---------|--------|
| [`plans/`](plans/) | Dense plan + human review brief | `<task_id>.plan.md`, `<task_id>.plan-brief.md` |
| [`handoffs/`](handoffs/) | Stage handoff JSON (machine-validated) | `<task_id>-<stage_id>.json` |
| [`intake/`](intake/) | Purified Figma / Sheet intake (read-only) | `<task_id>-figma-intake.json`, `<task_id>-sheet-intake.json` |
| [`test-cases/`](test-cases/) | Validator checklist per build | `<task_id>-test-case.json` |
| [`writeback/`](writeback/) | Human-gated sheet write-back plans (generated) | `<task_id>-sheet-writeback.plan.json` |
| [`schemas/`](schemas/) | JSON schemas + stage-handoff example |

## Contracts (root `.md` files)

| File | Owns |
|------|------|
| [`agent-instructions.md`](agent-instructions.md) | Pipeline precedence, scope contract, guardrails |
| [`plan-format.md`](plan-format.md) | Plan artifact shape |
| [`test-case-format.md`](test-case-format.md) | Test-case JSON shape + `sheet_origin` |
| [`intake-readonly-contract.md`](intake-readonly-contract.md) | Read-only intake rules |
| [`mcp-allowlist.md`](mcp-allowlist.md) | MCP read/write policy |

## Path helpers (tools)

`tools/intake/workflowPaths.js` resolves paths from `task_id`:

- `testCasePath(taskId)` → `docs/workflow/test-cases/<task_id>-test-case.json`
- `sheetIntakePath(taskId)` → `docs/workflow/intake/<task_id>-sheet-intake.json`
- `figmaIntakePath(taskId)` → `docs/workflow/intake/<task_id>-figma-intake.json`
- `writebackPlanPath(taskId)` → `docs/workflow/writeback/<task_id>-sheet-writeback.plan.json`

## Do not use (legacy)

- `docs/workflow/test-cases.json` — replaced by per-task files under `test-cases/`
- `docs/workflow/figma-intake.json` / `sheet-intake.json` at workflow root — use `intake/<task_id>-*.json`
- `docs/workflow/sheet-writeback.plan.json` at workflow root — use `writeback/<task_id>-*.plan.json`
