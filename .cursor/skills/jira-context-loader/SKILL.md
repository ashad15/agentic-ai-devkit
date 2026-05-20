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
2. Fetch issue via **read-only** MCP (Atlassian Rovo) or ask the human to paste **export text** if MCP is unavailable.
3. **Purify** all text fields:
   - Remove emails, bearer tokens, obvious secrets (same patterns as `tools/intake/intakePurify.js` in [docs/workflow/intake-tooling-appendix.md](docs/workflow/intake-tooling-appendix.md)).
   - Collapse whitespace; cap total narrative to **~8k chars**; never paste full HTML from Jira.
4. Extract **outbound links** (Notion, Figma, Confluence, Sentry, Datadog) for the cross-platform resolver ([docs/workflow/intake-cross-platform-resolver.md](docs/workflow/intake-cross-platform-resolver.md)); **Bitbucket PR URLs** — list under `links` / `unfollowed_links` only (no Bitbucket MCP; see [mcp-allowlist.md](../../../docs/workflow/mcp-allowlist.md)). Do not follow write APIs.
5. **Linked Figma (when the ticket contains a Figma URL):** fetch each frame/file **read-only** (Figma MCP), apply the same purification/token rules as [figma-design-spec-loader](../figma-design-spec-loader/SKILL.md) (tokens, component names, layout notes — bounded length). Merge into the **same** planner brief below; add the URL to `sources_read` and bullets to `design_spec_bullets`. Do **not** require a separate `/from-figma` unless the user explicitly wants a Figma-only pass.
6. Propose **graph orientation**: `yarn graphify:query find <keyword>`, `subgraph <feature>`, `route <prefix>`, `api-callers METHOD /path` based on ticket text (concrete command lines).

## Output template (paste under `/t`)

```yaml
intake_command: from-jira   # or refine-ticket
intake_subject: "<ISSUE-KEY>"
sources_read: ["jira:<ISSUE-KEY>", "figma:<url-or-id>"]   # include figma:… when ticket links to Figma; same for notion:… if linked (Bitbucket PR URLs — list in links only, no MCP fetch)
fetched_at: "<ISO-8601>"
purification_applied: true
summary_bullets:
  - "<short fact>"
acceptance_criteria_bullets:
  - "<paraphrased AC>"
design_spec_bullets:        # omit section or use [] if no Figma link in ticket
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
