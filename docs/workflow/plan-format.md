# 1. Interactive plan format (`/t` STEP 1)

a. Owns the **plan artifact shape**. Planner behavior: [planner.md](../../.cursor/agents/planner.md).
b. Plans use Cursor Plan Mode conventions: workspace `.plan.md` + YAML frontmatter, open decisions on top, human gate before implementation. Chat dumps or "already approved" monoliths are **non-compliant**.
c. `.plan.md` is the **dense execution spec** (graph snapshot, per-file intent, data flow, intake AC). Chat stays short. Implementer reads `.plan.md` + `-planner.json` only — never `plan-brief.md`.

## 2. Files and naming

| Item | Value |
|------|-------|
| Dense plan | `docs/workflow/plans/<task_id>.plan.md` (`.plan.md` extension required) |
| Human review brief | `docs/workflow/plans/<task_id>.plan-brief.md` |
| Flow graph | `docs/workflow/plans/<task_id>.flow.html` |
| Handoff | `docs/workflow/handoffs/<task_id>-planner.json` |
| `task_id` | Short kebab slug from ticket or task |

## 3. YAML frontmatter (optional — minimal only)

```yaml
---
name: "<KEY> — short title"
overview: "One sentence outcome."
---
```

a. Never put `plan_status`, `human_approved`, `planner_ready`, or approval stamps in `.plan.md` — approval is AskQuestion + handoff only.
b. Pipeline metadata (`complexity`, `recommended_pipeline`) → planner handoff `assumptions`.
c. Open forks → **## Decisions** in the body (resolved via AskQuestion), not YAML `selected` fields.

## 4. `.plan.md` body structure (required order)

a. **## Decisions** — when forks exist: prompt + options as checklists; `recommended: true` on **one** option only.
b. **## Implementation invariant** — one paragraph: "Done means …".
c. **## Summary** — task restatement, key AC, constraints.
d. **## Scope** — in / out; **Scope gaps** subsection when intake items are explicitly excluded.
e. **## Graph context (planning snapshot)** — required when graph used (template in §5).
f. **## Intake & context** — artifact paths + key AC / Figma frame IDs / sheet P1 references.
g. **## Approach** — only the chosen path after decisions resolve; conditional subsections while `awaiting_decisions`.
h. **## Per-file intent** — table: Path | Action | Change | Pattern to follow | Edge cases.
i. **## Files** — modify / create; **RS** column when the RS gate ran; must match handoff `files_to_modify`.
j. **## Data flow** — user → component → dispatch → API → reducer → UI.
k. **## Optional enhancements** — out of scope; not in `files_to_modify`.
l. **## Implementation todos** — mirror frontmatter `todos`.
m. **## Validation** — checklist tied to AC / Figma / sheet P1.
n. **## Risks & assumptions** — no Continue block stamping approval on the file.

## 5. Graph context template (when graph used)

```markdown
## Graph context (planning snapshot)

> Re-read source files if behavior is unclear — do not re-run graphify.

| query_id | Query | Findings |
|----------|-------|----------|
| `q:subgraph(<feature>)@…` | subgraph | <concrete files, nodes> |

**Impact notes:** … · **Blast radius:** … · **Stale graph flag:** false
```

a. Empty graph + grep fallback → document both.
b. Skipped graphify → `Graphify skipped — <reason>`.

## 6. Human review brief (`.plan-brief.md`) — required

a. Short, clean, action-oriented; points back to `.plan.md` for detail (never a second dense spec).
b. Required sections (order):
   i. **## Overview** — 1–3 sentences (outcome + why).
   ii. **## What will change** — user-visible / behavior changes.
   iii. **## Files to modify** — paths, grouped by feature if helpful.
   iv. **## Blast radius / impact** — likely regression areas.
   v. **## Risks & mitigations**.
   vi. **## Suggested review points** — what to verify visually/behaviorally.
   vii. **## Optional suggestions (not in scope unless approved)**.
   viii. **## Reviewer notes (editable)** — freeform for the human.
c. End with the review choices block: **Proceed** / **Revise** / **Reject**.

## 7. Flow graph (`.flow.html`) — required

a. Visual flow graph of the plan's data + UI flow (user → UI → dispatch → `_axios` → state → UI effects) — not an import graph.
b. Renders without network calls, as an **inline SVG flowchart** (no ASCII `<pre>`), matching the plan's **Data flow** section.

## 8. RS gate

a. Draft scope includes `kit-profile/paths/reusableSnippets` → [planner.md step 6b](../../.cursor/agents/planner.md); mark approved RS rows `RS: yes` in Files.

## 9. Dense plan quality bar (handoff incomplete when)

a. **Implementation invariant** missing or generic.
b. **Per-file intent** lacks **Change** + **Pattern to follow**.
c. **Graph context** empty while the handoff has graph `evidence_refs`.
d. **Approach** generic with no per-file detail.
e. Handoff `files_read` = every source file in **Per-file intent** + **Graph context**.

## 10. STEP 1.5 and simple tasks

a. The orchestrator (`t.md` STEP 1.5) owns the AskQuestion gate and revise loop.
b. SIMPLE tasks with no forks: omit **## Decisions**; still produce `.plan.md` + `plan-brief.md` + `flow.html` + AskQuestion.
