# `/from-sheet` — priority-based Google Sheet intake

## Input

{{input}}

Expect a **Google Sheet URL** (`docs.google.com/spreadsheets/d/...`). Optional second line: orchestration context text.

## Contract

- **Read-only** Google Sheets. No cell/tab writes.
- **Priority extraction mandatory** — P1 test cases → P2 scope/points → P3 concepts/reasons → P4 bug status. Full sheet storage is **non-compliant**.
- Skill: [`.cursor/skills/google-sheet-context-loader/SKILL.md`](../skills/google-sheet-context-loader/SKILL.md)
- Policies: [docs/workflow/mcp-allowlist.md](../../docs/workflow/mcp-allowlist.md), [docs/workflow/intake-readonly-contract.md](../../docs/workflow/intake-readonly-contract.md)
- **MCP:** [AGENTS.md](../../AGENTS.md) — Google Sheets MCP (read-only) in `~/.cursor/mcp.json`; fallback CLI: `node tools/intake/sheetIntake.js`

## Actions

1. Fetch sheet rows (MCP read preferred; CSV export fallback for public sheets).
2. Run **`full`** intake mode unless user pasted explicit TASK context (then **`orchestrated`**).
3. Classify and cap tiers via `tools/intake/sheetIntake.js`.
4. Write **`docs/workflow/sheet-intake.json`** (schema: `docs/workflow/schemas/sheet-intake.schema.json`).
5. Emit google-sheet-context-loader **output template** with `intake_command: from-sheet`.

## Stop conditions

- MCP + CSV both fail → `sheet_status: needs_info`; ask for sanitized paste or credentials.
- Private sheet without MCP → do not guess; list human setup steps from AGENTS.md.
