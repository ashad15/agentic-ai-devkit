---
name: jira-context-loader
description: >-
  Loads and purifies Jira issue context via read-only Atlassian Rovo MCP (or human-pasted ticket exports).
  Produces a size-bounded planner brief with acceptance criteria and suggested graphify queries.
  Use when the user provides a Jira key (e.g. PROJ-123), mentions sprint/ticket intake, or runs /from-jira /refine-ticket.
---

# 1. jira-context-loader

## 2. Preconditions

a. [mcp-allowlist.md](../../../docs/workflow/intake/mcp-allowlist.md) — Jira read-only: no transitions, comments, edits, creates.
b. [intake-readonly-contract.md](../../../docs/workflow/intake/intake-readonly-contract.md).

## 3. Steps

a. Normalize input to an **issue key**; ambiguous → `needs_info`.
b. **Figma first:** scan issue fields for Figma URLs before writing Jira summaries; any found → run [figma-design-spec-loader](../figma-design-spec-loader/SKILL.md) in full (owns Priority 1 + deep fetch). UI AC and flows come from its outputs, not the Jira description.
c. Fetch the issue via read-only MCP (Atlassian Rovo), or ask for a pasted export if MCP unavailable — after Figma deep fetch when linked.
d. **Purify** Jira text (`intakePurify.js` patterns); collapse whitespace; cap Jira narrative ~4k chars when Figma present (Figma carries UI detail).
e. Extract **outbound links** (Notion, Confluence, Sentry, Datadog, Google Sheets) per [intake-cross-platform-resolver.md](../../../docs/workflow/intake/intake-cross-platform-resolver.md):
   i. Bitbucket PR URLs — list only, no MCP fetch.
   ii. Figma URLs — already handled in step b; never shallow-fetch again.
   iii. Sheet URLs → [google-sheet-context-loader](../google-sheet-context-loader/SKILL.md).
f. Merge Figma output into the brief: `design_spec_bullets`, `figma_frames_fetched`, `jira_figma_diffs`.
g. Propose graph orientation from Figma component names + ticket keywords (`find`, `subgraph`).

## 4. Output template (paste under `/t`)

```yaml
intake_command: from-jira   # or refine-ticket
intake_subject: "<ISSUE-KEY>"
figma_priority: 1                 # when ticket links Figma
figma_authoritative: true         # when Figma linked
figma_deep_fetch_complete: true   # required when Figma linked
sources_read: ["figma:<fileKey>/<nodeId>", "jira:<ISSUE-KEY>"]   # figma entries FIRST, one per deep fetch
fetched_at: "<ISO-8601>"
purification_applied: true
summary_bullets: ["<short fact>"]            # Jira metadata + non-UI facts when Figma ran
acceptance_criteria_bullets: ["<from Figma frame; node_id if known>"]   # Jira AC only as supplement
acceptance_criteria_from_figma: []           # copy from figma-design-spec-loader
flows_inventory: []
figma_frames_fetched: []
jira_figma_diffs: []
design_spec_bullets: ["<token or component — one line each>"]
risks_and_unknowns: ["<risk>"]
suggested_graph_queries: ["yarn graphify:query find <token>"]
forbidden_actions:
  - "No Jira writes (comments, transitions, edits)."
  - "No Figma canvas/file writes."
```

## 5. MUST NOT

a. Call any Jira write tool or REST mutation.
b. Paste raw ticket JSON into chat; purified summaries only.
