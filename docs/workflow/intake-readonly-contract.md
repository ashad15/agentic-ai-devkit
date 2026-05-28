# Intake commands — read-only contract

All read-only intake slash commands listed under **READ-ONLY INTAKE** in [AGENTS.md](../../AGENTS.md) (including **`intake.md`**) and any command under `.cursor/commands/` whose names match `from-` or `refine-` are **read-only orchestration contracts**.

## Non-negotiable rules

1. **No writes** to Jira, Notion, Figma, **Google Sheets**, Sentry, or Datadog from the agent. Use MCP **read** tools only; if only a write API exists, stop with **`needs_info`** and emit a **human action needed** bullet list.
2. **Purify before reason** — strip secrets, tokens, emails, long HTML; cap length (see `tools/intake/intakePurify.js`). Store raw tool dumps only under gitignored telemetry paths when your org policy allows (see main enablement plan Phase 4).
3. **Graph stays code-first by default** — `yarn graphify` builds code nodes only. **`yarn graphify:enrich`** is the stub/planned path for appending purified external nodes when wired; until then intake stays in planner briefs and chat, not merged into JSONL.
4. **Evidence** — intake output should include `sources_read` (URLs or issue keys), `fetched_at` (ISO), and `purification_applied: true`.

## Planner-ready output shape

Commands should end with a structured block the planner can paste into `/t`:

- `intake_command` — e.g. `from-jira`, `intake`, `from-notion`, `from-sheet`
- `intake_subject` — key / URL / topic
- `summary` — 5–12 bullets, no paste of full descriptions
- `acceptance_criteria` — bullet list if present in ticket (paraphrased)
- `risks_and_unknowns`
- `suggested_graph_queries` — concrete `yarn graphify:query ...` lines
- `forbidden_actions` reminder — no external writes

**Figma (more data):** deep intake is written to **`docs/workflow/figma-intake.json`** per **`docs/workflow/schemas/figma-intake.schema.json`** (see `figma-design-spec-loader` skill).

**Google Sheets (tier-capped):** priority intake is written to **`docs/workflow/sheet-intake.json`** per **`docs/workflow/schemas/sheet-intake.schema.json`** (see `google-sheet-context-loader` skill). Full sheet bodies must **not** be stored.
