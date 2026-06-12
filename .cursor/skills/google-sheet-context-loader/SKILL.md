---
name: google-sheet-context-loader
description: >-
  Read-only Google Sheet intake with priority-based extraction (P1 test cases, P2 scope/points,
  P3 concepts/reasons, P4 bug status). Writes filtered data to docs/workflow/sheet-intake.json.
  Use for /from-sheet, /t orchestrated context, /intake when a sheet URL appears, or Jira-linked test matrices.
---

# 1. google-sheet-context-loader

Owns the **sheet intake rules**: priority tiers, caps, modes, storage. Raw/full sheet dumps are **non-compliant** everywhere.

## 2. Priority tiers (extract and store by tier cap, highest value first)

| Tier | Content | Primary consumer | Cap (orchestrated / full) |
|------|---------|------------------|---------------------------|
| **P1** | Test cases (steps, expected, scenarios) | testCaseWriter, validator | 25 / 80 |
| **P2** | Scope, acceptance points, deliverables | planner | 20 / 40 |
| **P3** | Reasons, concepts, important notes | planner, reviewer | 15 / 30 |
| **P4** | Bug status, defect tracking rows | planner, reviewer | 15 / 30 |

## 3. Intake modes

a. **`orchestrated`** — `/t` TASK embeds a sheet URL or `--context` provided:
   i. Every tier (P1–P4) filtered to TASK keyword relevance **before** caps; non-matching rows excluded (never backfilled).
b. **`full`** — `/from-sheet` standalone: all rows up to per-tier caps, no context filter.

## 4. Artifact (read by planner / testCaseWriter)

| | Path |
|---|------|
| Schema (committed) | `docs/workflow/schemas/sheet-intake.schema.json` |
| Example (committed) | `docs/workflow/sheet-intake.example.json` |
| Output (generated, gitignored) | `docs/workflow/sheet-intake.json` |
| Extraction logic (committed) | `tools/intake/sheetIntake.js` |

## 5. Fetch (read-only)

a. Parse URL → `spreadsheet_id`, optional `gid`.
b. Preferred: Google Sheets MCP read tools ([mcp-allowlist.md](../../../docs/workflow/mcp-allowlist.md)).
c. Fallback (public sheets): `node tools/intake/sheetIntake.js --url "<sheet-url>" [--context "<task text>"] [--full]`.
d. Both fail → `sheet_status: needs_info`; ask for sanitized CSV paste or MCP credentials.

## 6. Processing pipeline

a. Fetch rows (MCP or CSV) — read-only.
b. Purify all cell text via `intakePurify.js` patterns.
c. Classify each row into P1–P4 via header + cell heuristics (`sheetIntake.js`).
d. Apply mode filter (§3) then tier caps (§2); build artifact via `buildSheetIntakeArtifact()`; set `sheet_fetch_complete: true`.
e. Write `docs/workflow/sheet-intake.json`; chat gets a short YAML summary (counts + top P1 titles), never full JSON.

## 7. Orchestrated flow (`/t`)

a. Run in `orchestrated` mode with TASK text as `orchestrationContext`.
b. Merge the sheet brief into STEP 0a context **after** Figma 0a-F (Figma wins over sheet for layout).
c. Reuse if thread already has `sheet_fetch_complete: true` for the same `spreadsheet_id` + context hash.
d. testCaseWriter prefers P1 rows when generating `docs/workflow/test-cases.json`.

## 8. Output template (chat summary)

```yaml
intake_command: from-sheet
intake_subject: "<sheet-url>"
intake_mode: orchestrated | full
sheet_fetch_complete: true
sources_read: ["sheet:<spreadsheet_id>"]
fetched_at: "<ISO>"
purification_applied: true
priority_counts: { p1_test_cases: 0, p2_scope_points: 0, p3_concepts_reasons: 0, p4_bug_status: 0 }
rows_skipped: { p1_test_cases: 0, p2_scope_points: 0, p3_concepts_reasons: 0, p4_bug_status: 0 }
context_filtered: { p1_test_cases: 0, p2_scope_points: 0, p3_concepts_reasons: 0, p4_bug_status: 0 }
top_p1_summaries: ["<one line each, max 5>"]
suggested_graph_queries: ["yarn graphify:query find <keyword>"]
forbidden_actions:
  - "No Google Sheet writes."
  - "Do not store or paste the full sheet."
```

## 9. MUST NOT

a. Write to Google Sheets (no cell/range/tab mutations).
b. Store every row — only tier-capped `priority_extracted`.
c. Paste raw MCP/CSV payloads into chat.
d. Skip `sheet-intake.json` when a sheet URL was in scope.
