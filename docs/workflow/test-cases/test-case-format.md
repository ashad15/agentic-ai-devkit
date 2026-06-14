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
  "sheet_intake_path": "docs/workflow/intake/<task_id>-sheet-intake.json",
  "spreadsheet_id": "1abc…",
  "selected_sections": ["<matched section heading from sheet>"],
  "engineering_tab": "Engineering TCs (optional)",
  "engineering_sheet_ids": ["ETC9", "ETC10"]
}
```

| Field | Meaning |
|-------|---------|
| `acceptance_from_sheet` | `true` when `SC-*` cases were mapped from `intake/<task_id>-sheet-intake.json` P1 rows |
| `engineering_appended_to_sheet` | `true` when engineering `EC-*` cases were appended to the Engineering tab on the live sheet (testCaseWriter or human-approved write-back) |
| `sheet_intake_path` | Repo-relative path to the sheet intake artifact |
| `selected_sections` | Section heading(s) used for acceptance selection |
| `engineering_tab` | Tab name where engineering rows live |
| `engineering_sheet_ids` | Sheet-side IDs (e.g. `ETC9`) when appended |

When no sheet was in scope: `acceptance_from_sheet: false`, `engineering_appended_to_sheet: false`, omit or null `sheet_intake_path`.

## 5. Case object keys

See `k` in template. Each case: `id`, `kind`, `ps`, `sc`, `pre`, `act`, `exp`, `st`, `area`, `section`, optional `src` (sheet row pointer for `SC-*`), optional `ev` (validator evidence).

## 6. Related intake paths

| Intake | Path |
|--------|------|
| Figma | `docs/workflow/intake/<task_id>-figma-intake.json` |
| Sheet | `docs/workflow/intake/<task_id>-sheet-intake.json` |
| Write-back plan | `docs/workflow/writeback/<task_id>-sheet-writeback.plan.json` |
