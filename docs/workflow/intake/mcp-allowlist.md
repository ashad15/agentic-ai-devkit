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
| **Google Sheets MCP** (`@xmqywxkris/google-sheets-mcp`) | Test matrices, scope trackers, bug sheets; test-result write-back | **Read + human-gated write** | Reads are autonomous. Writes run **only** after orchestrator STEP 5 AskQuestion **Update Google Sheet** (see `t.md` §14b). Service account JSON at `~/.cursor/secrets/google-sheets-sa.json` (local, not in repo); setup: [.cursor/secrets/README.md](../../../.cursor/secrets/README.md), [AGENTS.md](../../../AGENTS.md), [google-sheet-writeback skill](../../../.cursor/skills/google-sheet-writeback/SKILL.md). |
| **`oss-audit-agent`** (kit CLI) | Yarn audit scan + optional remediation | **Read + write** (consumer deps) | `run_oss_audit` read-only; `remediate_oss_vulnerabilities` mutates — `dry_run` first. Setup: [docs/TEAM_SETUP.md](../../TEAM_SETUP.md). |
| **`pr-review`** (kit CLI) | Git diff vs master, policy scan, review rules | **Read-only** (human writes `.cursor/reviews/*`) | Pass `project_root` to the consumer repo. Setup: [docs/PR_REVIEW_SETUP.md](../../PR_REVIEW_SETUP.md). |

## 3. Not used (team policy)

a. **Bitbucket Cloud MCP** — never fetch PRs, diffs, or pipeline logs via Bitbucket MCP; Jira-linked Bitbucket PR URLs go under `links` / `unfollowed_links` only.

## 4. Denylist (agents must not)

a. Use any MCP tool whose primary effect is create / update / delete on Jira, Notion, Figma, Google Sheets, or production systems without an explicit human step.
b. Paste raw MCP payloads into long-lived chat — always purify first (`tools/intake/intakePurify.js`, `.cursor/skills/*-loader/`).

## 5. Human-gated write protocol (Google Sheets) — P1 AskQuestion gate

a. Agents may call Google Sheets **read** tools freely (purify output before storing — §4.b).
b. Agents must **never** call a Sheets **write** tool autonomously. The only sanctioned write path:
 i. Validator updates `docs/workflow/test-cases/<task_id>-test-case.json` (terminal `st`; **`ev` on every terminal status** when write-back eligible; **`remark` required on Partially Passed**).
 ii. `yarn sheet:writeback:plan --task-id <task_id>` emits `docs/workflow/writeback/<task_id>-sheet-writeback.plan.json` (no network writes). Regenerate after validator updates statuses.
 iii. **Orchestrator STEP 5 (`t.md` §14b) — mandatory `AskQuestion`:** **Update Google Sheet** / **Skip sheet update**. **Only when** `sheet_origin.writeback_eligible === true` (acceptance test-case matrix on the linked sheet — not context-only sheets). Never skip when eligible; never show when not eligible; never replace with chat-only “approve token” text.
 iv. If **Update Google Sheet** and Partially Passed cases exist → second AskQuestion: **Confirm remarks** / **Edit remarks** / **Cancel write-back** before MCP writes.
 v. Only then apply listed range updates / appends via Sheets MCP per [google-sheet-writeback skill](../../../.cursor/skills/google-sheet-writeback/SKILL.md) §4e. FE status column + remark column (all terminal statuses — `remark || ev`; never BE/UAT). **Acceptance:** `write_range` per plan `updates[].range` and `updates[].remark_range` when present, only after live row verify (`t.md` §14b-b3). **Engineering:** resolve tab name via `list_sheets` / `sheet_origin.engineering_tab`; use explicit `write_range` with A-column anchors (e.g. `'Engineering TCs (optional)'!A{row}:G{row}`). **Forbidden:** tab-only `append_rows` — Sheets may continue from the rightmost used cell and corrupt columns.
c. **Skip sheet update**, remark cancel, or `partial_remark_required` on plan → **read-only**; do not write.
d. Retry-to-implementer happens only on a `Failed` FE case — not on `NA` / `Unable To Test` / `Partially Passed` / BE-only.

## 6. Version pinning

a. After the first stable team run, pin MCP server versions in team docs or lockfile.
b. Record the pinned version under `mcp_versions_observed` in the intake handoff or planner brief when debugging regressions.
c. Prefer named tags over floating `@latest`.
