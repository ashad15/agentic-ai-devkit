# 1. MCP allowlist and version pinning

Policy source for which MCP servers agents may use, and how (**read-only by default**).

## 2. Allowed servers (inventory)

| Server / capability | Purpose | Default mode | Notes |
|---------------------|---------|--------------|-------|
| Cursor native Browser | Visual debug, console, network | Read + interact (app only) | No writes to Jira/Notion/Figma. |
| `@playwright/mcp` | E2E / a11y snapshots, automation | Read + interact (app only) | Prefer for repeatable flows. |
| `chrome-devtools-mcp` | Deep perf / network / console | Read + interact (app only) | Use selectively (heavier). |
| Sentry MCP | Prod issue triage | **Read-only** | OAuth: `https://mcp.sentry.dev/mcp` |
| Datadog MCP | Logs / APM / metrics | **Read-only** | Optional by org. |
| Atlassian Rovo MCP | Jira + Confluence context | **Read-only** | No transitions, comments, edits. |
| **Framelink Figma MCP** (`figma-developer-mcp`) | File/frame URLs, tokens, layout context | **Read-only** | Setup: [AGENTS.md](../../AGENTS.md); pin version. |
| Notion MCP | Scope, RFCs, API contracts | **Read-only** | Page writes disabled. |
| **Google Sheets MCP** | Test matrices, scope trackers, bug sheets | **Read-only** | Scope `spreadsheets.readonly`; setup + fallback CLI: [AGENTS.md](../../AGENTS.md). |
| **`oss-audit-agent`** (kit CLI) | Yarn audit scan + optional remediation | **Read + write** (consumer deps) | `run_oss_audit` read-only; `remediate_oss_vulnerabilities` mutates — `dry_run` first. Setup: [docs/TEAM_SETUP.md](../TEAM_SETUP.md). |
| **`pr-review`** (kit CLI) | Git diff vs master, policy scan, review rules | **Read-only** (human writes `.cursor/reviews/*`) | Pass `project_root` to the consumer repo. Setup: [docs/PR_REVIEW_SETUP.md](../PR_REVIEW_SETUP.md). |

## 3. Not used (team policy)

a. **Bitbucket Cloud MCP** — never fetch PRs, diffs, or pipeline logs via Bitbucket MCP; Jira-linked Bitbucket PR URLs go under `links` / `unfollowed_links` only.

## 4. Denylist (agents must not)

a. Use any MCP tool whose primary effect is create / update / delete on Jira, Notion, Figma, Google Sheets, or production systems without an explicit human step.
b. Paste raw MCP payloads into long-lived chat — always purify first (`tools/intake/intakePurify.js`, `.cursor/skills/*-loader/`).

## 5. Version pinning

a. After the first stable team run, pin MCP server versions in team docs or lockfile.
b. Record the pinned version under `mcp_versions_observed` in the intake handoff or planner brief when debugging regressions.
c. Prefer named tags over floating `@latest`.
