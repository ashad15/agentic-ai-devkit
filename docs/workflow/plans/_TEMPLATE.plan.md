---
name: "<TASK_TITLE>"
overview: "<One sentence outcome>"
---

# <TASK_TITLE>

## Decisions

<!-- Omit when no forks. Resolve via AskQuestion — not YAML status fields. -->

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
- <Constraints>

## Scope

**In scope:** …

**Out of scope:** …

## Graph context (planning snapshot)

| query_id | Query | Findings |
|----------|-------|----------|
| `q:subgraph(<feature>)@…` | subgraph | … |

**Stale graph flag:** false

## Intake & context

| Source | Artifact | Notes |
|--------|----------|-------|
| Figma | `docs/workflow/intake/<task_id>-figma-intake.json` | frame IDs: … |
| Sheet | `docs/workflow/intake/<task_id>-sheet-intake.json` | selected_sections: … |

## Approach

### If `example_approach` = option_a

…

## Per-file intent

| Path | Action | Change | Why / intent | Pattern to follow | Edge cases |
|------|--------|--------|--------------|-------------------|------------|
| `src/...` | modify | … | … | … | … |

## Files

| Path | Action | RS | Reason |
|------|--------|-----|--------|
| `src/...` | modify | no | … |

## Data flow

<!-- Full trace with real symbol names, including loading + error branches. -->

- User <action> → `<Component>` → `dispatch(<actionCreator>)` → `_axios.<method>('<path>')` → `<Reducer>` slice `<key>` → `useSelector(<selector>)` → UI <effect>
- Loading branch: … · Error branch: …

## Behavioral notes & gotchas

<!-- What the planner learned reading source that a diff-only reader would miss.
     Required when ≥2 non-trivial source files were read. This is the implementer's
     context channel — it lives in .plan.md, NOT in plan-brief.md (user-only). -->

- <Non-obvious flow / side effect to respect>
- <Surrounding-code convention in this module>
- <Edge case found in source, not stated in the ticket>

## Implementation todos

1. …

## Validation

- [ ] …

## Risks & assumptions

**Assumptions:** …
