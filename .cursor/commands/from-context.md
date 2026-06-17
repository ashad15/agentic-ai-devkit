Load everything saved for a previous `/t` build — product intake **and** code file locations — then continue work without re-fetching Jira/Figma or re-discovering files.

## 1. INPUT

{{input}}

Numeric context id (e.g. `631`) from when `/t` reported **Context id 631**. Optional: what to do next.

## 2. WHAT YOU GET (no re-work)

The folder `docs/context/631-<slug>/` already contains:

| Saved at | File | Purpose |
|----------|------|---------|
| `/t` STEP 0 — Jira/Figma/Notion fetch | `jira-intake.json`, `figma-intake.json`, `notion-intake.json` | Product story, AC, design — **do not re-run intake MCP** |
| Planner / implementer | `importantFiles.json` → `code[]` | Exact repo paths (RS, dashboard, …) where code lives — **do not re-explore the codebase** |

## 3. PREFLIGHT (mandatory)

a. `yarn context:resolve --id <id>`
b. Read **`importantFiles.json`** — master list.
c. Read every file in `intake[]` (product context).
d. Read every file in `code[]` (source files) — these are your touch points.
e. Only if plan work is needed: read `docs/workflow/plans/<task_id>.plan.md` (plan is **not** inside the context folder).

## 4. BEHAVIOR

a. Skip Jira/Figma/Notion MCP — intake JSON is authoritative.
b. Skip broad graph/grep orientation — `code[]` lists where to edit.
c. Implement or fix using loaded context + code files directly.
d. If you touch new files, update the bundle: `yarn context:sync-handoff --task-id <task_id> --stage implementer`.

## 5. RELATED

[docs/context/README.md](../../docs/context/README.md)
