---
name: "<TASK_TITLE>"
overview: "<One sentence outcome>"
plan_status: awaiting_decisions
human_approved: false
planner_ready: true
complexity: MEDIUM
recommended_pipeline: full
decisions:
  - id: example_approach
    prompt: "<What the human must choose — e.g. audit-only vs full re-verify>"
    options:
      - id: option_a
        label: "<Option A — short label>"
        recommended: true
      - id: option_b
        label: "<Option B — short label>"
    selected: null
todos:
  - id: step-1
    content: "<First implementation step after decisions>"
    status: pending
  - id: step-2
    content: "<Second step>"
    status: pending
---

# <TASK_TITLE>

## Decisions

Answer before build. Set `decisions[].selected` in the YAML frontmatter to the chosen `id`, or reply in chat with those ids.

### example_approach

**<Repeat the prompt>**

- [ ] **option_a** (recommended) — <Option A — one line>
- [ ] **option_b** — <Option B — one line>

---

## Implementation invariant

<One paragraph: Done means …>

## Summary

- <Task restatement>
- <Key AC from ticket/intake>
- <Constraints, RS policy if any>
- …

## Scope

**In scope**

- …

**Out of scope**

- …

**Scope gaps (from ticket/intake, not covered)**

- … — reason …

## Graph context (planning snapshot)

> Implementer: use this section only — do not re-run graphify. Re-read source files if behavior is unclear.

| query_id | Query | Findings (planning snapshot) |
|----------|-------|------------------------------|
| `q:subgraph(<feature>)@…` | subgraph | … |
| `q:redux-flow(<key>)@…` | redux-flow | … |

**Impact notes:** …

**Blast radius:** …

**Stale graph flag:** false

## Intake & context

| Source | Artifact / reference | Key AC / notes |
|--------|----------------------|----------------|
| Jira | … | … |
| Figma | `docs/workflow/figma-intake.json` | frame IDs: … |
| Sheet | `docs/workflow/sheet-intake.json` | P1 rows: … |

## Approach

<!-- If plan_status is awaiting_decisions, use conditional subsections -->

### If `example_approach` = option_a

…

### If `example_approach` = option_b

…

## Per-file intent

| Path | Action | Change | Pattern to follow | Edge cases |
|------|--------|--------|-------------------|------------|
| `src/...` | modify | … | e.g. same thunk shape as `XActions.save` | … |

## Files

| Path | Action | RS | Reason |
|------|--------|-----|--------|
| `src/...` | modify | no | … |

**Create:** None

## Data flow

- User … → `<Component>` → dispatch `ACTION` → `_axios.post(...)` → reducer → UI update

## Optional enhancements

- … (out of scope unless promoted via revise)

## Implementation todos

Synced with frontmatter `todos`. Expand only when helpful.

1. …

## Validation

- [ ] … (tied to AC / Figma / sheet P1)

## Risks & assumptions

| Risk | Mitigation |
|------|------------|
| … | … |

**Assumptions:** …

## Continue

> **Do not implement until this section’s checklist is done.**

1. Resolve every item in **Decisions** (set `selected` in YAML or reply with decision ids).
2. Set `plan_status: ready_to_build` in the frontmatter when all decisions are filled.
3. Review **Approach**, **Per-file intent**, and **Files**; edit this plan if needed.
4. **Approve** one of:
   - Click **Build** on this `.plan.md` in Cursor Plan view, **or**
   - Reply in chat: `Approve` / `proceed` / `execute`.

After approval, set `human_approved: true` and `plan_status: approved`, then run `/t` STEP 2+.
