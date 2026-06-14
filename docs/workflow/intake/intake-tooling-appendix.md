# 1. Intake tooling appendix

## 2. Status

a. **Planned:** graph enrichment via `yarn graphify:enrich` (`tools/graphify/enrich.js`) — stub until read-only MCP + merge logic are wired; day-to-day graphs stay code-only.
b. **Active:** `tools/intake/intakePurify.js` — canonical redaction for MCP / pasted intake text:
   i. `purifyText(text, { maxChars })` — redacts emails, bearer tokens, secret patterns; collapses whitespace; clamps to 8k chars by default.
   ii. `purifyDeep(value, opts)` — applies `purifyText` recursively over objects/arrays.
   iii. Read the source in `tools/intake/` — never copy it into docs; loader skills reference these patterns.
c. **Active:** `tools/intake/sheetIntake.js` — tier-capped sheet extraction with **section-first selection** for multi-feature acceptance tabs. Tiers, caps, modes owned by [google-sheet-context-loader](../../../.cursor/skills/google-sheet-context-loader/SKILL.md); output → `docs/workflow/intake/<task_id>-sheet-intake.json`.

## 3. Section headings (acceptance tabs)

a. Real sheets (e.g. **Acceptance Test Cases**) interleave **heading rows** between test-case blocks:
   - `SMTP, spoofing and multiple options…` → `TC_01`…`TC_10`
   - `<Feature block heading>` → `TC_01`…`TC_N` (TC ids restart per section)
b. `sheetIntake.js` detects dividers (`isDividerRow`), attaches `section` to each row, scores headings against orchestration context, and sets `selected_sections`.
c. Orchestrated intake **never** mixes cases from unrelated headings.
d. Exported helpers: `discoverSectionDividers`, `selectSectionsForContext`, `mapSheetCasesToTestCases`.

## 4. Related

a. [intake-readonly-contract.md](intake-readonly-contract.md)
b. [mcp-allowlist.md](mcp-allowlist.md)
