# 1. Intake commands — read-only contract

Owns the **read-only contract** for all intake work: every `.cursor/commands/` command matching `intake`, `from-*`, or `refine-*`, and every loader skill they invoke.

## 2. Non-negotiable rules

a. **No writes** to Jira, Notion, Figma, Google Sheets, Sentry, or Datadog. MCP read tools only; if only a write API exists, stop with `needs_info` + a "human action needed" list.
b. **Purify before reason** — strip secrets, tokens, emails, long HTML; cap length (`tools/intake/intakePurify.js`). Raw dumps only under gitignored telemetry paths when org policy allows.
c. **Graph stays code-first** — until `yarn graphify:enrich` is wired, intake lives in planner briefs and chat, never merged into JSONL.
d. **Evidence** — intake output includes `sources_read`, `fetched_at` (ISO), `purification_applied: true`.

## 3. Planner-ready output shape

Commands end with a structured block the planner can paste into `/t`:

a. `intake_command` + `intake_subject`.
b. `summary` — 5–12 bullets; no full-description pastes.
c. `acceptance_criteria` — paraphrased bullets when present.
d. `risks_and_unknowns`.
e. `suggested_graph_queries` — concrete `yarn graphify:query ...` lines.
f. `forbidden_actions` reminder — no external writes.

## 4. Rich artifacts (owned by loader skills)

a. Figma → `docs/workflow/intake/<task_id>-figma-intake.json` ([figma-design-spec-loader](../../../.cursor/skills/figma-design-spec-loader/SKILL.md)).
b. Google Sheets → `docs/workflow/intake/<task_id>-sheet-intake.json`, tier-capped ([google-sheet-context-loader](../../../.cursor/skills/google-sheet-context-loader/SKILL.md)); full sheet bodies never stored. Multi-feature acceptance tabs use **section-first** heading selection — only rows under `selected_sections` are persisted.
c. Test cases → `docs/workflow/test-cases/<task_id>-test-case.json` with `sheet_origin` ([test-case-format.md](../test-cases/test-case-format.md)).
