Run the staged workflow for the task below: **plan first (interactive `.plan.md` file — see `docs/workflow/plan-format.md`)**, **human review (decisions + Continue)**, then **execute** (implement → validate → review).

---

## TASK
{{input}}

---

## STRICT COMMAND INTERPRETATION (NON-NEGOTIABLE)

When this command is invoked (e.g. `/t ...`), treat it as a **workflow contract**, not as a plain-language task.

### Mandatory behavior:
- Do NOT jump directly to implementation
- Do NOT run STEP 2+ until the **human approves the plan** (see **STEP 1.5**)
- Do NOT skip agent stages (unless planner explicitly recommends it)
- Do NOT reorder stages
- Do NOT return normal feature output format
- Follow this command file exactly

### Immediate preflight requirement:
Before doing any planning or coding, explicitly confirm:
- `/t` command detected
- this workflow file loaded
- execution mode set to orchestrated pipeline

If preflight cannot be confirmed, **abort** and return a non-compliance error.

---

# STEP 0: CONTEXT LOADING (INTAKE + GRAPHIFY)

Load **product context** (STEP 0a when TASK embeds Jira/Notion/Figma/**Google Sheets** URLs) **before** graph queries, then load **structural context** from `docs/graph/`. See `graph-query` skill, `graph-first` rule, co-located [`intake.md`](intake.md), and [`../skills/intake-loader/SKILL.md`](../skills/intake-loader/SKILL.md).

### STEP 0a — Auto-intake from TASK URL (Jira / Notion / Figma / Google Sheets)

Apply **before** the graph checks below. **Read-only**; follow [docs/workflow/intake-readonly-contract.md](../../docs/workflow/intake-readonly-contract.md) and [docs/workflow/mcp-allowlist.md](../../docs/workflow/mcp-allowlist.md).

#### STEP 0a-F — Figma Priority 1 (run before other intake when Figma exists)

1. **Scan** the TASK body for **all** `figma.com` / `*.figma.com` URLs (including links that will appear only after a Jira fetch — if TASK is Jira-only, fetch Jira **read-only** first **only** to extract Figma links, then continue here).
2. For **each distinct** Figma URL → run [figma-design-spec-loader](../skills/figma-design-spec-loader/SKILL.md) **deep fetch** (every in-scope section/frame). Set `figma_priority: 1`, `figma_authoritative: true`, `figma_deep_fetch_complete: true` in context.
3. **UI source of truth:** `acceptance_criteria_from_figma`, `flows_inventory`, `figma_frames_fetched` — **not** Jira/Notion prose alone. On conflict, **Figma wins**.
4. Shallow root-only Figma fetch is **non-compliant** for `/t`.

#### STEP 0a-S — Google Sheets priority intake (when sheet URL exists)

1. **Scan** the TASK body for **all** `docs.google.com/spreadsheets/` URLs (including links from Jira/Notion after minimal read).
2. For **each distinct** sheet URL → run [google-sheet-context-loader](../skills/google-sheet-context-loader/SKILL.md) in **`orchestrated`** mode with the **full TASK text** as context.
3. **Storage rule:** write **`docs/workflow/sheet-intake.json`** only (tier-capped P1–P4). **Never** store the full sheet.
4. **Priority extraction order:** P1 test cases → P2 scope/points → P3 concepts/reasons → P4 bug status — **all tiers context-filtered** to TASK text in orchestrated mode, then capped.
5. **Reuse** if thread already has `sheet_fetch_complete: true` for the same `spreadsheet_id` + TASK context.
6. testCaseWriter stage: prefer P1 rows from `sheet-intake.json` when generating test cases.

#### STEP 0a — General intake

1. **Scan** the TASK body (`{{input}}` above) for `http://` / `https://` URLs.
2. **In-scope URL** — host matches **Jira/Atlassian**, **Notion**, **Figma**, or **Google Sheets** (`docs.google.com/spreadsheets/`) per `intake-loader` allowlist. Ignore Bitbucket/Sentry/Datadog/generic URLs for this step.
3. **Deduplicate** in-scope URLs (normalize: strip trailing punctuation/query noise only when clearly not part of the path).
4. **If this thread already has an intake brief** with completed `figma_deep_fetch_complete: true` and/or `sheet_fetch_complete: true` (or matching root) **→** reuse; **skip** re-fetch.
5. **Else if there is at least one in-scope URL** — run **0a-F** (Figma) and **0a-S** (Sheets) when those URLs exist; if neither ran, pick the **first** remaining in-scope URL as **intake root** and run [`intake.md`](intake.md) + [`intake-loader`](../skills/intake-loader/SKILL.md) (Figma URLs still trigger **0a-F** deep fetch; Sheet URLs still trigger **0a-S**).
6. **If multiple in-scope URLs** — list extras under `other_in_scope_urls_seen`; Figma URLs always get **0a-F**, Sheet URLs always get **0a-S**, regardless of root order.
7. **If MCP/read is unavailable** — `intake_status: needs_info`; continue to 0b only if policy allows; Figma UI tasks must not plan without design frames; sheet-backed test tasks should flag missing P1 rows.
8. **If no in-scope URL** — `intake_status: skipped_no_in_scope_url`; continue to STEP 0b.

### STEP 0b — Required graph checks (run before planning)

1. Confirm freshness — read `docs/graph/index.json` and check `generated_at`. If older than 24h, run `yarn graphify` first.
2. Orient on the feature(s) in scope:
   - `yarn graphify:query subgraph <feature>` for each candidate feature
   - `yarn graphify:query find <keyword>` when the feature key is not obvious
3. Pre-discover blast radius for any files you expect to modify:
   - `yarn graphify:query impact <node_id> [depth=3]`
4. For redux / API / route touches:
   - `yarn graphify:query redux-flow <reducerKey>`
   - `yarn graphify:query api-callers <METHOD> <path>`
   - `yarn graphify:query route <pathPrefix>`

### Context MUST include:
- Project architecture understanding (from `AGENTS.md` + `.cursor/rules/general-conventions.mdc`)
- **`docs/workflow/agent-instructions.md`** — Workflow contract: instruction precedence, scope contracts, fresh-conversation policy, and `yarn agent:guardrails*` handoff validation (read before planning so pipeline rules are explicit)
- Relevant feature module locations and impact set (from graphify subgraph + impact queries)
- **Read-only intake** — STEP **0a-F** (Figma), **0a-S** (Google Sheets), and **0a** auto-intake when TASK embeds in-scope URLs; if the user also ran **`/intake <url>`** in this thread and it matches the root URL, **reuse** that brief (see 0a). Otherwise, if the task clearly started from a **single** Jira/Figma/Notion/Sheet key without a URL in TASK, read the matching slash command under `.cursor/commands/` (`from-jira`, `from-notion`, `from-figma`, `from-sheet`, etc.) and apply [docs/workflow/intake-readonly-contract.md](../../docs/workflow/intake-readonly-contract.md); do not pull raw MCP blobs into context.
- Design system and coding conventions

### Evidence rule (non-negotiable):
- Record every `query_id` you used in this stage's `evidence_refs`. The full **graph-or-skip** bar (skip reason **or** graph citation, enforced by `yarn agent:guardrails:validate-handoff`) is owned by [`graph-first.mdc`](../rules/graph-first.mdc) and [`agent-instructions.md`](../../docs/workflow/agent-instructions.md) §1/§4. Planner / Implementer / Reviewer handoffs that satisfy neither are rejected as **`needs_info`** / non-compliant.

### Gate:
- If `docs/graph/` is missing -> `STOP (NON-COMPLIANT)`; run `yarn graphify` first.
- If validator (`yarn graphify:validate`) fails -> `STOP (NON-COMPLIANT)`; the graph build is broken and must be fixed before context loading.
- If a graph query returns `[]` and the assumption is critical, narrow-scope `Grep` is allowed as a fallback but BOTH the empty query_id and the grep evidence must be cited.

---

## Workflow Progress

Track this table throughout execution:

| Stage | Status | Agent | Notes |
|-------|--------|-------|-------|
| Context (intake + graphify) | Pending | - | STEP 0a brief + STEP 0b query_ids |
| Planner | Pending | planner | Writes plan markdown |
| Plan review | Pending | human | STEP 1.5 — approve before code |
| Implementer | Pending | implementer | After human approval only |
| Test Cases | Pending | testCaseWriter | - |
| Validator | Pending | validator | - |
| Reviewer | Pending | reviewer | - |

Update the Status column as each stage completes (Completed / Skipped / Failed).

---

# STEP 1: PLANNER

Before starting this stage:
- Read `.cursor/agents/planner.md` and apply its instructions.
- If `.cursor/agents/planner.md` is not read first, **STOP (NON-COMPLIANT)**.

Execute the planner stage for the given task using the **intake + graphify** context loaded in STEP 0 (0a brief when present, 0b graph queries). The planner handoff must satisfy **graph-or-skip** evidence (same as `yarn agent:guardrails:validate-handoff`: non-empty `graphify_skip_reason` **or** graph citation in `evidence_refs` as above); if it does not, **STOP (NON-COMPLIANT)**.

The planner will output:
- An interactive plan file **`docs/workflow/plans/<task_id>.plan.md`** per [plan-format.md](../../docs/workflow/plan-format.md)
- A human-readable review brief **`docs/workflow/plans/<task_id>.plan-brief.md`** per [plan-format.md](../../docs/workflow/plan-format.md)
- A flow graph **`docs/workflow/plans/<task_id>.flow.html`** per [plan-format.md](../../docs/workflow/plan-format.md)
- YAML frontmatter: `planner_ready: true` (machine gate — **not** human approval), `human_approved: false`, `plan_status`, `decisions`, `todos`
- A complexity classification: `SIMPLE`, `MEDIUM`, or `COMPLEX`
- **Decisions** (options + `selected: null` when forks exist) and a **Continue** section (Build / Approve gate)
- Chat: **short summary only** — do **not** paste the full plan body

### Plan file (mandatory):
1. Derive `<task_id>` from the TASK (short kebab slug).
2. Read **`docs/workflow/plan-format.md`** and scaffold from **`docs/workflow/plans/_TEMPLATE.plan.md`** if helpful.
3. Write the plan to **`docs/workflow/plans/<task_id>.plan.md`** (frontmatter + Decisions + Summary + Scope + Approach + Files + todos + Validation + Continue).
4. Write the review brief to **`docs/workflow/plans/<task_id>.plan-brief.md`**.
5. Write the flow graph to **`docs/workflow/plans/<task_id>.flow.html`**.
6. Open the **review artifacts** in the editor: `cursor -g -r docs/workflow/plans/<task_id>.plan-brief.md` and `cursor -g -r docs/workflow/plans/<task_id>.flow.html` (or `code -g -r …`).
5. Write planner handoff `docs/workflow/handoffs/<task_id>-planner.json` and validate with `yarn agent:guardrails:validate-handoff`.
6. **STOP** — go to STEP 1.5. Do **not** run STEP 2 in the same turn.
7. **Non-compliant:** plain `<task_id>.md` without `.plan` extension; full plan pasted in chat; `human_approved: true` before user approves; legacy body line `PLAN_APPROVED: true` without `planner_ready` in frontmatter.

**RS pre-gate (planner step 6b):** If draft scope includes **`kit-profile/paths/reusableSnippets`**, planner must **AskQuestion** (`rs_allow` / `rs_deny`) and **STOP before writing artifacts** until answered. See `.cursor/agents/planner.md` step 6b.

### Stage-skip logic (driven by planner):
- If planner recommends `IMPLEMENT -> REVIEW` (for SIMPLE tasks): skip testCaseWriter + validator stages entirely
- If planner recommends full pipeline: execute all stages
- The planner's recommendation is authoritative for stage selection

---

# STEP 1.5: HUMAN PLAN REVIEW (Plan Mode style)

**Stop and wait for the user.** Do not implement in this turn.

1. Tell the user the plan path: `docs/workflow/plans/<task_id>.plan.md` (should be open in Plan view when possible).
   - Also point them to the review artifacts: `docs/workflow/plans/<task_id>.plan-brief.md` and `docs/workflow/plans/<task_id>.flow.html` (these should be opened for review).
2. If `plan_status: awaiting_decisions` — list open **Decisions** (ids + option labels); ask them to set `selected` in the YAML or reply with chosen ids, then set `plan_status: ready_to_build`.
3. Give a **short** summary (≤5 bullets) — never the full plan body.
4. Point to the **Continue** section: use **Build** on the `.plan.md` file **or** reply **Approve** / **Revise** / **Reject**.

**Resume (next message):** run STEP 2+ only when:
- All `decisions[].selected` are set (if any decisions exist), and
- User explicitly approves (`Approve` / `proceed` / `execute` / Build), and
- Plan frontmatter reflects approval (`human_approved: true`, `plan_status: approved`) — agent may set these on Approve.

If they ask for changes, update the `.plan.md` and ask again.
If they reply **Revise**, update all three artifacts (`.plan.md`, `.plan-brief.md`, `.flow.html`), reset `human_approved: false` and `plan_status` appropriately, then re-run STEP 1.5 (await review again).

---

# STEP 2: PARALLEL EXECUTION (IMPLEMENTER + TESTCASEWRITER)

**Requires human approval from STEP 1.5.** If not approved → **STOP**.

Before starting this stage:
- Read `.cursor/agents/implementer.md` and apply its instructions.
- If `.cursor/agents/implementer.md` is not read first, **STOP (NON-COMPLIANT)**.

**Implementer mandatory reads (before any code edit):**
1. `docs/workflow/plans/<task_id>.plan.md` (dense spec — full file)
2. `docs/workflow/handoffs/<task_id>-planner.json`
3. Planner **`files_read`** + **`files_to_modify`**
4. Intake artifacts from plan **§ Intake & context**

Use plan **§ Graph context** only — no `yarn graphify:query` unless **Stale graph flag: true**.

**If planner recommended full pipeline:**
- Also read `.cursor/agents/testCaseWriter.md` and apply its instructions.
- Run implementer and testCaseWriter concurrently.
- testCaseWriter must create/update `docs/workflow/test-cases.json`.
- testCaseWriter must explicitly output `TEST_CASES_READY: true`.
- Wait for BOTH to complete before moving to validator.

**If planner recommended skipping test cases (SIMPLE):**
- Run implementer only.
- Skip testCaseWriter entirely.
- Proceed directly to reviewer (STEP 4).

---

# STEP 3: VALIDATOR (STATIC CODE VALIDATION)

**Skip this step if planner recommended SIMPLE pipeline.**

Before starting this stage:
- Read `.cursor/agents/validator.md` and apply its instructions.
- If `.cursor/agents/validator.md` is not read first, **STOP (NON-COMPLIANT)**.

Execute the validator stage:
- Validator MUST validate using `docs/workflow/test-cases.json`
- Validator MUST update the same test-case JSON entries with results
- Validator MUST NOT run build/test commands
- If validator does not update `docs/workflow/test-cases.json`, **STOP (NON-COMPLIANT)**

---

# STEP 4: REVIEWER

Before starting this stage:
- Read `.cursor/agents/reviewer.md` and apply its instructions.
- If `.cursor/agents/reviewer.md` is not read first, **STOP (NON-COMPLIANT)**.

Execute the reviewer stage.

---

## FEEDBACK LOOP

- If Validator fails -> go back to STEP 2 (implementer fixes + testCaseWriter updates)
- If Reviewer rejects -> go back to STEP 2
- **Maximum retries: 2**
- If still failing after 2 retries -> STOP and report to human with:
  - Summary of all attempts
  - Remaining failures
  - Suggested manual resolution

---

## EXECUTION RULES

- ALWAYS load stage profile before each agent stage
- DO NOT skip steps unless planner explicitly recommends it
- DO NOT reorder steps
- DO NOT implement before **human** plan approval (STEP 1.5)
- Pipeline flow: `CONTEXT -> PLAN -> PLAN MD -> HUMAN REVIEW -> PARALLEL(IMPLEMENT + TEST-CASES) -> VALIDATE -> REVIEW`
- Or for SIMPLE: `CONTEXT -> PLAN -> PLAN MD -> HUMAN REVIEW -> IMPLEMENT -> REVIEW`
- After each stage, the agent MUST generate a `docs/workflow/handoffs/<task_id>-<stage_id>.json` file matching `docs/workflow/stage-handoff.schema.json`.
- After generating the handoff JSON, the agent MUST run `yarn agent:guardrails:validate-handoff docs/workflow/handoffs/<task_id>-<stage_id>.json` and verify it passes (Exit 0).
- Any violation of the above means command execution is invalid
- On violation, return only a non-compliance report

### Hard stop conditions:
- Attempt to code before **human** plan approval (STEP 1.5)
- Running STEP 2 in the same turn as plan creation
- Attempt to run any stage without loading its `.cursor/agents/<role>.md` profile
- Proceeding to the next stage without a passing `yarn agent:guardrails:validate-handoff` run for the current stage's handoff JSON.
- Attempt to validate before BOTH implementer and testCaseWriter complete (full pipeline)
- Attempt to run build/test commands in validator phase
- Missing or not-updated `docs/workflow/test-cases.json` during validator phase (full pipeline)
- Attempt to review before successful validation (full pipeline)
- Missing required verdict flags from any stage
- Exceeding 2 retry loops without human escalation

---

## NON-COMPLIANCE RESPONSE FORMAT

If any mandatory rule is violated, return ONLY:

### Workflow Non-Compliance
- Failed step: <step name>
- Reason: <exact violation>
- Required fix: <what must be done before continuing>
- Next allowed action: <resume point in pipeline>

---

## FINAL RESPONSE FORMAT

After planner **RS gate pending** (step 6b — no artifacts yet), return:

### Workflow Summary
| Stage | Status | Notes |
| Context | Completed | … |
| Planner | **RS gate pending** | Answer AskQuestion |
| Plan review | Pending | … |

### Next step
Answer **`rs_allow`** or **`rs_deny`** for reusable-snippets scope; planner writes artifacts on next turn.

---

After STEP 1.5 (plan only, waiting for user), return:

### Workflow Summary
| Stage | Status | Notes |
| Context | Completed | … |
| Planner | Completed | `docs/workflow/plans/<task_id>.plan.md` |
| Plan review | **Awaiting user** | Resolve Decisions → Continue (Build or Approve) |

### Plan Summary
<concise summary — max 5 bullets>

### Open decisions
<list decision ids still null, or "None">

### Next step
Review `docs/workflow/plans/<task_id>.plan.md` (fill **Decisions**, read **Continue**), then use **AskQuestion** to choose the next action: **Build** (proceed to implementation) or **Approve** / **Revise** / **Reject**.

---

After full pipeline (STEP 2–4), return the original format:

### Workflow Summary

| Stage | Status | Notes |
|-------|--------|-------|
| Context | ... | ... |
| Planner | ... | ... |
| Plan review | Approved | ... |
| Implementer | ... | ... |
| Test Cases | ... | ... |
| Validator | ... | ... |
| Reviewer | ... | ... |

### Plan Summary
<concise plan summary>

### Implementation Summary
<what was implemented>

### Test Case Summary
<where test cases were stored and what was generated, or "Skipped (SIMPLE)" if applicable>

### Validation Summary
<static validation results, or "Skipped (SIMPLE)" if applicable>

### Risk Summary
<risks, trade-offs, assumptions>
