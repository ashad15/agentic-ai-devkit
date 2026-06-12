# 1. `/from-sheet` — priority-based Google Sheet intake

## 2. Input

{{input}}

Expect a **Google Sheet URL**; optional second line: orchestration context text.

## 3. Contract

a. Follow [`google-sheet-context-loader`](../skills/google-sheet-context-loader/SKILL.md) end-to-end — it owns read-only, tier caps (P1–P4), modes, and storage rules.
b. Policies: [mcp-allowlist.md](../../docs/workflow/mcp-allowlist.md), [intake-readonly-contract.md](../../docs/workflow/intake-readonly-contract.md). MCP setup + fallback CLI: [AGENTS.md](../../AGENTS.md).

## 4. Actions

a. Run the skill in `full` mode, or `orchestrated` when the user pasted explicit TASK context.
b. It writes `docs/workflow/sheet-intake.json`; emit its output template with `intake_command: from-sheet`.

## 5. Stop conditions

a. MCP + CSV both fail → `sheet_status: needs_info`; ask for sanitized paste or credentials.
b. Private sheet without MCP → never guess; list human setup steps from AGENTS.md.
