# `/from-jira` — read-only Jira intake

## Input

{{input}}

Expect `{{input}}` to be a **Jira issue key** (e.g. `PROJ-123`). If missing, ask once.

## Contract

- **Read-only.** No Jira writes (comments, transitions, edits, creates).
- Follow skill: [`.cursor/skills/jira-context-loader/SKILL.md`](../skills/jira-context-loader/SKILL.md)
- Policy: [docs/workflow/mcp-allowlist.md](../../docs/workflow/mcp-allowlist.md), [docs/workflow/intake-readonly-contract.md](../../docs/workflow/intake-readonly-contract.md)

## Actions

1. **If Jira links Figma** → run [figma-design-spec-loader](../skills/figma-design-spec-loader/SKILL.md) **first** (Priority 1, deep fetch every in-scope frame). UI AC and flows come from Figma, not Jira alone.
2. Load Jira context (Atlassian Rovo MCP **read** only); purify — metadata and `jira_figma_diffs` after Figma.
3. Run cross-platform resolver per [docs/workflow/intake-cross-platform-resolver.md](../../docs/workflow/intake-cross-platform-resolver.md) for linked Notion/PRs (read-only). Figma is already handled in step 1 — **no shallow Figma pass**.
3. Orient on repo: run `yarn graphify:query` lines suggested in output; cite `query_id`s if continuing to `/t`.
4. Emit the **planner brief** YAML block from the jira-context-loader skill.

## Stop conditions

- Missing MCP access → emit `needs_info` + exact human steps (paste sanitized ticket export).
