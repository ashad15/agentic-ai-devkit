---
name: jira-context-loader
description: >-
  Loads and purifies Jira issue context via read-only Atlassian Rovo MCP (or human-pasted ticket exports).
  Produces a size-bounded planner brief with acceptance criteria and suggested graphify queries.
  Use when the user provides a Jira key (e.g. PROJ-123), mentions sprint/ticket intake, or runs /from-jira /refine-ticket.
---

# jira-context-loader

## Preconditions

- Read [docs/workflow/mcp-allowlist.md](docs/workflow/mcp-allowlist.md) — Jira is **read-only**; no transitions, comments, edits, or creates.
- Read [docs/workflow/intake-readonly-contract.md](docs/workflow/intake-readonly-contract.md).

## Steps

1. Normalize input to an **issue key** (e.g. `ABC-123`). If ambiguous, return `needs_info`.
2. **Figma first (Priority 1):** Scan issue fields for **Figma URLs** before writing Jira summaries. If any exist → run [figma-design-spec-loader](../figma-design-spec-loader/SKILL.md) **in full** (deep fetch every in-scope section/frame). Set `figma_priority: 1`, `figma_authoritative: true`. UI acceptance criteria and flows come from `acceptance_criteria_from_figma` / `flows_inventory`, **not** from Jira description alone.
3. Fetch issue via **read-only** MCP (Atlassian Rovo) or ask the human to paste **export text** if MCP is unavailable — **after** Figma deep fetch when linked.
4. **Purify** Jira text fields (metadata + non-UI notes only when Figma ran):
   - Remove emails, bearer tokens, obvious secrets (same patterns as `tools/intake/intakePurify.js` in [docs/workflow/intake-tooling-appendix.md](docs/workflow/intake-tooling-appendix.md)).
   - Collapse whitespace; cap Jira narrative to **~4k chars** when Figma is present (Figma carries UI detail).
5. Extract **outbound links** (Notion, Confluence, Sentry, Datadog, **Google Sheets**) per [intake-cross-platform-resolver.md](docs/workflow/intake-cross-platform-resolver.md); **Bitbucket PR URLs** — list only, no MCP fetch. Figma URLs are already handled in step 2 — do not shallow-fetch again. Sheet URLs → [google-sheet-context-loader](../google-sheet-context-loader/SKILL.md).
6. Merge Figma output into the brief: `design_spec_bullets`, `figma_frames_fetched`, `jira_figma_diffs`. On Jira vs Figma conflict, **Figma wins**.
7. Propose **graph orientation** from **Figma component names + ticket keywords**: `yarn graphify:query find <keyword>`, `subgraph <feature>`, etc.

## Output template (paste under `/t`)

```yaml
intake_command: from-jira   # or refine-ticket
intake_subject: "<ISSUE-KEY>"
figma_priority: 1          # when ticket links Figma; omit only if no Figma URL
figma_authoritative: true    # when Figma linked
figma_deep_fetch_complete: true   # required when Figma linked
sources_read: ["figma:<fileKey>/<nodeId>", "…", "jira:<ISSUE-KEY>"]   # figma entries FIRST, one per deep fetch
fetched_at: "<ISO-8601>"
purification_applied: true
summary_bullets:           # Jira metadata + non-UI facts only when Figma ran
  - "<short fact>"
acceptance_criteria_bullets:   # prefer acceptance_criteria_from_figma; Jira AC only as supplement
  - "<from Figma frame; node_id if known>"
acceptance_criteria_from_figma: []   # copy from figma-design-spec-loader when linked
flows_inventory: []          # from Figma when linked
figma_frames_fetched: []     # from figma-design-spec-loader when linked
jira_figma_diffs: []
design_spec_bullets:
  - "<token or component — one line each>"
risks_and_unknowns:
  - "<risk>"
suggested_graph_queries:
  - "yarn graphify:query find <token>"
forbidden_actions:
  - "No Jira writes (comments, transitions, edits)."
  - "No Figma canvas/file writes."
```

## MUST NOT

- Call any Jira **write** tool or REST mutation.
- Paste raw ticket JSON into chat; only purified summaries.
