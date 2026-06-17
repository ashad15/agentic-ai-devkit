# 1. `/from-sheet` — priority-based Google Sheet intake

## 2. Input

{{input}}

Expect a **Google Sheet URL**; optional second line: orchestration context text (Jira key, ticket title, feature keywords).

## 3. Contract

a. Follow [`google-sheet-context-loader`](../skills/google-sheet-context-loader/SKILL.md) end-to-end — it owns read-only, tier caps (P1–P4), **section-first selection**, modes, and storage rules.
b. Policies: [mcp-allowlist.md](../../docs/workflow/intake/mcp-allowlist.md), [intake-readonly-contract.md](../../docs/workflow/intake/intake-readonly-contract.md). MCP setup + fallback CLI: [AGENTS.md](../../AGENTS.md).

## 4. Actions

a. Run the skill in `full` mode, or `orchestrated` when the user pasted explicit TASK context.
b. For multi-feature **Acceptance Test Cases** tabs:
   i. Discover in-between **section headings** (blue label rows between `TC_01` blocks).
   ii. Score headings against context; pick the one that matches the current build.
   iii. Store only cases under `selected_sections` in `docs/workflow/intake/<task_id>-sheet-intake.json`.
c. Emit the skill's YAML summary including `selected_sections` and `sections_discovered`.

## 5. Stop conditions

a. MCP + CSV both fail → `sheet_status: needs_info`; ask for sanitized paste or credentials.
b. Private sheet without MCP → never guess; list human setup steps from AGENTS.md.
c. `section_selection_ambiguous: true` → list top two headings; ask human which section applies before testCaseWriter runs.

## 6. Context

a. Google Sheets are **not** stored in context bundles (Jira/Figma/Notion only). Sheet intake stays in `docs/workflow/intake/<task_id>-sheet-intake.json`.
