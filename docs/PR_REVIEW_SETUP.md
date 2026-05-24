# PR Review Agent — Setup

Automated diff context and policy scans for **actionable-dashboard** PRs, aligned with:

- `.cursor/rules/pr-review.md` — checklist, region-aware API/design-system policies, review output format
- `.cursor/rules/pr-review-diff.md` — diff-only workflow vs `master`

The agent **prepares** diff + scans; Cursor Agent writes the human review using those rules.

**Zero npm dependencies** — Node 18+ CLI and minimal stdio MCP (same pattern as `oss-audit-agent`).

## CLI

Point `-p` at the **actionable-dashboard** repo (or any clone with the same `.cursor/rules/` files):

```bash
# Full context (stat, scan, slug, rules paths) — default command
node ./bin/pr-review-agent.js -p /path/to/actionable-dashboard

# Diff stat only
node ./bin/pr-review-agent.js stat -p /path/to/actionable-dashboard

# Unified diff vs origin/master...HEAD
node ./bin/pr-review-agent.js diff -p /path/to/actionable-dashboard

# Automated policy scan (markdown)
node ./bin/pr-review-agent.js scan -p /path/to/actionable-dashboard -f markdown

# Task file with issues found (JSON + markdown checklist)
node ./bin/pr-review-agent.js review -p /path/to/actionable-dashboard
node ./bin/pr-review-agent.js tasks -p /path/to/actionable-dashboard
node ./bin/pr-review-agent.js scan -p /path/to/app --write-tasks

# PR number for artifact slug
node ./bin/pr-review-agent.js context -p /path/to/actionable-dashboard --pr 3004 --write-tasks

# Retrospective merged branch
node ./bin/pr-review-agent.js context -p /path/to/actionable-dashboard --merge-sha 7145b76089
```

After `npm install -g .` in this repo:

```bash
pr-review-agent -p /path/to/actionable-dashboard
```

## Cursor MCP

After `npm install -g .` in this repo, add to `~/.cursor/mcp.json` (global CLI — updates on `git pull` + `npm install -g .`):

```json
{
  "mcpServers": {
    "pr-review": {
      "command": "pr-review-agent",
      "args": ["mcp"]
    }
  }
}
```

Or pin the clone path (no global install):

```json
{
  "mcpServers": {
    "pr-review": {
      "command": "node",
      "args": [
        "/Users/YOUR_USERNAME/Documents/Code/ai-devkit/bin/pr-review-agent.js",
        "mcp"
      ]
    }
  }
}
```

**Restart Cursor** (or Settings → MCP → reload **pr-review**). Enable **pr-review** in Settings → MCP.

### Verify you have the latest tools

You should see **9 tools**, including **`write_pr_review_task_file`**. Quick check:

```bash
printf '%s\n' \
  '{"jsonrpc":"2.0","id":1,"method":"initialize","params":{"protocolVersion":"2024-11-05","capabilities":{},"clientInfo":{"name":"t","version":"1"}}}' \
  '{"jsonrpc":"2.0","method":"notifications/initialized"}' \
  '{"jsonrpc":"2.0","id":2,"method":"tools/list"}' \
  | pr-review-agent mcp | tail -1 | node -e "const j=JSON.parse(require('fs').readFileSync(0,'utf8').trim()); console.log('server', j.result?.serverInfo); console.log('tools', j.result?.tools?.map(t=>t.name).join(', '));"
```

If `write_pr_review_task_file` is missing, Cursor is still on an old MCP entry (Python `uv run`, wrong path, or empty `mcpServers`).

## Cursor rule

Enable when reviewing PRs: `.cursor/rules/pr-review-agent.md` (in **agentic-kit**).

Copy into actionable-dashboard if reviewers work only in that repo:

```bash
cp /path/to/agentic-kit/.cursor/rules/pr-review-agent.md \
   /path/to/actionable-dashboard/.cursor/rules/
```

Team rules (`pr-review.md`, `pr-review-diff.md`) should stay in actionable-dashboard `.cursor/rules/` — the agent reads them from the **project_root** you pass.

## Typical Agent prompt

In actionable-dashboard (or with `project_root` set):

> Review this PR vs master using the PR review agent. Write the full review to `.cursor/reviews/<slug>-review.md` per pr-review.md.

Steps the agent should follow:

1. `write_pr_review_task_file` (or `review` / `tasks` CLI) — scans diff **per pr-review.md**, writes `.cursor/reviews/<slug>-tasks.json` and `-tasks.md`
2. Confirm/dismiss tasks in diff hunks; complete checklist items
3. Write review artifact to `.cursor/reviews/<slug>-review.md` per pr-review.md output format
4. Post tasks + review paths in chat

### Task file format

| File | Purpose |
|------|---------|
| `.cursor/reviews/<slug>-tasks.json` | Machine-readable issues (`schema_version: "2"`, `rules_basis`, `issues[]`) |
| `.cursor/reviews/<slug>-tasks.md` | Human checklist with author action boxes |

Issue sources:

| `source` | Meaning |
|----------|---------|
| `automated_scan` | Regex policy hit on added lines — `needs_verification` |
| `pr_review_checklist` | pr-review.md category checklist triggered by diff shape |
| `high_risk_path` | Shared/sensitive file touched — manual blast-radius review |

## What automation covers (pr-review.md)

| Area | Examples |
|------|----------|
| **Bugs & breaking changes** | `config.url`, `baseURL`, raw `axios`, `/v1|v2|v3` paths, region-before-API checklist |
| **Stability** | Redux mutation patterns; stability checklist on component changes |
| **Risk** | Build/deploy checklist; reusable-snippets bump; permissions/routes checklist |
| **Correctness** | Possible secrets in diff |
| **Design system** | Version bump + call-site checklist |

Agent still completes diff-only manual review for items automation cannot prove (permissions wiring, design-system grep count, etc.).

## Prerequisites

- Git repo with `master` on `origin` (or local `master`)
- `git fetch origin master` before review
- Optional: `gh` CLI if user gives a PR number (`gh pr diff N`)

## Bundled rules fallback

If `project_root` has no `.cursor/rules/pr-review*.md`, the server uses copies in `agents/pr-review-agent/bundled_rules/`.

## Layout

```text
agentic-kit/
├── agents/pr-review-agent/
│   ├── bundled_rules/     # fallback pr-review*.md
│   ├── cli.js
│   ├── context.js
│   ├── diff.js
│   ├── mcp-server.js
│   ├── pr-review-scan.js  # pr-review.md scan engine
│   ├── project.js
│   ├── review.js          # scan → task file pipeline
│   ├── scans.js           # re-exports pr-review-scan
│   └── tasks.js
├── agents/lib/minimal-mcp.js
├── bin/pr-review-agent.js
└── docs/PR_REVIEW_SETUP.md
```
