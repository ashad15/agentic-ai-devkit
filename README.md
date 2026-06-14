# ai-devkit

Portable **Cursor agent workflow** for infeedo-style apps: `.cursor` (agents, commands, skills, rules), `docs/workflow`, **`tools/graphify`** + committed **`docs/graph/`** (schemas, `index.json`, `graphInfo.md`), `tools/intake`, `tools/agent-guardrails`.

Install syncs `tools/graphify` and `docs/graph/` into the **consumer repo root** (same layout as a first-party app), so `lib.js` resolves `ROOT` to that app. After install, run **`yarn graphify`** once to regenerate `docs/graph/` for that repo’s `src/` (JSONL bodies stay gitignored per your consumer `.gitignore`). Per-path behavior: kit files **add** when missing, **replace** when the same path already exists; consumer-only files at other paths are left untouched.

## Const + AGENTS (A3)

- **`const/learnings-config.json`** — fixed **`generalLearning`** path (kit-wide).
- **`const/kit-const.json`** — per-repo profiles (`dashboard`, `adminPanel`, `chat`): **paths**, **stackSummary**, **repoLearning**.
- **`ai-devkit install --repo <name>`** — syncs kit trees (add or replace per path), writes **`.cursor/kit-profile.json`** (paths, stack, learnings). § DYNAMIC PATHS in **`AGENTS.md`** is the single read-once contract.
- Interactive install prompts: `Repo profile? (adminPanel, chat, dashboard):` when TTY and no `--repo` / `AI_DEVKIT_REPO`.
- Tools (graphify, guardrails, pr-review scan) read **`.cursor/kit-profile.json`** — no hardcoded `src/...` in kit code.

## Install into a consumer repo

From the consumer repository root (after `git submodule add … ./ai-devkit` or with a sibling checkout):

```bash
# Default: kit at ./ai-devkit
node ./ai-devkit/scripts/install.mjs .

# Or sibling folder before submodule exists:
AI_DEVKIT_ROOT=/path/to/ai-devkit node /path/to/ai-devkit/scripts/install.mjs /path/to/consumer
```

This syncs kit trees into the consumer (`.cursor`, `docs/workflow`, `docs/graph`, `tools/intake`, `tools/agent-guardrails`, `tools/graphify`, `tools/kit`, `const`): each kit file **adds** when missing at that path or **replaces** when it already exists (logged per file). Consumer-only files at other paths are untouched. Also merges **`scripts/package-merge.json`** into `package.json` (graphify + guardrails scripts only — **not** `ai-devkit:install`), removes a legacy **`ai-devkit:install`** script if present, writes **`.cursor/kit-profile.json`**, syncs **`AGENTS.md`** from the kit (§ DYNAMIC PATHS is the read-once contract), ensures workflow artifact dirs have `README.md` stubs when missing, and runs **`yarn graphify`** (or `node tools/graphify/index.js`) when `src/` exists.

## Global CLI (`ai-devkit`)

Version is **`package.json` → `version`** (semver). Bump it when you cut a release; tag the same commit in git if you install via `git+ssh` with a tag.

### Install globally

From a clone of this repo:

```bash
cd /path/to/ai-devkit
npm install -g .
```

Or from Bitbucket (replace workspace and tag/branch):

```bash
npm install -g git+ssh://git@bitbucket.org:YOUR_WORKSPACE/ai-devkit.git#master
```

Update after pulling new kit commits:

```bash
cd /path/to/ai-devkit && git pull && npm install -g .
```

### Integrate into any consumer repo

```bash
cd /path/to/your-consumer-app
ai-devkit install
```

Optional explicit root:

```bash
ai-devkit install /path/to/your-consumer-app
```

This sets **`AI_DEVKIT_ROOT`** to the globally installed package directory and runs **`scripts/install.mjs`** (same behavior as the submodule flow).

```bash
ai-devkit --version
ai-devkit --help
```

## Publish (Bitbucket)

```bash
cd /path/to/ai-devkit
git init
git add -A
git commit -m "Initial ai-devkit"
git remote add origin git@bitbucket.org:YOUR_ORG/ai-devkit.git
git push -u origin master
```

Then in **your consumer app** (e.g. admin-panel-v2):

```bash
git submodule add git@bitbucket.org:YOUR_ORG/ai-devkit.git ai-devkit
node ./ai-devkit/scripts/install.mjs .
```

`install.mjs` syncs kit assets (including **`AGENTS.md`**) into the consumer repo — add when missing, replace when the path exists — and runs a **graph build** at the end (`yarn graphify`), so `docs/graph/` matches that app’s `src/` (schemas ship with the kit; JSONL bodies stay gitignored per consumer `.gitignore`). Use the **`ai-devkit`** global CLI instead if you are not using a submodule.

## OSS Audit Agent (`oss-audit-agent`)

Yarn security audits via CLI and [MCP](https://modelcontextprotocol.io/) for Cursor: scan, remediate (upgrades + `resolutions`), verify. The MCP server is a **minimal stdio JSON-RPC** implementation with **zero npm dependencies**.

```bash
cd ai-devkit && npm install
oss-audit-agent --path /path/to/yarn-app          # scan → fix → verify
oss-audit-agent scan --path /path/to/yarn-app     # scan only
oss-audit-agent mcp                               # stdio MCP server
```

| MCP tool | Description |
|----------|-------------|
| `run_oss_audit` | `yarn audit --json` summary for current workspace |
| `remediate_oss_vulnerabilities` | Scan → fix → verify (`dry_run` optional) |

**Team setup (MCP in `~/.cursor/mcp.json`):** [docs/TEAM_SETUP.md](docs/TEAM_SETUP.md)

## PR Review Agent (`pr-review-agent`)

Diff context and policy scans for frontend PRs (`pr-review.md`, `pr-review-diff.md` in the target repo). Minimal stdio MCP, zero npm dependencies.

```bash
node ./bin/pr-review-agent.js -p /path/to/actionable-dashboard
node ./bin/pr-review-agent.js scan -p /path/to/app -f markdown
node ./bin/pr-review-agent.js mcp
```

| MCP tool | Description |
|----------|-------------|
| `write_pr_review_task_file` | Scan + write `-tasks.json` / `-tasks.md` with issues — start here |
| `get_pr_review_context` | Stat, diff, scan, rules, tasks (`write_tasks: true` to persist) |
| `scan_pr_diff_antipatterns` | Static policy scan on added `+` lines |
| `get_pr_review_rules` | Full team rule files (project or bundled fallback) |

**Setup:** [docs/PR_REVIEW_SETUP.md](docs/PR_REVIEW_SETUP.md) · **Cursor rule:** `.cursor/rules/pr-review-agent.md`
