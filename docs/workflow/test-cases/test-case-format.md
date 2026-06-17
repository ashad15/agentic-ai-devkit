# 1. Test-case file format (`/t` testCaseWriter + validator)

a. Owns the **test-case JSON shape**. Stage behavior: [testCaseWriter.md](../../../.cursor/agents/testCaseWriter.md), [validator.md](../../../.cursor/agents/validator.md).

## 2. Files and naming

| Item | Value |
|------|-------|
| Per-task file | `docs/workflow/test-cases/<task_id>-test-case.json` |
| Template | `docs/workflow/test-cases/_TEMPLATE.test-case.json` |
| Schema | `docs/workflow/schemas/test-case.schema.json` |
| `task_id` | Same kebab slug as `plans/<task_id>.plan.md` |

There is **no** monolithic `test-cases.json`. Each build gets its own `<task_id>-test-case.json`, like plans.

## 3. Top-level keys (required)

| Key | Purpose |
|-----|---------|
| `k` | Field legend (compact keys for cases) |
| `task_id` | Kebab slug |
| `sheet_origin` | Whether acceptance came from Google Sheet intake and whether engineering cases were written to the sheet (see §4) |
| `cases` | Array of acceptance (`SC-*`) + engineering (`EC-*`) cases |

## 4. `sheet_origin` (Google Sheet linkage)

Set by testCaseWriter when sheet intake was in scope. Validator and write-back read this block.

```json
"sheet_origin": {
  "acceptance_from_sheet": true,
  "engineering_appended_to_sheet": false,
  "writeback_eligible": true,
  "writeback_eligible_reason": "12 acceptance test case(s); test-case headers and FE status column detected — write-back eligible",
  "sheet_content_profile": "acceptance_test_matrix",
  "sheet_intake_path": "docs/workflow/intake/<task_id>-sheet-intake.json",
  "spreadsheet_id": "1abc…",
  "selected_sections": ["<matched section heading from sheet>"],
  "engineering_tab": "Engineering TCs (optional)",
  "engineering_sheet_ids": ["ETC9", "ETC10"],
  "acceptance_fe_status_written": false
}
```

| Field | Meaning |
|-------|---------|
| `writeback_eligible` | **Gate for STEP 5 AskQuestion.** `true` only when sheet intake classified the linked sheet as an acceptance test-case matrix (P1 rows + test headers + FE status column). Copy from intake artifact. |
| `writeback_eligible_reason` | Human-readable eligibility explanation from intake |
| `sheet_content_profile` | `acceptance_test_matrix` \| `context_only` \| `mixed` \| `incomplete_test_matrix` |
| `acceptance_from_sheet` | `true` when `writeback_eligible === true` **and** `SC-*` cases were mapped from intake P1 rows — not merely because a sheet URL was in scope |
| `engineering_appended_to_sheet` | `true` when engineering `EC-*` cases were appended to the Engineering tab on the live sheet (testCaseWriter or human-approved write-back) |
| `sheet_intake_path` | Repo-relative path to the sheet intake artifact |
| `selected_sections` | Section heading(s) used for acceptance selection |
| `engineering_tab` | Tab name where engineering rows live |
| `engineering_sheet_ids` | Sheet-side IDs (e.g. `ETC9`) when appended |
| `acceptance_fe_status_written` | `true` after orchestrator STEP 5 successfully writes acceptance FE status cells (optional audit flag) |

When no sheet was in scope: `acceptance_from_sheet: false`, `engineering_appended_to_sheet: false`, `writeback_eligible: false`, omit or null `sheet_intake_path`.

When a sheet supplied **context only** (P2/P3, no test matrix): set `writeback_eligible: false`, `sheet_content_profile: "context_only"` — STEP 5 is skipped; no “Update Google Sheet” AskQuestion.

## 5. Case object keys

See `k` in template. Each case: `id`, `kind`, `ps`, `sc`, `pre`, `act`, `exp`, `st`, `area`, `section`, optional `src` (sheet row pointer for `SC-*`), optional `ev` (validator evidence — **required on every terminal `st`** when write-back is eligible), optional **`remark`** (overrides `ev` in the sheet remark column; **required** when `st` is `Partially Passed`).

### 5.1 `src` on acceptance cases (`SC-*`) — write-back contract

When `sheet_origin.writeback_eligible === true` and the case came from sheet P1 rows, **`src` is required** and must be populated via `mapSheetCasesToTestCases()` in `tools/intake/sheetIntake.js` (not hand-typed partial objects):

| Field | Required | Purpose |
|-------|----------|---------|
| `sheet_id` | yes | Spreadsheet id from sheet intake |
| `gid` | yes | Tab gid when known |
| `row` | yes | 1-based sheet row for this case (`row_index` from intake P1) — **must equal** intake `priority_extracted.p1_test_cases[].row_index` for the same `sheet_tc_id`; orchestrator re-verifies against live column A before write-back (`t.md` §14b-b3) |
| `sheet_tc_id` | yes | Sheet-side id (e.g. `TC_01`) — disambiguates ids that reset per section |
| `fe_status_column` | yes | Column letter for FE Test Status (e.g. `F`) |

`sheetWriteback.js` routes cases **without** `src.row` to Engineering tab **appends**, not acceptance FE updates — even when `kind` is `acceptance`. Engineering cases (`EC-*`) omit `src`.

### Remarks at write-back (all terminal statuses)

a. When `sheet_origin.writeback_eligible === true`, validator sets **`ev`** on every terminal `st` (`Passed`, `Failed`, `Partially Passed`, `Unable To Test`, `NA`) — evidence or explanation for the verdict.
b. Write-back plan maps **`remark || ev`** → detected sheet remark column (`Remark`, `Comments`, `Notes`, etc.) via `tools/intake/sheetIntake.js` header detection — for **every** terminal-status row, not only Partially Passed.
c. **Partially Passed (P1):** validator also sets explicit **`remark`** (what passed, what did not, why partial — 1–3 sentences; may copy from `ev`). STEP 5 orchestrator shows Partially Passed remarks for human **Confirm remarks** / **Edit remarks** before MCP writes.
d. If `remark` and `ev` are both empty on a Partially Passed case, `partial_remark_required: true` on the plan blocks apply until fixed.

## 6. Related intake paths

| Intake | Path |
|--------|------|
| Figma | `docs/workflow/intake/<task_id>-figma-intake.json` |
| Sheet | `docs/workflow/intake/<task_id>-sheet-intake.json` |
| Write-back plan | `docs/workflow/writeback/<task_id>-sheet-writeback.plan.json` |
