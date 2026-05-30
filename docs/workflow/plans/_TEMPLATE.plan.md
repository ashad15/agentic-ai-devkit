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

## Summary

- <Bullet 1>
- <Bullet 2>

## Scope

**In scope**

- …

**Out of scope**

- …

## Approach

<!-- If plan_status is awaiting_decisions, use conditional subsections -->

### If `example_approach` = option_a

…

### If `example_approach` = option_b

…

## Files

| Path | Action | Reason |
|------|--------|--------|
| `src/...` | modify | … |

**Create:** None

## Implementation todos

Synced with frontmatter `todos`. Expand only when helpful.

1. …

## Validation

- [ ] …

## Risks & assumptions

| Risk | Mitigation |
|------|------------|
| … | … |

**Assumptions:** …

## Intake & graph

| Source | Status |
|--------|--------|
| Jira | … |
| Figma | … |
| Graph | `q:find(...)@…` |

## Continue

> **Do not implement until this section’s checklist is done.**

1. Resolve every item in **Decisions** (set `selected` in YAML or reply with decision ids).
2. Set `plan_status: ready_to_build` in the frontmatter when all decisions are filled.
3. Review **Approach** and **Files**; edit this plan if needed.
4. **Approve** one of:
   - Click **Build** on this `.plan.md` in Cursor Plan view, **or**
   - Reply in chat: `Approve` / `proceed` / `execute`.

After approval, set `human_approved: true` and `plan_status: approved`, then run `/t` STEP 2+.
