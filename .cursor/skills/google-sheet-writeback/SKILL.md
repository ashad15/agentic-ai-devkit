---
name: google-sheet-writeback
description: >-
  Human-gated write-back of validated test results to a Google Sheet. Generates a reviewable
  plan from docs/workflow/test-cases/<task_id>-test-case.json, then applies status updates /
  new-case appends via the Google Sheets MCP only after a human approves the plan's
  approval_token. Use after the validator stage when test cases carry a `src` sheet origin,
  or on /from-sheet write-back requests.
---

# 1. google-sheet-writeback

Owns the **write path** to Google Sheets. Reads are owned by [google-sheet-context-loader](../google-sheet-context-loader/SKILL.md). Writes are **never** autonomous — every mutation passes through a human-approved plan. Policy: [mcp-allowlist.md](../../../docs/workflow/intake/mcp-allowlist.md) §5.

## 2. When this fires

a. Validator finished and `docs/workflow/test-cases/<task_id>-test-case.json` has cases with `src` (sheet origin) and terminal statuses (`Pass`/`Fail`/`NA`/`Blocked`/`Skipped`).
b. The user explicitly asks to push results back to the sheet.

## 3. Inputs / outputs

| | Path |
|---|------|
| Test results (read) | `docs/workflow/test-cases/<task_id>-test-case.json` |
| Sheet mapping (read) | `docs/workflow/intake/<task_id>-sheet-intake.json` |
| Write-back plan (generated, gitignored) | `docs/workflow/writeback/<task_id>-sheet-writeback.plan.json` |
| Planner/validator tool | `node tools/intake/sheetWriteback.js --plan --task-id <task_id>` |

## 4. Flow (strict — no step skipped). Everything is dynamic; nothing hardcoded.

a. **Plan (no network):** `node tools/intake/sheetWriteback.js --plan --task-id <task_id>` → `docs/workflow/writeback/<task_id>-sheet-writeback.plan.json` (`status: PENDING_HUMAN_APPROVAL` + random `approval_token`).
   i. **Acceptance (`SC-*`, has `src`):** one update per case at `<SourceSheet>!<feColumn><row>` — the **FE status column only** (`plan.fe_status_column`). BE/UAT columns are listed under `other_status_columns_never_touched` and must stay untouched.
   ii. **Engineering (`EC-*`, no `src`):** appended to the **Engineering tab** (`plan.engineering_tab`). Only `Passed/Failed/Partially Passed/Unable To Test/NA` are pushed; `To Do`/`In Progress` stay local.
   iii. `plan.retry_required` mirrors the validator: `true` when any FE case is `Failed`.
b. **Read dropdown values off the live FE column** (MCP `get_values`/data-validation) and pass them so `sheet_value` matches the sheet's exact spelling (e.g. canonical `Partially Passed` → sheet `partilly passed`). Provide existing Engineering-tab scenarios for dedupe.
c. **Surface:** show counts (`updates` / `appends` / `skipped` / `unmapped`), `retry_required`, and the `approval_token`. Never paste the full sheet.
d. **Human approval:** operator explicitly approves the `approval_token` in chat. No token / mismatch / silence → **stop, stay read-only**.
e. **Apply (only after approval):**
   i. Acceptance updates → `gs_write_values` / `write_range` per `range` with `sheet_value` (matched dropdown string).
   ii. Engineering tab: if **no** tab whose name includes "engineering tc" exists → `add_sheet` to create it with the acceptance-style header. Write the **section divider row first**, then append the cases beneath it. For each case, if a matching scenario already exists under that divider → **skip (merge), do nothing**; else append and set the FE-status dropdown to `sheet_value`.
   iii. Ensure data-validation dropdown on the FE status column using the live dropdown values (fallback `recommended_dropdown_values`).
   iv. After successful engineering appends, set `sheet_origin.engineering_appended_to_sheet: true` on `<task_id>-test-case.json`.
f. **Confirm:** report rows updated / appended / merged-skipped.

## 5. MUST NOT

a. Call any write tool before a human approves the matching `approval_token`.
b. Write the BE or UAT status column, or any range not enumerated in the approved plan.
c. Invent statuses — push only what the validator wrote into `<task_id>-test-case.json`, mapped to a real dropdown value.
d. Duplicate an engineering case that already exists on the tab.
e. Paste raw sheet contents or MCP payloads into chat.
