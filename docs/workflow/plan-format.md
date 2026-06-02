# Interactive plan format (`/t` STEP 1)

Plans for the agent pipeline use **Cursor Plan Mode conventions**: a workspace `.plan.md` file with YAML frontmatter, **open decisions at the top**, and a **Continue / Build** gate before implementation.

Plain markdown dumps in chat or monolithic “already approved” plans are **non-compliant**.

**`.plan.md` is the dense execution spec** — all planning context (graph snapshot, per-file intent, data flow, intake AC). Chat stays short. Implementer reads `.plan.md` + `-planner.json` only (not `plan-brief.md`).

In addition to the dense plan, the planner MUST produce two *review artifacts*:

- **Human review brief**: `docs/workflow/plans/<task_id>.plan-brief.md` (clean, readable summary for humans)
- **Flow graph**: `docs/workflow/plans/<task_id>.flow.html` (visual flow graph for the plan)

---

## File location and naming

| Item | Value |
|------|--------|
| Path | `docs/workflow/plans/<task_id>.plan.md` |
| `task_id` | Short kebab slug from ticket or task (e.g. `pmb-3040-campaign-30min-edit`) |
| Extension | **`.plan.md`** (required — enables Plan view + Build in Cursor) |

Also write:

- `docs/workflow/plans/<task_id>.plan-brief.md`
- `docs/workflow/plans/<task_id>.flow.html`
- `docs/workflow/handoffs/<task_id>-planner.json` per existing handoff rules.

---

## YAML frontmatter (required)

```yaml
---
name: "PMB-3040 — short title"
overview: "One sentence outcome."
plan_status: awaiting_decisions   # awaiting_decisions | ready_to_build | approved
human_approved: false
planner_ready: true               # machine gate for guardrails — NOT human approval
complexity: COMPLEX               # SIMPLE | MEDIUM | COMPLEX
recommended_pipeline: full        # simple | full
decisions:
  - id: approach
    prompt: "How much implementation vs audit?"
    options:
      - id: audit_only
        label: "Audit existing code; fix only failing Jira cases"
        recommended: true
      - id: full_verify
        label: "Re-verify all cases even if likely done"
    selected: null                # user sets id string when decided
todos:
  - id: "<uuid-or-stable-id>"
    content: "First implementation todo (after decisions resolved)"
    status: pending
---
```

### Field rules

- **`plan_status`**
  - `awaiting_decisions` — one or more `decisions[].selected` is `null`; **STOP** after STEP 1; do not implement.
  - `ready_to_build` — all decisions have `selected` set (by user in file or via chat); waiting for human **Approve** or **Build**.
  - `approved` — human explicitly approved; `/t` may run STEP 2+.
- **`human_approved`** — set `true` only after explicit user approval (chat or editing frontmatter).
- **`planner_ready`** — replaces legacy `PLAN_APPROVED: true` in the markdown body. Must be `true` for planner handoff compliance.
- **`todos`** — numbered implementation steps as Cursor todos (pending → in-progress → completed during build).

---

## Markdown body structure (required order)

1. **## Decisions** — For each `decisions[]` entry, render the prompt and options as a checklist. User marks choice by setting `selected` in frontmatter **or** checking one box and noting the `id` in chat.
2. **## Implementation invariant** — One paragraph: “Done means …”
3. **## Summary** — Task restatement, key AC, constraints (no arbitrary bullet cap when needed for density).
4. **## Scope** — In / out of scope; **Scope gaps** subsection when ticket/intake items are explicitly out of scope.
5. **## Graph context (planning snapshot)** — Required when graph was used; see template below. Implementer uses this only — no `yarn graphify:query` on Proceed unless **Stale graph flag: true**.
6. **## Intake & context** — Artifact paths + key AC / Figma frame IDs / sheet P1 references.
7. **## Approach** — **Only the chosen path** after decisions are resolved. If still `awaiting_decisions`, give **conditional** subsections (“If audit_only…”, “If full_verify…”).
8. **## Per-file intent** — Table: Path | Action | Change | Pattern to follow | Edge cases.
9. **## Files** — Tables or lists: modify / create; **RS** column when RS gate ran; must match handoff `files_to_modify`.
10. **## Data flow** — User → component → dispatch → API → reducer → UI.
11. **## Optional enhancements** — Out of scope; not in `files_to_modify`.
12. **## Implementation todos** — Mirror frontmatter `todos`; optional extra detail per step.
13. **## Validation** — Checklist tied to AC / Figma / sheet P1.
14. **## Risks & assumptions**
15. **## Continue** — Fixed CTA block (see below).

---

## Graph context template (when graph used)

```markdown
## Graph context (planning snapshot)

> Re-read source files if behavior is unclear — do not re-run graphify.

| query_id | Query | Findings |
|----------|-------|----------|
| `q:subgraph(feature)@…` | subgraph | …concrete files, nodes… |

**Impact notes:** … · **Blast radius:** … · **Stale graph flag:** false
```

Empty graph + grep fallback → document both. Skipped graphify → `Graphify skipped — <reason>`.

---

## Human review brief (`.plan-brief.md`) — required

This file is for **humans to review**. It must be short, clean, and action-oriented. It must **not** be a second dense spec; it should point back to the dense `.plan.md` when detail is needed.

### Location

`docs/workflow/plans/<task_id>.plan-brief.md`

### Required sections (order)

1. **## Overview** — 1–3 sentences (outcome + why)
2. **## What will change** — bullets of user-visible / behavior changes
3. **## Files to modify** — list of paths (group by feature if helpful)
4. **## Blast radius / impact** — where regressions are likely (routes, reducers, key components)
5. **## Risks & mitigations** — concise
6. **## Suggested review points** — what the human should verify visually/behaviorally
7. **## Optional suggestions (not in scope unless approved)** — ideas for later
8. **## Reviewer notes (editable)** — a freeform section the human can type into

### Review choices (required)

Include a small “review choices” block the human can respond with:

- **Proceed** — approve and build as-is
- **Revise** — request updates (point to notes)
- **Reject** — stop

The orchestrator will ask the human to choose among these.

---

## Flow graph (`.flow.html`) — required

This file is a **visual flow graph** of the plan’s intended data + UI flow (user → UI → dispatch → API → reducer → UI), not a dependency graph of imports.

### Location

`docs/workflow/plans/<task_id>.flow.html`

### Content requirements

- Must render without external network calls.
- Must contain a simple graph that matches the plan’s **Data flow** section.
- Prefer stable node labels (component/action/API path/reducer slice).

If HTML is too heavy for a given task, the planner may instead embed a minimal fallback diagram in `plan-brief.md` and note the reason (but HTML is the default requirement).

---

## RS gate (reusable snippets)

When draft scope includes **`kit-profile/paths/reusableSnippets`** paths → [planner.md step 6b](../../.cursor/agents/planner.md). Files table: mark approved RS rows `RS: yes`.

---

## Dense plan quality bar

Do **not** set `planner_ready: true` when:

- **Implementation invariant** missing or generic
- **Per-file intent** lacks **Change** + **Pattern to follow**
- **Graph context** empty but handoff has graph `evidence_refs`
- **Approach** is generic with no per-file detail

Handoff **`files_read`** = every source file in **Per-file intent** + **Graph context**.

---

## Continue block (required — copy verbatim structure)

```markdown
## Continue

> **Do not implement until this section’s checklist is done.**

1. Resolve every item in **Decisions** (set `selected` in YAML or reply with decision ids).
2. Set `plan_status: ready_to_build` in the frontmatter when all decisions are filled.
3. Review **Approach** and **Files**; edit the plan file if needed.
4. **Approve** one of:
   - Click **Build** on this `.plan.md` in Cursor Plan view, **or**
   - Reply in chat: `Approve` / `proceed` / `execute` (and optionally paste chosen decision ids).

After approval, set `human_approved: true` and `plan_status: approved`, then run `/t` STEP 2+.
```

---

## Planner behavior (MUST / MUST NOT)

Planner behavior is owned by [`.cursor/agents/planner.md`](../../.cursor/agents/planner.md) ("Planner MUST" / "Planner MUST NOT"). This file owns only the **format** above. Format-specific reminder: when trade-offs exist, mark `recommended: true` on **one** option only (never pre-select all decisions).

---

## STEP 1.5 (human review)

Orchestrator (`t.md`) waits for:

1. Decisions resolved (`selected` non-null for all), and
2. Explicit approval (`human_approved: true` or chat **Approve**).

If user replies **Revise**, update the `.plan.md` and reset `plan_status` as needed.

---

## Simple tasks

For **SIMPLE** complexity with no real forks: `decisions: []`, `plan_status: ready_to_build` immediately, still use `.plan.md` + **Continue** block.
