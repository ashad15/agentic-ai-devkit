# Agent framework — workflow contracts

This file is the **single workflow contract** for agent pipeline work. It defines **instruction precedence**, **scope contracts**, **fresh-conversation policy**, and **executable guardrails**.

The **`/t`** slash command (`.cursor/commands/t.md`) is the **orchestrator** for the full staged pipeline and must enforce stage order, gates, and handoff artifacts. When you run **`/t`**, that command sits at the **top** of the precedence stack below. **STEP 0a-F** of `/t` runs **Figma Priority 1** deep intake (see [figma-design-spec-loader](../../.cursor/skills/figma-design-spec-loader/SKILL.md)) before other product intake when any Figma URL exists; **STEP 0a-S** runs **Google Sheets** tier-capped intake when any sheet URL exists (see [google-sheet-context-loader](../../.cursor/skills/google-sheet-context-loader/SKILL.md)); **STEP 0a** may **auto-run depth-1 intake** for Jira/Notion/Figma/Sheet URLs (see `t.md`); graph evidence rules in STEP 0b are unchanged.

---

## 1. Instruction precedence (highest wins)

When slash commands, agent profiles, rules, skills, graph output, and docs disagree, resolve in this **strict order**:

| # | Source | Role |
|---|--------|------|
| **1** | **Slash commands** — e.g. `.cursor/commands/t.md` when the user runs `/t …` | Workflow order, mandatory stages, STOP rules, handoff paths, retry limits. |
| **2** | **Agent profiles** — `.cursor/agents/*.md` for the active stage | Stage role, output flags, and per-stage MUST / MUST NOT. |
| **3** | **Always-on workspace rules** — `.cursor/rules/*.mdc` (e.g. `general-conventions.mdc`) | Repo-wide code and product conventions. Path keys and stack one-liners live in **`AGENTS.md`** between `<!-- AI_DEVKIT_PATHS_BEGIN -->` / `<!-- AI_DEVKIT_PATHS_END -->` (from `ai-devkit/const/kit-const.json` via `yarn ai-devkit:install`); do not duplicate that block in agent profiles. |
| **4** | **Skills** — `.cursor/skills/**/SKILL.md` when loaded for the task | Optional deep guidance; **never** override 1–3. |
| **5** | **Repo graph (graphify)** — `docs/graph/`, `yarn graphify:query` | Structural truth for *where* code lives, imports, routes, redux flow; **not** a substitute for reading source for *behavior*. |
| **6** | **Other docs** — playbooks, `docs/workflow/*` beyond this file | Lowest; orientation and process detail only. |

**On conflict:** follow the **higher** row. If still ambiguous, stage output must be **`needs_info`** and stop.

**Source of behavioral truth:** always the **actual source files** after graphify has oriented you. If the graph disagrees with the repo, **trust the source** and re-run `yarn graphify` (see `AGENTS.md`).

**Evidence in handoffs:** cite graph work (`kind: graph_query` and/or `ref` / `graph_query_id` matching the printed query id), or set **`graphify_skip_reason`** when graphify was intentionally skipped per `AGENTS.md` / `graph-first.mdc`. Machine check: `yarn agent:guardrails:validate-handoff` on the stage handoff JSON.

---

## 2. Scope contract (orchestrator)

Each stage handoff **must** list **`files_to_modify`** and **`forbidden_actions`** (see `docs/workflow/stage-handoff.schema.json`). Optional **`scope_contract`** may include **`forbidden_prefixes`** and **`allowed_write_roots`**; the guardrail script enforces those for implementer / testCaseWriter handoffs against **`files_to_modify`**.

**Treat as deny / non-compliant** when:

- An implementer (or tool run) proposes edits **outside** `files_to_modify` without an updated planner-approved scope.
- **Overlapping contradictory writes** to the same file from parallel steps without a merge plan (serialize or split).
- **`src/reusable-snippets/`** appears in the edit set unless the task explicitly allows it **and** human approval is recorded in the handoff **`assumptions`** (human-gated area per project rules).

The orchestrator must **not** treat out-of-scope edits as valid pipeline output; return **Workflow Non-Compliance** per `t.md`.

---

## 3. Fresh-conversation policy

Long threads accumulate **stale assumptions**, wrong file lists, and token noise. Apply this policy to **agent pipeline** work (`/t` and related).

### When to start a new chat

- **Task class change** — e.g. you finished a bugfix and start a refactor; or you switch from “plan only” to “implement”.
- **Large context** — the thread is huge, many files were pasted, or the model has clearly lost track of earlier decisions — prefer a clean thread with a short planner brief + handoff JSON only.
- **After a failed / aborted pipeline** — especially if validation failed or **Workflow Non-Compliance** was returned; carry forward only the **latest** handoff JSON + plan summary.
- **Soft guideline:** if the conversation has gone through **more than two full** `/t` retry loops without resolution, summarize into JSON matching `docs/workflow/stage-handoff.schema.json` (see `docs/workflow/stage-handoff.example.json`) and open a new chat with those artifacts attached.

### Soft token threshold (guidance)

Treat **~100k tokens** in the thread as a **yellow flag**: summarize state in a new message, or start a new chat with a short **carry-in** block (task id, plan link, last handoff path).

### What to paste into a new chat

1. **`task_id`** and current **`stage_id`**
2. Last **schema-valid** handoff JSON path or inline JSON
3. One paragraph: **where we are** + blockers

### What not to do

Do **not** paste entire **`nodes.jsonl`** / **`edges.jsonl`** or large graph dumps — use `yarn graphify:query` and cite **`query_id`** in evidence instead.

This policy is for humans and agents; it is **not** auto-enforced in CI.

---

## 4. Executable guardrails

Handoffs are validated by **`tools/agent-guardrails/validate-handoff.js`**. See **`tools/agent-guardrails/README.md`** for the full list of checks (secrets, schema shape + unknown-field rejection, `evidence_refs` shape, graph-or-skip, drift checks, scope vs `files_to_modify`, and selected per-file rules on existing paths).

**Smoke** (validates the committed example handoff):

```bash
yarn agent:guardrails
```

**Per stage** (required path — what each pipeline stage uses after writing its handoff):

```bash
yarn agent:guardrails:validate-handoff docs/workflow/handoffs/<task_id>-<stage_id>.json
```

Example path for local checks:

```bash
yarn agent:guardrails:validate-handoff docs/workflow/stage-handoff.example.json
```

Consistency trend report (pass/fail + top errors):

```bash
yarn agent:guardrails:consistency-report
```

---

## Related paths

| Artifact | Purpose |
|----------|---------|
| `docs/workflow/stage-handoff.schema.json` | JSON shape contract for handoffs |
| `docs/workflow/stage-handoff.example.json` | Example handoff for smoke + copy-paste |
| `docs/workflow/handoffs/<task_id>-<stage_id>.json` | Per-stage outputs from `/t` pipeline |
| `docs/workflow/mcp-allowlist.md` | Allowed MCP servers + read-only defaults + pinning policy |
| `docs/workflow/intake-readonly-contract.md` | Intake command read-only rules + planner brief shape |
| `docs/workflow/plan-format.md` | Interactive `.plan.md` shape (decisions, todos, Continue / Build gate) |
| `docs/workflow/intake-cross-platform-resolver.md` | Jira-centric link resolution algorithm |
| `tools/intake/README.md` | Intake (`intakePurify.js`, `/intake` notes) |
| `.cursor/commands/intake.md` | Depth-1 URL intake (`/intake`) |
| `.cursor/commands/from-jira.md` (and sibling intake commands) | Read-only intake slash-command contracts |
| `.cursor/skills/intake-loader/SKILL.md` | Depth-1 Jira/Notion/Figma/Sheet crawl playbook |
| `.cursor/skills/figma-design-spec-loader/SKILL.md` | **Priority 1** deep Figma fetch; authoritative for UI when linked |
| `.cursor/skills/google-sheet-context-loader/SKILL.md` | Tier-capped sheet intake (P1 test cases → P4 bug status) |
| `.cursor/skills/jira-context-loader/SKILL.md` (and sibling `*-loader` skills) | Purified MCP loader playbooks |
| `.cursor/commands/t.md` | Orchestrated workflow (`/t`); STEP 0a-F/0a-S/0a auto-intake, STEP 0b graphify |
