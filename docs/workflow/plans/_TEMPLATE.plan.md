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
| Figma | `docs/workflow/figma-intake.json` | frame IDs: … |

## Approach

### If `example_approach` = option_a

…

## Per-file intent

| Path | Action | Change | Pattern to follow | Edge cases |
|------|--------|--------|-------------------|------------|
| `src/...` | modify | … | … | … |

## Files

| Path | Action | RS | Reason |
|------|--------|-----|--------|
| `src/...` | modify | no | … |

## Data flow

- User … → component → dispatch → `_axios` → reducer → UI

## Implementation todos

1. …

## Validation

- [ ] …

## Risks & assumptions

**Assumptions:** …
