---
name: google-sheet-writeback
description: >-
  Human-gated write-back of validated test results to a Google Sheet. Generates a reviewable
  plan from docs/workflow/test-cases/<task_id>-test-case.json, then applies status updates /
  new-case appends via the Google Sheets MCP only after the orchestrator's mandatory AskQuestion
  (Update Google Sheet / Skip sheet update). All terminal-status rows write the remark column
  (Passed, Failed, Partially Passed, Unable To Test, NA) when detected in sheet headers.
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
   ii. **Acceptance (`SC-*`, has `src.row` + FE column):** FE status cell update on source tab — **FE column only**. Routing in `sheetWriteback.js`: `src.row` present → `updates[]`; **missing `src.row` → `appends[]` (Engineering tab)** even for `SC-*` — a common misconfiguration.
   iii. **Remark column (all terminal statuses):** when `remark_column` is detected in sheet headers, every terminal `st` row writes it — value from case `remark` (preferred) or `ev`. **Partially Passed** requires non-empty `remark`/`ev`; plan sets `partial_remark_required` when Partially Passed remarks are missing or no remark column on sheet.
   iv. **Engineering (`EC-*`, no `src.row`):** append to Engineering tab; dedupe by scenario.
   v. **Preflight counts (orchestrator + validator — before AskQuestion or MCP writes):** when `writeback_eligible === true` and `acceptance_from_sheet === true`, count `SC-*` cases with terminal `st`. Expect `plan.counts.updates` to match that count (minus any explicitly `skipped`). **STOP** when `updates === 0` but acceptance cases exist, or when `appends > 0` for cases that should be sheet-row updates — fix `<task_id>-sheet-intake.json` (`headers`, `sheet_name`, P1 `row_index`) and `<task_id>-test-case.json` (`src.row`, `src.fe_status_column` via `mapSheetCasesToTestCases()`), regenerate plan, then continue. CLI prints `warning: no FE status column detected; only engineering appends are planned` in this failure mode.
   vi. **Preflight live row verify (mandatory before AskQuestion — after §4a-v passes):** MCP `read_range` on the acceptance tab for column A (TC IDs) covering `selected_sections[0]`. For each `SC-*` in `<task_id>-test-case.json`, assert `src.row` is the live row where column A equals `src.sheet_tc_id`. Assert each `plan.updates[].range` row matches those same rows. **STOP (needs_info)** on any mismatch — regenerate intake via [google-sheet-context-loader](../google-sheet-context-loader/SKILL.md) (never patch `row_index` by hand), remap with `mapSheetCasesToTestCases()`, regenerate plan, re-run §4a-v–§4a-vi.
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
e. **Apply (only after Update Google Sheet + remarks confirmed + preflight §4a-v–§4a-vi passes):** follow this skill end-to-end — ad-hoc MCP write sequences are **NON-COMPLIANT**.
   i. **Acceptance:** `write_range` per plan `updates[].range` (FE status) and `remark_range` / `remark_value` when present (all terminal statuses). Batch writes (e.g. `Acceptance Test Cases!F188:F199`) are allowed **only** when §4a-vi confirmed every row in that range maps to the correct `TC_*` id. **Never** invent ranges from chat memory or estimated offsets.
   ii. **Engineering tab name:** resolve via MCP `list_sheets` and `sheet_origin.engineering_tab` / `plan.engineering_tab.name` from intake — **never** assume a default tab name (e.g. `Engineering TCs` vs `Engineering TCs (optional)`).
   iii. **Engineering rows — MCP contract:**
      - **FORBIDDEN:** `append_rows` (or equivalent) with only a sheet/tab name and no A-column anchor — Sheets may continue from the rightmost used cell (e.g. column E) and corrupt layout.
      - **REQUIRED:** `read_range` column A on the engineering tab → find `next_empty_row` below existing content.
      - **REQUIRED:** `write_range` to explicit A1 ranges, e.g. `'<Engineering tab>'!A{row}:G{row}` — divider label in A, scenario in B, expected in C, FE status in E (match live header layout from intake or a header read).
      - Write divider row first when the section is new, then one `write_range` per engineering case (or a contiguous block when rows are precomputed).
   iv. Set `sheet_origin.engineering_appended_to_sheet: true` after successful engineering appends.
   v. Set `sheet_origin.acceptance_fe_status_written: true` after successful acceptance FE updates.
f. **Skip sheet update** → no MCP writes.

## 5. Validator / test-case contract (remarks)

a. **All terminal statuses** (`Passed`, `Failed`, `Partially Passed`, `Unable To Test`, `NA`): validator **must** set `ev` (evidence / explanation). Write-back maps `remark || ev` to the sheet remark column when detected.
b. **Partially Passed (P1):** also set explicit **`remark`** (1–3 sentences: what passed, what did not, why partial). May copy from `ev`. Empty `remark`/`ev` on Partially Passed blocks apply via `partial_remark_required`.
c. Optional explicit `remark` on other terminal statuses overrides `ev` in the sheet remark column.

## 6. MUST NOT

a. Call any write tool before AskQuestion **Update Google Sheet** is selected.
b. Skip AskQuestion because validation passed or a plan exists.
c. Write BE or UAT status columns.
d. Apply with missing Partially Passed remarks when `partial_remark_required` is true.
e. Use `approval_token` alone as the human gate (token remains in plan for audit only).
f. Call `append_rows` with only a tab/sheet name for engineering cases.
g. Batch-write acceptance FE status to a contiguous range without §4a-vi live row verification.
h. Skip §4a-vi live row verify when `acceptance_from_sheet === true`.
i. Apply writes via improvised MCP calls outside this skill's §4e contract.
