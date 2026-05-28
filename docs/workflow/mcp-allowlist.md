# MCP allowlist and version pinning

This document is the **policy source** for which MCP servers agents may use on this repo, and how they must be run (**read-only by default**).

## Allowed servers (inventory)

| Server / capability | Purpose | Default mode | Notes |
|---------------------|---------|---------------|--------|
| Cursor native Browser | Visual debug, console, network | Read + interact (app only) | No writes to Jira/Notion/Figma. |
| `@playwright/mcp` | E2E / a11y snapshots, automation | Read + interact (app only) | Prefer for repeatable flows. |
| `chrome-devtools-mcp` | Deep perf / network / console | Read + interact (app only) | Use selectively (heavier). |
| Sentry MCP | Prod issue triage | **Read-only** | OAuth: `https://mcp.sentry.dev/mcp` |
| Datadog MCP | Logs / APM / metrics | **Read-only** | Optional by org. |
| Atlassian Rovo MCP | Jira + Confluence context | **Read-only** | No transitions, comments, or edits from agents. |
| **Framelink Figma MCP** (`figma-developer-mcp`, URL → REST) | File/frame URLs from Jira etc.; tokens & layout context | **Read-only** | **`FIGMA_API_KEY`** (PAT) in `~/.cursor/mcp.json` `env`; pin package version. See [AGENTS.md](../../AGENTS.md). |
| Notion MCP | Scope, RFCs, API contracts | **Read-only** | Page writes **disabled**. |
| **Google Sheets MCP** | Test matrices, scope trackers, bug status sheets | **Read-only** | No cell/range/tab writes. Tier-capped intake → `docs/workflow/sheet-intake.json`. Fallback CLI: `node tools/intake/sheetIntake.js`. |

Example `~/.cursor/mcp.json` fragment (adjust package to your org’s pinned server):

```json
"Google-Sheets": {
  "command": "npx",
  "args": ["-y", "@your-org/mcp-google-sheets@1.0.0", "--stdio"],
  "env": {
    "GOOGLE_APPLICATION_CREDENTIALS": "/path/to/read-only-service-account.json"
  }
}
```

Required scope: **`https://www.googleapis.com/auth/spreadsheets.readonly`** (or equivalent read-only MCP tools). Pin version under `mcp_versions_observed` in intake briefs.
| **`oss-audit-agent`** (kit CLI `oss-audit-agent mcp`) | Yarn `audit` scan and optional remediation in open workspace | **Read + write** (consumer `package.json` / lockfile) | `run_oss_audit` is read-only; `remediate_oss_vulnerabilities` mutates deps — use `dry_run` first. Setup: [docs/TEAM_SETUP.md](../TEAM_SETUP.md). |
| **`pr-review`** (kit CLI `pr-review-agent mcp`) | Git diff vs master, policy scan, review rules for `project_root` | **Read-only** (git read; human writes `.cursor/reviews/*`) | Pass `project_root` to actionable-dashboard (or consumer). Setup: [docs/PR_REVIEW_SETUP.md](../PR_REVIEW_SETUP.md). |

## Not used (team policy)

- **Bitbucket Cloud MCP** — not configured for agent intake; do **not** fetch PRs, diffs, or pipeline logs via Bitbucket MCP. If a Jira ticket links to a Bitbucket PR URL, list it under `links` / `unfollowed_links` only.

## Denylist (agents must not)

- Any MCP tool whose primary effect is **create / update / delete** on Jira, Notion, Figma, **Google Sheets**, or production systems without an explicit human step.
- Pasting **raw** MCP payloads into long-lived chat context. Always run through **purification** (see `tools/intake/intakePurify.js` and loader skills under `.cursor/skills/*-loader/`).

## Version pinning

1. After the first stable team run, **pin** MCP server versions in team docs or lockfile (record npm package version or Cursor MCP server label — whatever your org uses).
2. Record the pinned version in the **intake handoff** or planner brief under `mcp_versions_observed` when debugging regressions.
3. Prefer **named tags** over floating `@latest` for `@playwright/mcp` and similar.

## Related repo files

- Intake slash commands: `.cursor/commands/intake.md`, `from-jira.md`, etc.
- Loader skills: `.cursor/skills/intake-loader/SKILL.md`, `jira-context-loader/SKILL.md`, etc.
- Purification helpers: `tools/intake/intakePurify.js`
