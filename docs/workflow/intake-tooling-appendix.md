# 1. Intake tooling appendix

## 2. Status

a. **Planned:** graph enrichment via `yarn graphify:enrich` (`tools/graphify/enrich.js`) — stub until read-only MCP + merge logic are wired; day-to-day graphs stay code-only.
b. **Active:** `tools/intake/intakePurify.js` — canonical redaction for MCP / pasted intake text:
   i. `purifyText(text, { maxChars })` — redacts emails, bearer tokens, secret patterns; collapses whitespace; clamps to 8k chars by default.
   ii. `purifyDeep(value, opts)` — applies `purifyText` recursively over objects/arrays.
   iii. Read the source in `tools/intake/` — never copy it into docs; loader skills reference these patterns.
c. **Active:** `tools/intake/sheetIntake.js` — tier-capped sheet extraction. Tiers, caps, modes owned by [google-sheet-context-loader](../../.cursor/skills/google-sheet-context-loader/SKILL.md); output → `docs/workflow/sheet-intake.json`.

## 3. Related

a. [intake-readonly-contract.md](intake-readonly-contract.md)
b. [mcp-allowlist.md](mcp-allowlist.md)
