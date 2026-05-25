---
name: google-sheet-context-loader
description: >-
  Read-only Google Sheet intake with priority-based extraction (P1 test cases, P2 scope/points,
  P3 concepts/reasons, P4 bug status). Writes filtered data to docs/workflow/sheet-intake.json.
  Use for /from-sheet, /t orchestrated context, /intake when a sheet URL appears, or Jira-linked test matrices.
---

# google-sheet-context-loader

## Priority tiers (storage order — never store the full sheet)

Extract and store **by tier cap**, highest value first. Raw sheet dumps are **non-compliant**.

| Tier | Content | Primary consumer |
|------|---------|------------------|
| **P1** | Test cases (steps, expected, scenarios) | `testCaseWriter`, validator |
| **P2** | Scope, acceptance points, deliverables | planner |
| **P3** | Reasons, concepts, important notes | planner, reviewer |
| **P4** | Bug status, defect tracking rows | planner, reviewer |

### Intake modes

| Mode | When | P1 behavior |
|------|------|-------------|
| **`orchestrated`** | `/t` TASK embeds a sheet URL **or** `--context` provided | **All tiers (P1–P4)** filtered to TASK relevance; unrelated rows dropped; caps apply after filter |
| **`full`** | `/from-sheet` standalone (no TASK context) | All rows up to per-tier caps, no context filter |

P2–P4 always respect tier caps in both modes. In **`orchestrated`** mode, **every tier** is filtered to TASK keyword relevance before caps; rows with no token match are **excluded** (not backfilled with unrelated data).

## Artifact (planner / testCaseWriter)

| | Path |
|---|------|
| **Schema (committed)** | `docs/workflow/schemas/sheet-intake.schema.json` |
| **Example (committed)** | `docs/workflow/sheet-intake.example.json` |
| **Output (generated, gitignored)** | `docs/workflow/sheet-intake.json` |
| **Extraction logic (committed)** | `tools/intake/sheetIntake.js` |

After intake, **write** `sheet-intake.json` matching the schema. Planner and testCaseWriter should **read this file** for sheet context (not the full spreadsheet).

## Fetch (read-only)

1. Parse URL → `spreadsheet_id`, optional `gid` (`docs.google.com/spreadsheets/d/{id}`).
2. **Preferred:** Google Sheets MCP read tools (see [mcp-allowlist.md](../../../docs/workflow/mcp-allowlist.md)).
3. **Fallback (public sheets):** CSV export via `tools/intake/sheetIntake.js`:
   ```bash
   node tools/intake/sheetIntake.js --url "<sheet-url>" [--context "<task text>"] [--full]
   ```
4. If both fail → `sheet_status: needs_info`; ask for sanitized CSV paste or MCP credentials.

## Processing pipeline

1. **Fetch rows** (MCP or CSV) — read-only.
2. **Purify** all cell text via `intakePurify.js` patterns.
3. **Classify** each row into P1–P4 using header + cell heuristics (`sheetIntake.js`).
4. **Filter all tiers** by orchestration context when `intake_mode: orchestrated` (P1–P4; strict — no unrelated fallback rows).
5. **Apply caps** (defaults in `sheetIntake.js` → `CAPS`):
   - orchestrated: P1 25, P2 20, P3 15, P4 15
   - full: P1 80, P2 40, P3 30, P4 30
6. **Build artifact** with `buildSheetIntakeArtifact()`; set `sheet_fetch_complete: true`.
7. **Write** `docs/workflow/sheet-intake.json`.
8. Emit short YAML summary in chat (counts + top P1 titles) — **not** full JSON in chat.

## Orchestrated flow (`/t`)

When TASK body contains a Google Sheet URL:

1. Run this skill in **`orchestrated`** mode with TASK text as `orchestrationContext`.
2. Merge sheet brief into STEP 0a context **after** Figma 0a-F (UI still wins over sheet for layout).
3. **Reuse** if thread already has `sheet_fetch_complete: true` for the same `spreadsheet_id` + context hash.
4. testCaseWriter stage: prefer P1 rows from `sheet-intake.json` when generating `docs/workflow/test-cases.json`.

## Output template (chat summary)

```yaml
intake_command: from-sheet
intake_subject: "<sheet-url>"
intake_mode: orchestrated | full
sheet_fetch_complete: true
sources_read: ["sheet:<spreadsheet_id>"]
fetched_at: "<ISO>"
purification_applied: true
priority_counts:
  p1_test_cases: 0
  p2_scope_points: 0
  p3_concepts_reasons: 0
  p4_bug_status: 0
rows_skipped:
  p1_test_cases: 0
  p2_scope_points: 0
  p3_concepts_reasons: 0
  p4_bug_status: 0
context_filtered:
  p1_test_cases: 0
  p2_scope_points: 0
  p3_concepts_reasons: 0
  p4_bug_status: 0
top_p1_summaries:
  - "<one line each, max 5>"
suggested_graph_queries:
  - "yarn graphify:query find <keyword>"
forbidden_actions:
  - "No Google Sheet writes."
  - "Do not store or paste the full sheet."
```

## MUST NOT

- Write to Google Sheets (no cell/range/tab mutations).
- Store every row — only tier-capped `priority_extracted`.
- Paste raw MCP/CSV payloads into chat.
- Skip `sheet-intake.json` when sheet URL was in scope.
