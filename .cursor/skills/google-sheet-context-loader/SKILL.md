---
name: google-sheet-context-loader
description: >-
  Read-only Google Sheet intake with priority-based extraction (P1 test cases, P2 scope/points,
  P3 concepts/reasons, P4 bug status). Writes filtered data to docs/workflow/intake/<task_id>-sheet-intake.json.
  Use for /from-sheet, /t orchestrated context, /intake when a sheet URL appears, or Jira-linked test matrices.
---

# 1. google-sheet-context-loader

Owns the **sheet intake rules**: priority tiers, caps, modes, **section-first selection**, storage. Raw/full sheet dumps are **non-compliant** everywhere.

## 2. Priority tiers (extract and store by tier cap, highest value first)

| Tier | Content | Primary consumer | Cap (orchestrated / full) |
|------|---------|------------------|---------------------------|
| **P1** | Test cases (steps, expected, scenarios) | testCaseWriter, validator | 25 / 80 |
| **P2** | Scope, acceptance points, deliverables | planner | 20 / 40 |
| **P3** | Reasons, concepts, important notes | planner, reviewer | 15 / 30 |
| **P4** | Bug status, defect tracking rows | planner, reviewer | 15 / 30 |

## 3. Intake modes

a. **`orchestrated`** — `/t` TASK embeds a sheet URL or `--context` provided:
   i. **Section-first** (§9) runs before row-level relevance and caps.
   ii. Non-matching sections are excluded (never backfilled from other headings).
b. **`full`** — `/from-sheet` standalone: all rows up to per-tier caps, no context filter.

## 4. Artifact (read by planner / testCaseWriter)

| | Path |
|---|------|
| Schema (committed) | `docs/workflow/schemas/sheet-intake.schema.json` |
| Output (generated, gitignored) | `docs/workflow/intake/<task_id>-sheet-intake.json` |
| Extraction logic (committed) | `tools/intake/sheetIntake.js` |

### 4b. Write-back-critical fields (must come from extraction — never hand-build)

When the sheet is a test-case matrix, the intake artifact **must** include:

| Field | Purpose |
|-------|---------|
| `headers` | Full header row — `detectStatusColumns()` / `detectTestCaseColumns()` need this for FE column letter |
| `sheet_name` | Tab name for A1 ranges (e.g. `Acceptance Test Cases`) |
| `spreadsheet_id`, `gid` | Target spreadsheet |
| P1 `priority_extracted.p1_test_cases[].row_index` | 1-based row for each acceptance case |
| `writeback_eligible`, `writeback_eligible_reason`, `sheet_content_profile` | STEP 5 gate — copied to test-case `sheet_origin` |

Generate via Google Sheets MCP read → `buildSheetIntakeArtifact()`, or `node tools/intake/sheetIntake.js --url …`. Partial/manual JSON without `headers` + `row_index` causes write-back plans with **`updates: 0`** and mistaken Engineering tab appends.

**`row_index` is machine-derived only** — from `buildSheetIntakeArtifact()` after a full tab read. Guessing from section headings, Jira prose, or approximate offsets (e.g. “~row 190”) is **NON-COMPLIANT** and causes wrong FE status cells at write-back.

After writing intake, log in chat: first P1 `TC_*` in `selected_sections[0]` → `row_index` + section label.

## 5. Fetch (read-only)

a. Parse URL → `spreadsheet_id`, optional `gid`.
b. Preferred: Google Sheets MCP **read** tools (`read_range` / `list_sheets` / `get_values`) — `@xmqywxkris/google-sheets-mcp`, [mcp-allowlist.md](../../../docs/workflow/intake/mcp-allowlist.md).
   i. MCP path: read the acceptance tab (e.g. `Acceptance Test Cases!A:Z`) → pass rows to `buildSheetIntakeArtifact()` in `sheetIntake.js`.
c. Fallback (public sheets only): `node tools/intake/sheetIntake.js --url "<sheet-url>" [--context "<task text>"] [--full]`.
d. Both fail → `sheet_status: needs_info`; ask for sanitized CSV paste or MCP credentials (service account shared with the sheet).

## 6. Processing pipeline

a. Fetch rows (MCP or CSV) — read-only.
b. Purify all cell text via `intakePurify.js` patterns.
c. **Detect section headings** (§9a) and attach `section` to every row.
d. **Orchestrated only:** score headings against TASK context → pick the best-matching section (§9b).
e. Classify each row into P1–P4 via header + cell heuristics (`sheetIntake.js`).
f. Filter to `selected_sections` (or row-level relevance if no section match) then apply tier caps.
g. Write `docs/workflow/intake/<task_id>-sheet-intake.json`; chat gets a short YAML summary (selected section + counts), never full JSON.

## 7. Orchestrated flow (`/t`)

a. Run in `orchestrated` mode with TASK text as `orchestrationContext` (Jira title + summary keywords).
b. Merge the sheet brief into STEP 0a context **after** Figma 0a-F (Figma wins over sheet for layout).
c. Reuse if thread already has `sheet_fetch_complete: true` for the same `spreadsheet_id` + context hash.
d. testCaseWriter uses **only** P1 rows from the **selected section** in `intake/<task_id>-sheet-intake.json`.

## 8. Output template (chat summary)

```yaml
intake_command: from-sheet
intake_subject: "<sheet-url>"
intake_mode: orchestrated | full
sheet_fetch_complete: true
sources_read: ["sheet:<spreadsheet_id>"]
fetched_at: "<ISO>"
purification_applied: true
selected_sections: ["<matched heading label>"]
section_selection_ambiguous: false
section_selection_reason: top_section | ambiguous_top_two | no_section_match
sections_discovered:
  - "<heading A>" (score: 0.12)
  - "<heading B>" (score: 0.91)
priority_counts: { p1_test_cases: 0, p2_scope_points: 0, p3_concepts_reasons: 0, p4_bug_status: 0 }
section_filtered: { p1_test_cases: 0, p2_scope_points: 0, p3_concepts_reasons: 0, p4_bug_status: 0 }
top_p1_summaries: ["<one line each, max 5>"]
suggested_graph_queries: ["yarn graphify:query find <keyword>"]
forbidden_actions:
  - "No Google Sheet writes."
  - "Do not store or paste the full sheet."
```

## 9. Section headings (mandatory for multi-feature acceptance tabs)

Large acceptance sheets (e.g. **Acceptance Test Cases**) group cases under **in-between heading rows** such as:

> `<Section heading label>` (e.g. a feature-scoped block on the acceptance tab)

followed by `TC_01`, `TC_02`, … then the next heading, then another `TC_01` block.

### 9a. Detection (`isDividerRow` in `sheetIntake.js`)

a. A row is a **section divider** when it has a label but **no** expected/outcome cell and **no** real test-case id (`TC_01`, `SC-12`, …).
b. Headings often sit in the **Scenario** column with an empty **TC ID** column (not only single-cell rows).
c. Each data row inherits the nearest preceding divider as `item.section`.

### 9b. Section-first selection (orchestrated mode)

**Order of operations** (never skip):

1. **Discover** all divider labels → `sections_discovered[]` (label, row_index, relevance_score).
2. **Score** each heading against TASK context tokens (Jira title, ticket key, plan scope keywords).
3. **Select** the top-scoring heading → `selected_sections[]` (usually one label).
4. **Filter** P1–P4 buckets to rows where `item.section ∈ selected_sections`.
5. If **no heading scores** → fall back to per-row `relevance_score` filtering.
6. If **top two headings tie** (`section_selection_ambiguous: true`) → emit empty P1 + flag in chat; testCaseWriter **must AskQuestion** with both candidate headings and row ranges.

**Never** mix `TC_01` rows from different sections — TC ids reset per section.

### 9c. Status columns + write-back

a. `detectStatusColumns()` splits `FE` / `BE` / `UAT` (or a single generic) status columns. Write-back targets the **FE column only** (`src.fe_status_column`).
b. Reads stay read-only here — mutations belong to [google-sheet-writeback](../google-sheet-writeback/SKILL.md) (human-gated).

### 9d. Write-back eligibility vs context-only sheets

Most linked sheets (~80%) are acceptance/engineering test-case matrices; some (~20%) carry **planner context only** (client notes, scope bullets, bug trackers without P1 test rows).

a. After extraction, `buildSheetIntakeArtifact()` runs `classifySheetWritebackEligibility()` and sets:
   i. `writeback_eligible: true` — P1 acceptance rows present **and** test-case headers detected **and** FE status column detected.
   ii. `writeback_eligible: false` — otherwise (context-only, missing status column, no P1 rows, etc.).
   iii. `sheet_content_profile`: `acceptance_test_matrix` | `context_only` | `mixed` | `incomplete_test_matrix`.
   iv. `writeback_eligible_reason` — human-readable explanation for orchestrator summaries.
b. **Context-only intake is valid** — P2/P3 still feed the planner; testCaseWriter may derive cases from plan/Figma instead of sheet P1.
c. **Orchestrator STEP 5 AskQuestion** runs **only** when `writeback_eligible === true` (copied to `sheet_origin` on the test-case file). Never prompt “Update Google Sheet” for a client-info or scope-only sheet.
d. testCaseWriter sets `acceptance_from_sheet: true` only when `writeback_eligible === true` **and** `SC-*` cases were mapped from P1 rows — not merely because a sheet URL was in the task.

## 10. MUST NOT

a. Write to Google Sheets from this loader.
b. Store every row — only tier-capped `priority_extracted` from the **matched section**.
c. Paste raw MCP/CSV payloads into chat.
d. Skip `intake/<task_id>-sheet-intake.json` when a sheet URL was in scope.
e. Pull acceptance cases from multiple unrelated section headings in one build.
f. Hand-author `<task_id>-sheet-intake.json` or guess P1 `row_index` values without running `buildSheetIntakeArtifact()` on live sheet rows.
g. Store intake without `headers` when the sheet is writeback-eligible.
