Run the staged workflow: **plan first** (`.plan.md`, shape: `docs/workflow/plan-format.md`), **human review** (STEP 1.5), then **execute** (implement → validate → review).

## 1. TASK

{{input}}

## 2. STRICT COMMAND INTERPRETATION (NON-NEGOTIABLE)

a. Treat `/t` as a workflow contract, not a plain-language task:
   i. Do NOT implement before human plan approval (STEP 1.5).
   ii. Do NOT skip or reorder stages (unless planner explicitly recommends a skip).
   iii. Do NOT return normal feature output format — follow this file exactly.
b. Preflight — confirm before any planning or coding:
   i. `/t` detected; this file loaded; execution mode = orchestrated pipeline.
   ii. Not confirmable → **abort** with a non-compliance report.

## 3. STEP 0: CONTEXT LOADING (INTAKE + GRAPHIFY)

a. Product context (STEP 0a) before structural context (STEP 0b).
b. All intake is read-only per [intake-readonly-contract.md](../../docs/workflow/intake/intake-readonly-contract.md) + [mcp-allowlist.md](../../docs/workflow/intake/mcp-allowlist.md).

## 3b. CONTEXT BUNDLE LIFECYCLE (mandatory — same `context_id` for whole build)

One folder under `docs/context/<id>-<slug>/` for the entire `/t` run. Two things get stored:

| When | What gets saved | Command (after step completes) |
|------|-----------------|--------------------------------|
| **STEP 0a** — Jira/Figma/Notion fetched | `jira-intake.json`, `figma-intake.json`, `notion-intake.json` in the folder | `yarn context:create --slug <task_id> --task-id <task_id> --jira-intake … --figma-intake …` |
| **Planner** — files to touch are known | Repo code paths in `importantFiles.json` → `code[]` (RS, dashboard, etc.) | `yarn context:sync-handoff --task-id <task_id> --stage planner` |
| **Implementer** — scope refined | Additional code paths merged into `code[]` | `yarn context:sync-handoff --task-id <task_id> --stage implementer` |

c. **STEP 0a — create bundle (mandatory):** after intake MCP completes, write each intake JSON into the bundle folder; run `yarn context:create …`; chat **must** report: **Context id `<n>` — resume with `/from-context <n>`**; put `context_id: <n>` in every subsequent handoff `assumptions`.
d. **`importantFiles.json`** is the index: `intake[]` (product context files in the folder) + `code[]` (repo files where work happens). Regenerated on every create/sync.
e. **Never** store plans or handoffs in the context folder — only intake JSON + `importantFiles.json`.

## 4. STEP 0a — AUTO-INTAKE FROM TASK URLS

a. Scan the TASK body for `http(s)` URLs. In-scope hosts: Jira/Atlassian, Notion, Figma, Google Sheets (per `intake-loader` allowlist); dedupe; ignore other hosts here.
b. **0a-F — Figma Priority 1** (run before other intake when any Figma URL exists):
   i. Include Figma links surfaced only by a Jira fetch — if TASK is Jira-only, fetch Jira read-only first **only** to extract Figma links.
   ii. Per distinct Figma URL → run [figma-design-spec-loader](../skills/figma-design-spec-loader/SKILL.md) (owns deep-fetch rules). Set `figma_priority: 1`, `figma_authoritative: true`, `figma_deep_fetch_complete: true`.
c. **0a-S — Google Sheets** (when any sheet URL exists):
   i. Per distinct sheet URL → run [google-sheet-context-loader](../skills/google-sheet-context-loader/SKILL.md) in `orchestrated` mode with full TASK text (owns caps + **section-first** heading selection + storage).
   ii. Reuse if thread already has `sheet_fetch_complete: true` for the same `spreadsheet_id` + context hash.
   iii. Intake must populate `selected_sections` when the acceptance tab uses in-between heading rows; testCaseWriter uses **only** that section's P1 rows.
   iv. If `section_selection_ambiguous: true` → planner/testCaseWriter AskQuestion before generating `<task_id>-test-case.json`.
   v. Write intake to `docs/workflow/intake/<task_id>-sheet-intake.json` once `<task_id>` is known (planner may finalize slug). **MUST NOT** hand-author intake JSON from Jira screenshots, chat estimates, or guessed `row_index` values — only MCP read → `buildSheetIntakeArtifact()` or `node tools/intake/sheetIntake.js --url …`.
   vi. After intake, log in chat the first P1 case in `selected_sections[0]`: `sheet_tc_id` → `row_index` + section label (sanity check for write-back).
d. **General intake:**
   i. Matching completed intake brief already in thread (incl. prior `/intake <url>`) → reuse; skip re-fetch.
   ii. Else first remaining in-scope URL = intake root → run [`intake.md`](intake.md) + [intake-loader](../skills/intake-loader/SKILL.md); extras → `other_in_scope_urls_seen` (Figma/Sheet URLs always get 0a-F / 0a-S).
   iii. Task started from a single key without URL → use the matching `.cursor/commands/from-*` command.
   iv. MCP unavailable → `intake_status: needs_info`; Figma UI tasks must not plan without design frames; sheet-backed test tasks flag missing P1 rows.
   v. No in-scope URL → `intake_status: skipped_no_in_scope_url`; continue to STEP 0b.

## 5. STEP 0b — REQUIRED GRAPH CHECKS (BEFORE PLANNING)

a. Confirm freshness per [graph-first.mdc](../rules/graph-first.mdc) §4.
b. Orient: `subgraph <feature>` per candidate feature; `find <keyword>` when the feature key is unclear.
c. Blast radius: `impact <node_id> [depth=3]` for files you expect to modify.
d. Redux / API / route touches: `redux-flow`, `api-callers`, `route`.

## 6. CONTEXT MUST INCLUDE

a. Architecture: `AGENTS.md` + `general-conventions.mdc`.
b. Workflow contract: [agent-instructions.md](../../docs/workflow/instructions/agent-instructions.md).
c. Feature locations + impact set (STEP 0b) and intake artifacts (STEP 0a).

## 7. EVIDENCE + GATE

a. Record every `query_id` in this stage's `evidence_refs` (graph-or-skip: graph-first §5).
b. `docs/graph/` missing → **STOP (NON-COMPLIANT)**; run `yarn graphify` first.
c. `yarn graphify:validate` failing → **STOP (NON-COMPLIANT)**; fix the graph build first.
d. Empty graph result on a critical assumption → narrow `Grep` fallback; cite both (graph-first §3).

## 8. WORKFLOW PROGRESS

Track throughout (Status: Pending / Completed / Skipped / Failed):

| Stage | Status | Agent | Notes |
|-------|--------|-------|-------|
| Context (intake + graphify) | Pending | - | 0a brief + 0b query_ids |
| Planner | Pending | planner | Writes plan markdown |
| Plan review | Pending | human | STEP 1.5 — approve before code |
| Implementer | Pending | implementer | After human approval only |
| Test Cases | Pending | testCaseWriter | - |
| Validator | Pending | validator | - |
| Reviewer | Pending | reviewer | - |
| Sheet write-back | Pending | human | STEP 5 — **mandatory** AskQuestion only when `sheet_origin.writeback_eligible === true` |

## 9. STEP 1: PLANNER

a. Read `.cursor/agents/planner.md` first and apply it — else **STOP (NON-COMPLIANT)**.
b. Execute with STEP 0 context; handoff must satisfy graph-or-skip (graph-first §5) — else **STOP (NON-COMPLIANT)**.
c. Planner outputs (shape: [plan-format.md](../../docs/workflow/plan-format.md)):
   i. `docs/workflow/plans/<task_id>.plan.md` + `.plan-brief.md`.
   ii. Complexity (`SIMPLE` / `MEDIUM` / `COMPLEX`) + recommended pipeline.
   iii. **Decisions** (options, unselected) when forks exist.
   iv. Chat: short summary only — never the full plan body.
d. Same turn: open `plan-brief.md` in editor (`yarn agent:open-plan-brief docs/workflow/plans/<task_id>.plan-brief.md`) for the human, write + validate the planner handoff (§15 EXECUTION RULES), run STEP 1.5, **STOP**. Never run STEP 2.
e. **RS pre-gate:** draft scope touches `kit-profile/paths/reusableSnippets` → planner AskQuestion (`rs_allow` / `rs_deny`) and stop before artifacts — `planner.md` step 6b.
f. Stage-skip (planner is authoritative):
   i. `IMPLEMENT -> REVIEW` recommended (SIMPLE) → skip testCaseWriter + validator.
   ii. Full pipeline recommended → all stages.

## 10. STEP 1.5: HUMAN PLAN REVIEW

a. **Stop and wait for the user** — same turn as STEP 1; no implementation this turn.
b. Auto-open `plan-brief.md` (`yarn agent:open-plan-brief docs/workflow/plans/<task_id>.plan-brief.md`) and ask the user to read it; it is the only human review artifact. `.plan.md` remains the dense spec for the implementer. Summary ≤5 bullets. Plan-brief must not contain editable placeholders or review-choice instructions — those live only in `AskQuestion`.
c. Mandatory `AskQuestion` (in-prompt only — text-only / chat-listed options are non-compliant) with exactly three options:
   i. **Implement** — approve the plan and execute it.
   ii. **Update plan** — revise the plan before implementing.
   iii. **Cancel** — stop the workflow entirely.
   One extra question per open **Decisions** fork may accompany it.
d. **Implement** → handoff `decision: "plan_approved"` → STEP 2+. Never edit `.plan.md` to stamp approval.
e. **Update plan** → post one plain chat line asking what the user wants to change, then **STOP and end the turn** (no second AskQuestion yet). When the user replies with the requested changes, re-run STEP 1 to **overwrite** the same `.plan.md` + `.plan-brief.md` (same `<task_id>`; not a new versioned file), re-open via `yarn agent:open-plan-brief …`, then re-ask the STEP 1.5 AskQuestion (§10c). Loop until **Implement** or **Cancel**.
f. **Cancel** → stop the workflow immediately: no handoff, no further questions, no execution.

## 11. STEP 2: PARALLEL EXECUTION (IMPLEMENTER + TESTCASEWRITER)

a. Requires STEP 1.5 approval — else **STOP**.
b. Read `.cursor/agents/implementer.md` first and apply it — else **STOP (NON-COMPLIANT)**. It owns inputs + no-re-query rule.
c. Full pipeline:
   i. Also read `.cursor/agents/testCaseWriter.md`; run both concurrently.
   ii. testCaseWriter must create/update `docs/workflow/test-cases/<task_id>-test-case.json` (with `sheet_origin`) and output `TEST_CASES_READY: true`.
   iii. Wait for BOTH before validator.
d. SIMPLE: implementer only; skip testCaseWriter; go to STEP 4.

## 12. STEP 3: VALIDATOR (STATIC CODE VALIDATION)

a. Skip if planner recommended SIMPLE.
b. Read `.cursor/agents/validator.md` first and apply it — else **STOP (NON-COMPLIANT)**.
c. Validator must validate against `docs/workflow/test-cases/<task_id>-test-case.json`, update those entries, and never run build/test commands. Missing update → **STOP (NON-COMPLIANT)**.

## 13. STEP 4: REVIEWER

a. Read `.cursor/agents/reviewer.md` first and apply it — else **STOP (NON-COMPLIANT)**.
b. Execute the reviewer stage.

## 14. FEEDBACK LOOP

a. Retry (back to STEP 2) is required **only when** the validator marks at least one FE case `Failed`, or the Reviewer rejects. `NA`, `Unable To Test`, `Partially Passed`, and BE-only cases do **not** trigger a retry — report them and continue.
b. Max retries: **2**. Still failing → STOP and report: attempts summary, remaining failures, suggested manual resolution.

## 14b. STEP 5: SHEET WRITE-BACK (P1 — mandatory AskQuestion, test-case matrix only)

a. **When this step runs:** after STEP 4 (reviewer) completes **and** `docs/workflow/test-cases/<task_id>-test-case.json` has `sheet_origin.writeback_eligible === true`. That flag is set at sheet intake when the linked sheet is classified as an **acceptance / engineering test-case matrix** (P1 rows + test-case headers + FE status column) — see `tools/intake/sheetIntake.js` → `classifySheetWritebackEligibility`. **Skip STEP 5 entirely** when `writeback_eligible` is `false` or absent — even if a sheet URL supplied P2/P3 planner context, or the test-case file has `EC-*` engineering cases (every full pipeline has those). Do **not** infer write-back from a sheet URL alone.
b. **Prepare plan (no writes):** run `yarn sheet:writeback:plan --task-id <task_id>` **after** validator has written terminal `st` values into `<task_id>-test-case.json` (regenerate if an earlier plan is stale). Output: `docs/workflow/writeback/<task_id>-sheet-writeback.plan.json`. When not eligible, the plan has `status: "SKIPPED_NOT_ELIGIBLE"` — do not show AskQuestion.
b2. **Preflight counts (mandatory when §14b-a applies — before AskQuestion or MCP writes):** read plan stdout / `counts`. When `sheet_origin.acceptance_from_sheet === true`, count `SC-*` cases with terminal `st`. **STOP (needs_info)** if `plan.counts.updates === 0` while those cases exist, or if acceptance `SC-*` cases landed in `plan.appends` because `src.row` / `src.fe_status_column` is missing. Fix sheet intake (`headers`, `sheet_name`, P1 `row_index` — never hand-build without `sheetIntake.js` or MCP read) and test-case `src` (use `mapSheetCasesToTestCases()`), regenerate plan, re-run §14b-b2–§14b-b3. Do **not** apply engineering appends as a substitute for missed acceptance FE updates.
b3. **Live row verify (mandatory before AskQuestion — after §14b-b2 passes):** MCP read acceptance tab column A for rows covering `selected_sections[0]`. Confirm each `SC-*` `src.sheet_tc_id` + `src.row` matches the live sheet. Confirm each `plan.updates[].range` targets those same rows. **STOP (needs_info)** on mismatch — regenerate `<task_id>-sheet-intake.json` via [google-sheet-context-loader](../skills/google-sheet-context-loader/SKILL.md) or `sheetIntake.js`; never patch row numbers by hand.
c. **Mandatory AskQuestion (same turn as STEP 5 — non-negotiable when §14b-a applies):** use the in-prompt `AskQuestion` tool only (chat-listed options are non-compliant). Exactly two options:
   i. **Update Google Sheet** — apply the write-back plan via Google Sheets MCP (Recommended when validation passed).
   ii. **Skip sheet update** — leave the live sheet unchanged; end workflow.
   This gate mirrors STEP 1.5 plan review and planner RS gate (`rs_allow` / `rs_deny`). **Always** show this question when §14b-a applies — never silently skip, never bury behind an `approval_token` paste. **Never** show it for context-only sheets (`writeback_eligible !== true`).
d. **Partially Passed remark gate (mandatory when applicable):** if the user chose **Update Google Sheet** and any case has `st: "Partially Passed"`:
   i. Validator must have set `remark` on each Partially Passed case (defaults from `ev` explaining what passed vs what did not). If `plan.partial_remark_required` is true → **STOP**; ask the user to add `remark` to those cases in `<task_id>-test-case.json`, regenerate the plan, then re-run STEP 5c.
   ii. Surface each Partially Passed case id + `remark` in chat (≤1 line each).
   iii. Mandatory second `AskQuestion`: **Confirm remarks** / **Edit remarks** / **Cancel write-back**.
      - **Edit remarks** → one plain chat line asking what to change; user replies; orchestrator updates `remark` fields, regenerates plan, re-asks §14b-c then §14b-d. **STOP** after the plain chat line (no second AskQuestion yet).
      - **Cancel write-back** → end workflow; no MCP writes.
e. **Apply (Update Google Sheet + remarks confirmed + §14b-b2–§14b-b3 preflight passed):** only after §14b-c **and** §14b-d (when required) resolve affirmatively → apply via [google-sheet-writeback skill](../skills/google-sheet-writeback/SKILL.md) §4e MCP contract (explicit `write_range` with A-column anchors; **no** bare `append_rows` on tab name). Resolve engineering tab via MCP `list_sheets` / `sheet_origin.engineering_tab`. Update FE status column (never BE/UAT); write `remark_column` for **every** terminal-status row when the plan lists `remark_range` / `remark_value` (`remark || ev`); append engineering `EC-*` rows per plan. Set `sheet_origin.acceptance_fe_status_written: true` after successful acceptance FE updates.
f. **Skip sheet update** → no MCP writes; report workflow complete. When STEP 5 was skipped because `writeback_eligible !== true`, note in the final summary: *Sheet linked for context only — no test-case write-back.*
g. Hard stops (non-compliance): `writeback_eligible === true` but pipeline ends without §14b-c AskQuestion; applying writes before **Update Google Sheet** answer or before §14b-b2–§14b-b3 preflight passes; applying with `partial_remark_required` true; applying acceptance FE updates when `plan.counts.updates === 0` while sheet-seeded `SC-*` cases exist; chat-only “type yes to write” instead of `AskQuestion`; showing STEP 5 AskQuestion when `writeback_eligible !== true`; skipping §14b-b3 live row verify when `acceptance_from_sheet === true`; hand-authored sheet intake without `buildSheetIntakeArtifact()` provenance; engineering writes via tab-only `append_rows`.

## 15. EXECUTION RULES

a. Flow: `CONTEXT -> PLAN -> HUMAN REVIEW -> PARALLEL(IMPLEMENT + TEST-CASES) -> VALIDATE -> REVIEW`; SIMPLE: `CONTEXT -> PLAN -> HUMAN REVIEW -> IMPLEMENT -> REVIEW`.
b. Load the stage profile before each stage; never skip/reorder without planner recommendation.
c. After each stage:
   i. Write `docs/workflow/handoffs/<task_id>-<stage_id>.json` matching `docs/workflow/schemas/stage-handoff.schema.json`.
   ii. Run `yarn agent:guardrails:validate-handoff <that file>`; proceed only on Exit 0.
   iii. **Context sync (mandatory when bundle exists):**
      - After **planner** or **implementer** handoff validates → `yarn context:sync-handoff --task-id <task_id> --stage <stage_id>` (writes code paths from `files_to_modify` / `files_read` into `importantFiles.json`).
      - Handoff `assumptions` must include `context_id: <n>` from STEP 0a.
d. Hard stops (any → return only the non-compliance report):
   i. Coding before STEP 1.5 approval, or STEP 2 in the same turn as plan creation.
   ii. Stage without its profile loaded, or proceeding past a failing handoff validation.
   iii. Validating before BOTH implementer + testCaseWriter complete (full pipeline), or build/test in validator.
   iv. Missing/not-updated `<task_id>-test-case.json` (full pipeline), or review before successful validation.
   v. Missing verdict flags; exceeding 2 retries without human escalation.
   vi. `sheet_origin.writeback_eligible === true` but STEP 5 §14b-c AskQuestion not shown, writes applied without **Update Google Sheet** selection, §14b-b2–§14b-b3 preflight bypassed, or STEP 5 AskQuestion shown when `writeback_eligible !== true`.

## 16. NON-COMPLIANCE RESPONSE FORMAT

Return ONLY:

### Workflow Non-Compliance
- Failed step: <step name>
- Reason: <exact violation>
- Required fix: <what must be done before continuing>
- Next allowed action: <resume point in pipeline>

## 17. FINAL RESPONSE FORMAT

a. After planner **RS gate pending** (step 6b — no artifacts yet):

### Workflow Summary
| Stage | Status | Notes |
| Context | Completed | … |
| Planner | **RS gate pending** | Answer AskQuestion |
| Plan review | Pending | … |

### Next step
Answer `rs_allow` / `rs_deny`; planner writes artifacts next turn.

b. After STEP 1.5 (plan only, waiting for user):

### Workflow Summary
| Stage | Status | Notes |
| Context | Completed | … |
| Planner | Completed | `docs/workflow/plans/<task_id>.plan.md` |
| Plan review | **Awaiting user** | Resolve Decisions → Implement / Update plan / Cancel |

### Plan Summary
<max 5 bullets>

### Open decisions
<unresolved decision ids, or "None">

### Next step
Review `plan-brief.md`, then answer AskQuestion: **Implement** / **Update plan** / **Cancel**.

c. After full pipeline (STEP 2–4), before STEP 5 sheet gate:

### Workflow Summary
| Stage | Status | Notes |
| Context | ... | ... |
| Planner | ... | ... |
| Plan review | Approved | ... |
| Implementer | ... | ... |
| Test Cases | ... | ... |
| Validator | ... | ... |
| Reviewer | ... | ... |
| Sheet write-back | **Awaiting user** | Answer AskQuestion (writeback-eligible sheet only) |

### Plan / Implementation / Test Case / Validation / Risk Summary
<one concise block each>

### Next step
If `sheet_origin.writeback_eligible === true`: answer AskQuestion **Update Google Sheet** / **Skip sheet update**. If Partially Passed cases exist and you chose update, confirm or edit remarks next. If the sheet was context-only (`writeback_eligible !== true`), STEP 5 is skipped — no sheet question.

d. After STEP 5 complete (or skipped — not writeback-eligible):

### Workflow Summary
| Stage | Status | Notes |
| ... | ... | ... |
| Sheet write-back | Completed / Skipped | Applied / user skipped / N/A (no sheet) |

### Plan / Implementation / Test Case / Validation / Risk Summary
<one concise block each; note sheet write outcome when applicable>
