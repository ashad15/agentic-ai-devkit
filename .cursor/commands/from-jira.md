# `/from-jira` — read-only Jira intake

## Input

{{input}}

Expect `{{input}}` to be a **Jira issue key** (e.g. `PROJ-123`). If missing, ask once.

## Contract

- **Read-only.** No Jira writes (comments, transitions, edits, creates).
- Follow skill: [`.cursor/skills/jira-context-loader/SKILL.md`](../skills/jira-context-loader/SKILL.md)
- Policy: [docs/workflow/mcp-allowlist.md](../../docs/workflow/mcp-allowlist.md), [docs/workflow/intake-readonly-contract.md](../../docs/workflow/intake-readonly-contract.md)

## Actions

1. Load Jira context (Atlassian Rovo MCP **read** only); purify output.
2. Run cross-platform resolver per [docs/workflow/intake-cross-platform-resolver.md](../../docs/workflow/intake-cross-platform-resolver.md) for linked Notion/Figma/PRs (read-only). **If the Jira description links to Figma**, fetch that frame read-only and fold summarized tokens/components into the **same** brief (`sources_read` + `design_spec_bullets` per jira-context-loader); a separate `/from-figma` is optional, not required.
3. Orient on repo: run `yarn graphify:query` lines suggested in output; cite `query_id`s if continuing to `/t`.
4. Emit the **planner brief** YAML block from the jira-context-loader skill.

## Stop conditions

- Missing MCP access → emit `needs_info` + exact human steps (paste sanitized ticket export).
