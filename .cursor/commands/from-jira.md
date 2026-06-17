# 1. `/from-jira` — read-only Jira intake

## 2. Input

{{input}}

Expect a **Jira issue key**; if missing, ask once.

## 3. Contract

a. Follow [`jira-context-loader`](../skills/jira-context-loader/SKILL.md) end-to-end — it owns the Figma-first order, purification, and the planner-brief template.
b. Policies: [mcp-allowlist.md](../../docs/workflow/intake/mcp-allowlist.md), [intake-readonly-contract.md](../../docs/workflow/intake/intake-readonly-contract.md).

## 4. Actions

a. Run the skill (Figma deep fetch first when linked, then Jira read + purify).
b. Run the cross-platform resolver for linked Notion/PRs per [intake-cross-platform-resolver.md](../../docs/workflow/intake/intake-cross-platform-resolver.md).
c. Orient with the suggested `yarn graphify:query` lines; cite `query_id`s if continuing to `/t`.
d. Emit the planner-brief YAML block from the skill.

## 5. Stop conditions

a. Missing MCP access → `needs_info` + exact human steps (paste sanitized ticket export).

## 6. Save context bundle (mandatory)

a. Write purified Jira intake to `jira-intake.json`.
b. Run `yarn context:create --slug <issue-key-slug> --task-id <issue-key-slug> --jira-intake <path> --source-jira <key>`.
c. Report: **Context id `<n>` — resume with `/from-context <n>`**.
