# 1. Agent framework — workflow contracts

a. The **single workflow contract** for agent pipeline work: instruction precedence, scope contracts, fresh-conversation policy, executable guardrails (§3–§6).
b. The `/t` command ([t.md](../../../.cursor/commands/t.md)) is the orchestrator and sits at the top of the precedence stack when invoked.

## 2. Where each rule lives (source of truth)

Every cross-cutting rule has **one** home; everywhere else only points there. Never re-document a rule outside its home.

| Topic | Source of truth |
|-------|-----------------|
| Context bundles, create/sync/resume | [context-bundle.mdc](../../../.cursor/rules/context-bundle.mdc) + [`docs/context/README.md`](../../context/README.md) + [`/from-context`](../../../.cursor/commands/from-context.md) |
| Stage order, gates, STOP conditions, retries, intake order (STEP 0a) | [`.cursor/commands/t.md`](../../../.cursor/commands/t.md) |
| Precedence, scope contract, guardrails, fresh-conversation | **This file** (§3–§6) |
| Plan file shape + review artifacts | [`plan-format.md`](../plan-format.md) |
| Test-case file shape + `sheet_origin` | [`test-case-format.md`](../test-cases/test-case-format.md) |
| Workflow folder layout | [`README.md`](../README.md) |
| Graph usage policy, `query_id` evidence, skip rule, "code is truth" | [`graph-first.mdc`](../../../.cursor/rules/graph-first.mdc) |
| Graph query mechanics | [`graph-query` skill](../../../.cursor/skills/graph-query/SKILL.md) |
| Dynamic paths, graph inventory, MCP setup, intake-skill → artifact map | [`AGENTS.md`](../../../AGENTS.md) |
| Code patterns | [`general-conventions.mdc`](../../../.cursor/rules/general-conventions.mdc) |
| Figma Priority 1 + deep fetch | [`figma-design-spec-loader` skill](../../../.cursor/skills/figma-design-spec-loader/SKILL.md) |
| Sheet tiers, caps, modes, **section-first heading selection** | [`google-sheet-context-loader` skill](../../../.cursor/skills/google-sheet-context-loader/SKILL.md) |
| Read-only intake contract | [`intake-readonly-contract.md`](../intake/intake-readonly-contract.md) |
| Visual parity = logic parity; RS gate (step 6b) | [`planner.md`](../../../.cursor/agents/planner.md) |
| Per-stage behavior + verdict flags | [`.cursor/agents/<role>.md`](../../../.cursor/agents/) |

## 3. Instruction precedence (highest wins)

a. **Slash commands** (`t.md` when `/t` runs) — workflow order, stages, STOP rules, handoff paths, retries.
b. **Agent profiles** (`.cursor/agents/*.md` for the active stage) — role, output flags, MUST / MUST NOT.
c. **Always-on workspace rules** (`.cursor/rules/*.mdc`) — code patterns via `kit-profile/paths/*`.
d. **Skills** (`.cursor/skills/**/SKILL.md` when loaded) — deep guidance; never override a–c.
e. **Repo graph** (`docs/graph/`) — structural truth for *where* code lives; not behavior.
f. **Other docs** — orientation only.

Resolution:

a. On conflict, follow the higher row; still ambiguous → stage output `needs_info` and stop.
b. Behavioral truth = actual source files (graph-first §2).
c. Handoff evidence: graph citation or `graphify_skip_reason` (graph-first §5), machine-checked by `yarn agent:guardrails:validate-handoff`.

## 4. Scope contract (orchestrator)

a. Each stage handoff must list `files_to_modify` + `forbidden_actions` (`schemas/stage-handoff.schema.json`). Optional `scope_contract` adds `forbidden_prefixes` + `allowed_write_roots`, enforced by the guardrail script for implementer / testCaseWriter handoffs.
b. Treat as deny / non-compliant:
   i. Edits outside `files_to_modify` without an updated planner-approved scope.
   ii. Overlapping contradictory writes to the same file from parallel steps without a merge plan.
   iii. `kit-profile/paths/reusableSnippets` paths in the edit set without human approval in handoff `assumptions` (planner RS gate, step 6b).
c. Out-of-scope edits are never valid pipeline output — return **Workflow Non-Compliance** per `t.md`.

## 5. Fresh-conversation policy

a. Start a new chat when:
   i. Task class changes (bugfix → refactor, plan-only → implement).
   ii. Thread is huge or earlier decisions are lost — carry a short planner brief + handoff JSON only.
   iii. A pipeline failed/aborted — carry only the latest handoff JSON + plan summary.
   iv. More than two full `/t` retry loops without resolution — summarize into schema-valid handoff JSON and restart.
b. Soft threshold: ~100k thread tokens = yellow flag — summarize state or open a new chat with a carry-in block (task id, plan link, last handoff path).
c. **Preferred carry-in for a new chat:** run **`/from-context <id>`** then describe the task (e.g. fix validation on save). List ids with `yarn context:list`. Legacy carry-in still works:
   i. `task_id` + current `stage_id` + last handoff path.
   ii. One paragraph: where we are + blockers.
d. Never paste `nodes.jsonl` / `edges.jsonl` or graph dumps — query and cite `query_id` instead.
e. Guides humans and agents; resume via `/from-context` is defined in [from-context.md](../../../.cursor/commands/from-context.md).

## 6. Executable guardrails

a. Handoffs are validated by `tools/agent-guardrails/validate-handoff.js` (full check list: `tools/agent-guardrails/README.md` — secrets, schema shape, `evidence_refs`, graph-or-skip, drift, scope vs `files_to_modify`).
b. Commands:
   i. Smoke: `yarn agent:guardrails`.
   ii. Per stage (required after each handoff): `yarn agent:guardrails:validate-handoff docs/workflow/handoffs/<task_id>-<stage_id>.json`.
   iii. Trend report: `yarn agent:guardrails:consistency-report`.

## 7. Related paths

a. `docs/workflow/schemas/stage-handoff.schema.json` — handoff contract; smoke fixture: `tools/agent-guardrails/fixtures/stage-handoff.smoke.json`.
b. `docs/workflow/handoffs/<task_id>-<stage_id>.json` — per-stage outputs from `/t`.
c. `docs/workflow/test-cases/<task_id>-test-case.json` — per-build validation checklist.
d. `docs/workflow/intake/<task_id>-{figma,sheet}-intake.json` — purified intake artifacts.
e. Intake commands + loader skills map: [`AGENTS.md`](../../../AGENTS.md) §4.
