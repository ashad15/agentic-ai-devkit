---
name: google-sheet-writeback
description: >-
  Human-gated write-back of validated test results to a Google Sheet. Generates a reviewable
  plan from docs/workflow/test-cases/<task_id>-test-case.json, then applies status updates /
  new-case appends via the Google Sheets MCP only after the orchestrator's mandatory AskQuestion
  (Update Google Sheet / Skip sheet update). Partially Passed rows also write the remark column.
  Use after the reviewer stage when test cases carry sheet origin, or on /from-sheet write-back requests.
---

# 1. google-sheet-writeback

Owns the **write path** to Google Sheets. Reads are owned by [google-sheet-context-loader](../google-sheet-context-loader/SKILL.md). Writes are **never** autonomous — every mutation passes through the orchestrator's **mandatory AskQuestion** (P1, same class as RS gate and plan review). Policy: [mcp-allowlist.md](../../../docs/workflow/intake/mcp-allowlist.md) §5; orchestrator: [t.md](../../../.cursor/commands/t.md) §14b.

## 2. When this fires

a. `/t` STEP 5 after reviewer, when `sheet_origin.writeback_eligible === true` on `<task_id>-test-case.json` (set from sheet intake when the linked sheet is an acceptance/engineering test-case matrix — not context-only sheets).
b. User explicitly asks to push results back to the sheet outside `/t` (still requires AskQuestion before writes; confirm the target sheet is writeback-eligible via intake or live header inspection).

## 3. Inputs / outputs

| | Path |
|---|------|
| Test results (read) | `docs/workflow/test-cases/<task_id>-test-case.json` |
| Sheet mapping (read) | `docs/workflow/intake/<task_id>-sheet-intake.json` |
| Write-back plan (generated) | `docs/workflow/writeback/<task_id>-sheet-writeback.plan.json` |
| Planner tool | `yarn sheet:writeback:plan --task-id <task_id>` |

## 4. Flow (strict — no step skipped). Everything is dynamic; nothing hardcoded.

a. **Plan (no network):** `yarn sheet:writeback:plan --task-id <task_id>` → plan file (`approval_token` is audit metadata only — **not** the human gate).
   i. Run **after** validator has set terminal `st` on cases (regenerate if stale).
   ii. **Acceptance (`SC-*`, has `src`):** FE status cell update on source tab — **FE column only**.
   iii. **Partially Passed:** also write `remark_column` when detected in sheet headers; value from case `remark` (required) or `ev` fallback. Plan sets `partial_remark_required` when remarks missing or no remark column on sheet.
   iv. **Engineering (`EC-*`):** append to Engineering tab; dedupe by scenario.
b. **Read dropdown values** off live FE column via MCP when applying (fallback `recommended_dropdown_values`).
c. **Mandatory AskQuestion (orchestrator — P1):** exactly two options:
   - **Update Google Sheet** (Recommended)
   - **Skip sheet update**
   Never skip this question when `writeback_eligible === true`. Never show it when `writeback_eligible !== true`. Never substitute chat text (“reply yes”) or `approval_token` paste for AskQuestion.
d. **Partially Passed remark gate:** when user chose **Update Google Sheet** and any case is `Partially Passed`:
   i. List case id + `remark` in chat.
   ii. AskQuestion: **Confirm remarks** / **Edit remarks** / **Cancel write-back**.
   iii. **Edit remarks** → user edits in chat → update `remark` in test-case JSON → regenerate plan → re-ask §4c–§4d.
   iv. Block apply while `plan.partial_remark_required === true`.
e. **Apply (only after Update Google Sheet + remarks confirmed):**
   i. Acceptance: `gs_write_values` / `write_range` per plan `range` (FE status) and `remark_range` when present.
   ii. Engineering: section divider → append rows → FE dropdown.
   iii. Set `sheet_origin.engineering_appended_to_sheet: true` after successful engineering appends.
f. **Skip sheet update** → no MCP writes.

## 5. Validator / test-case contract (Partially Passed)

a. When setting `st: "Partially Passed"`, validator **must** set `remark` (1–3 sentences: what passed, what did not, why partial). May initialize from `ev` then copy to `remark`.
b. `remark` is what the sheet remark column receives at write-back.

## 6. MUST NOT

a. Call any write tool before AskQuestion **Update Google Sheet** is selected.
b. Skip AskQuestion because validation passed or a plan exists.
c. Write BE or UAT status columns.
d. Apply with missing Partially Passed remarks when `partial_remark_required` is true.
e. Use `approval_token` alone as the human gate (token remains in plan for audit only).
