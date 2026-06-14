# 1. Interactive plan format (`/t` STEP 1)

a. Owns the **plan artifact shape**. Planner behavior: [planner.md](../../.cursor/agents/planner.md).
b. Plans use Cursor Plan Mode conventions: workspace `.plan.md` + YAML frontmatter, open decisions on top, human gate before implementation. Chat dumps or "already approved" monoliths are **non-compliant**.
c. `.plan.md` is the **dense execution spec** (graph snapshot, per-file intent, data flow, intake AC). Chat stays short. Implementer reads `.plan.md` + `-planner.json` only — never `plan-brief.md`.

## 2. Files and naming

| Item | Value |
|------|-------|
| Dense plan | `docs/workflow/plans/<task_id>.plan.md` (`.plan.md` extension required) |
| Human review brief | `docs/workflow/plans/<task_id>.plan-brief.md` |
| Handoff | `docs/workflow/handoffs/<task_id>-planner.json` |
| Test cases | `docs/workflow/test-cases/<task_id>-test-case.json` (shape: [test-case-format.md](test-cases/test-case-format.md)) |
| Intake (when present) | `docs/workflow/intake/<task_id>-figma-intake.json`, `docs/workflow/intake/<task_id>-sheet-intake.json` |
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
h. **## Per-file intent** — table: Path | Action | Change | Why / intent | Pattern to follow | Edge cases. **Why / intent** = the constraint/behavior the change exists to satisfy (not a restatement of Change).
i. **## Files** — modify / create; **RS** column when the RS gate ran; must match handoff `files_to_modify`.
j. **## Data flow** — full trace with real symbol names: user → component → `dispatch(<creator>)` → `_axios` → reducer slice → `useSelector(<selector>)` → UI; include loading + error branches.
k. **## Behavioral notes & gotchas** — non-obvious flows, side effects, module conventions, and source-discovered edge cases a diff-only reader would miss. This is the implementer's context channel; required when handoff `files_read` lists ≥2 non-trivial source files. Lives in `.plan.md` only — never duplicated for consumption from `plan-brief.md`.
l. **## Optional enhancements** — out of scope; not in `files_to_modify`.
m. **## Implementation todos** — mirror frontmatter `todos`.
n. **## Validation** — checklist tied to AC / Figma / sheet P1.
o. **## Risks & assumptions** — no Continue block stamping approval on the file.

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
c. End with a one-line pointer to `.plan.md` only. **Never** include HTML comments, “type here” placeholders, **## Reviewer notes**, or **Update-plan focus options** — human review feedback and **Implement** / **Update plan** / **Cancel** run exclusively via STEP 1.5 `AskQuestion` in chat (and plain chat on **Update plan** follow-up).

## 7. RS gate

a. Draft scope includes `kit-profile/paths/reusableSnippets` → [planner.md step 6b](../../.cursor/agents/planner.md); mark approved RS rows `RS: yes` in Files.

## 8. Dense plan quality bar (handoff incomplete when)

a. **Implementation invariant** missing or generic.
b. **Per-file intent** lacks **Change**, **Why / intent**, or **Pattern to follow**.
c. **Graph context** empty while the handoff has graph `evidence_refs`.
d. **Approach** generic with no per-file detail.
e. Handoff `files_read` = every source file in **Per-file intent** + **Graph context**.
f. **Behavioral notes & gotchas** empty while the handoff `files_read` lists ≥2 non-trivial source files.
g. **Data flow** is a single line / lacks real symbol names + loading/error branches when the change touches dispatch → API → reducer.

## 9. STEP 1.5 and simple tasks

a. The orchestrator (`t.md` STEP 1.5) owns the AskQuestion gate (**Implement** / **Update plan** / **Cancel**) and the update-plan loop.
b. SIMPLE tasks with no forks: omit **## Decisions**; still produce `.plan.md` + `plan-brief.md` + AskQuestion.
