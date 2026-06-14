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
| **Framelink Figma MCP** (`figma-developer-mcp`) | File/frame URLs, tokens, layout context | **Read-only** | Setup: [AGENTS.md](../../../AGENTS.md); pin version. |
| Notion MCP | Scope, RFCs, API contracts | **Read-only** | Page writes disabled. |
| **Google Sheets MCP** (`@xmqywxkris/google-sheets-mcp`) | Test matrices, scope trackers, bug sheets; test-result write-back | **Read + human-gated write** | Reads (`gs_read_values`/`read_range`/`search_sheets`) are autonomous. Writes (`gs_write_values`/`write_range`/`append_rows`/`clear_range`/`format_cells`) run **only** after a human approves a `docs/workflow/writeback/<task_id>-sheet-writeback.plan.json` `approval_token`. Service account JSON at `~/.cursor/secrets/google-sheets-sa.json` (local, not in repo); setup: [.cursor/secrets/README.md](../../../.cursor/secrets/README.md), [AGENTS.md](../../../AGENTS.md), [google-sheet-writeback skill](../../../.cursor/skills/google-sheet-writeback/SKILL.md). |
| **`oss-audit-agent`** (kit CLI) | Yarn audit scan + optional remediation | **Read + write** (consumer deps) | `run_oss_audit` read-only; `remediate_oss_vulnerabilities` mutates — `dry_run` first. Setup: [docs/TEAM_SETUP.md](../../TEAM_SETUP.md). |
| **`pr-review`** (kit CLI) | Git diff vs master, policy scan, review rules | **Read-only** (human writes `.cursor/reviews/*`) | Pass `project_root` to the consumer repo. Setup: [docs/PR_REVIEW_SETUP.md](../../PR_REVIEW_SETUP.md). |

## 3. Not used (team policy)

a. **Bitbucket Cloud MCP** — never fetch PRs, diffs, or pipeline logs via Bitbucket MCP; Jira-linked Bitbucket PR URLs go under `links` / `unfollowed_links` only.

## 4. Denylist (agents must not)

a. Use any MCP tool whose primary effect is create / update / delete on Jira, Notion, Figma, Google Sheets, or production systems without an explicit human step.
b. Paste raw MCP payloads into long-lived chat — always purify first (`tools/intake/intakePurify.js`, `.cursor/skills/*-loader/`).

## 5. Human-gated write protocol (Google Sheets)

a. Agents may call Google Sheets **read** tools freely (purify output before storing — §4.b).
b. Agents must **never** call a Sheets **write** tool autonomously. The only sanctioned write path:
 i. Validator produces `docs/workflow/test-cases/<task_id>-test-case.json` with per-case `st` + `src` + `sheet_origin`.
 ii. `node tools/intake/sheetWriteback.js --plan --task-id <task_id>` emits `docs/workflow/writeback/<task_id>-sheet-writeback.plan.json` (status `PENDING_HUMAN_APPROVAL` + `approval_token`). This step performs **no** network writes.
 iii. The agent surfaces the plan (counts + token); a human reviews and **explicitly approves the `approval_token` in chat**.
 iv. Only then the agent applies the listed range updates / appends via the Sheets MCP write tools. Writes touch the **FE status column only** (never BE/UAT); engineering cases append to the Engineering TCs tab (created if absent) under a section divider, deduped. Dropdown values are read off the live sheet (fallback `recommended_dropdown_values`).
c. No token, no human approval, or token mismatch → treat as **read-only**; do not write.
d. Retry-to-implementer happens only on a `Failed` FE case — not on `NA` / `Unable To Test` / `Partially Passed` / BE-only.

## 6. Version pinning

a. After the first stable team run, pin MCP server versions in team docs or lockfile.
b. Record the pinned version under `mcp_versions_observed` in the intake handoff or planner brief when debugging regressions.
c. Prefer named tags over floating `@latest`.
