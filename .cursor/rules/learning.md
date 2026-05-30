---
description: Living log of AI workflow issues and fixes — read before /t, intake, MCP agents, and kit install
alwaysApply: false
---

# AI workflow learnings

Team-maintained record of problems that showed up while running Cursor agents, MCP tools, intake, and `ai-devkit` install. **Read this file before starting multi-step agent work** so the same mistakes are not repeated.

**Path:** `.cursor/rules/learning.md` (synced with kit via `agentic-kit install`).

---

## How to add an entry

When something goes wrong in a real run (failed handoff, wrong MCP tool, stale kit, intake gap, etc.):

1. Add a new `###` section under **Learnings** (newest first).
2. Use the template below — keep it short and actionable.
3. If the fix belongs in code or docs, link the PR/commit in **Follow-up**.
4. Open a PR or commit with the learning so the whole team gets it on the next `git pull` / `agentic-kit install`.

### Entry template

```markdown
### YYYY-MM-DD — Short title

**Context:** What workflow (e.g. `/t`, `/intake`, pr-review MCP, graphify, install).

**What happened:** One or two sentences — symptom, not a long story.

**Do instead:** Concrete steps agents and humans should take next time.

**Applies to:** planner | implementer | validator | reviewer | intake | MCP | install | all

**Follow-up:** Optional link to rule, skill, doc, or code change.
```

---

## Learnings

<!-- Add new entries below this line (newest first). -->

### 2026-05-30 — `/t` planner dumped a wall-of-text “approved” plan

**Context:** `/t` on a consumer repo (e.g. PMB-3040) — planner stage.

**What happened:** Agent pasted a long monolithic plan in chat with `PLAN_APPROVED: true` at the top, no decision forks, no `.plan.md` file, and no Continue/Build gate — felt like Plan Mode but without questions or a reviewable file.

**Do instead:** Follow [docs/workflow/plan-format.md](../../docs/workflow/plan-format.md): write `docs/workflow/plans/<task_id>.plan.md` with YAML (`decisions`, `todos`, `planner_ready`, `human_approved: false`). Put **Decisions** first when trade-offs exist; use **AskQuestion** for ≤3 blocking forks. Chat output = path + short summary only. Human approves via **Continue** (Build or `Approve`). Do not use body `PLAN_APPROVED` — use frontmatter `planner_ready`.

**Applies to:** planner | all

**Follow-up:** `docs/workflow/plans/_TEMPLATE.plan.md`, `.cursor/agents/planner.md`, `.cursor/commands/t.md` STEP 1 / 1.5

---

### 2026-05-24 — MCP tools looked outdated after kit update

**Context:** `pr-review-agent` / `oss-audit-agent` after moving to `ai-devkit`.

**What happened:** New MCP tools (e.g. `write_pr_review_task_file`) did not appear in Cursor; `~/.cursor/mcp.json` had empty `mcpServers` or still pointed at an old Python/uv path.

**Do instead:** Configure MCP in `~/.cursor/mcp.json` (global CLI: `"command": "pr-review-agent", "args": ["mcp"]`). After `git pull`, run `npm install -g .` in the kit repo if using global bins, then **restart Cursor** or reload the server in Settings → MCP. Verify with `pr-review-agent --help` and the tool list in MCP settings.

**Applies to:** MCP | install | all

**Follow-up:** [docs/PR_REVIEW_SETUP.md](../../docs/PR_REVIEW_SETUP.md)

---

### 2026-05-24 — Planner handoff rejected without graph evidence

**Context:** `/t` pipeline — planner stage.

**What happened:** Validator rejected handoff with `needs_info` because `evidence_refs` had no `graph_query` / `query_id` after structural planning used only `Grep`/`Read`.

**Do instead:** For impact, routes, redux, API callers, or feature scope, run `yarn graphify:query` first (see `graph-first` rule). Paste the printed `query_id` into `evidence_refs` as `{ "kind": "graph_query", "ref": "q:..." }`. Regenerate graph if `docs/graph/index.json` is older than 24h.

**Applies to:** planner | validator | all

**Follow-up:** [.cursor/rules/graph-first.mdc](graph-first.mdc), [.cursor/skills/graph-query/SKILL.md](../skills/graph-query/SKILL.md)

---

### 2026-05-24 — Shallow Figma fetch for UI work

**Context:** `/t`, `/intake`, Jira tickets with Figma links.

**What happened:** Agent fetched only the root Figma node; layout/spec gaps caused wrong UI implementation.

**Do instead:** Run **figma-design-spec-loader** deep fetch for every in-scope section/frame before planning. Set `figma_deep_fetch_complete: true` in intake output. Reuse `/intake` in the same thread only when the root URL matches and deep fetch already completed.

**Applies to:** intake | planner | implementer | all

**Follow-up:** [.cursor/skills/figma-design-spec-loader/SKILL.md](../skills/figma-design-spec-loader/SKILL.md), [AGENTS.md](../../AGENTS.md) (READ-ONLY INTAKE)

---
