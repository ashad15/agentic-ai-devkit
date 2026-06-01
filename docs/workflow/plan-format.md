# Interactive plan format (`/t` STEP 1)

Plans for the agent pipeline use **Cursor Plan Mode conventions**: a workspace `.plan.md` file with YAML frontmatter, **open decisions at the top**, and a **Continue / Build** gate before implementation.

Plain markdown dumps in chat or monolithic “already approved” plans are **non-compliant**.

**`.plan.md` is the dense execution spec** — all planning context (graph snapshot, per-file intent, data flow, intake AC). Chat stays short. Implementer reads `.plan.md` + `-planner.json` only (not `plan-brief.md`).

---

## File location and naming

| Item | Value |
|------|--------|
| Path | `docs/workflow/plans/<task_id>.plan.md` |
| `task_id` | Short kebab slug from ticket or task (e.g. `pmb-3040-campaign-30min-edit`) |
| Extension | **`.plan.md`** (required — enables Plan view + Build in Cursor) |

Also write `docs/workflow/handoffs/<task_id>-planner.json` per existing handoff rules.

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

### MUST

- Write the plan **only** to `docs/workflow/plans/<task_id>.plan.md` (not chat-only).
- Open the file in the editor when possible: `cursor -g -r docs/workflow/plans/<task_id>.plan.md`
- When ≥2 valid approaches exist, add **`decisions`** with `selected: null` and set `plan_status: awaiting_decisions`.
- Use the **`AskQuestion`** tool for blocking forks (≤3 questions) **before** locking a single approach in **Approach**.
- Keep chat output ≤15 lines: path, status, decision count, link to open file — **not** the full plan body.
- Set `planner_ready: true` in frontmatter (not `PLAN_APPROVED` in body).

### MUST NOT

- Paste the full plan into chat (user pasted “pathetic” wall-of-text is this failure mode).
- Set `human_approved: true` or `plan_status: approved` before the user approves.
- Use `PLAN_APPROVED: true` in the body (deprecated — confuses human vs machine gate).
- Pre-select all decisions when trade-offs matter; mark `recommended: true` on one option only.

---

## STEP 1.5 (human review)

Orchestrator (`t.md`) waits for:

1. Decisions resolved (`selected` non-null for all), and
2. Explicit approval (`human_approved: true` or chat **Approve**).

If user replies **Revise**, update the `.plan.md` and reset `plan_status` as needed.

---

## Simple tasks

For **SIMPLE** complexity with no real forks: `decisions: []`, `plan_status: ready_to_build` immediately, still use `.plan.md` + **Continue** block.
