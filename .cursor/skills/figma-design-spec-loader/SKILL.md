---
name: figma-design-spec-loader
description: >-
  Priority-1 read-only Figma deep fetch via Framelink MCP. Writes rich intake to
  docs/workflow/intake/<task_id>-figma-intake.json (schema in docs/workflow/schemas/). Use when any
  figma.com URL appears in /from-figma, /t, /intake, or Jira-linked UI work.
---

# 1. figma-design-spec-loader

Owns the **Figma intake rules**: Priority 1, authoritative-for-UI, mandatory deep fetch. Other files reference this; they never restate it.

## 2. Priority 1 (owned here)

a. When a Figma URL exists, fetch Figma **before** Jira/Notion for UI facts.
b. On conflict with Jira/Notion prose, **Figma wins** — authoritative for all UI/UX facts.
c. Deep fetch every in-scope section/frame; a shallow root-only pass is **non-compliant**.

## 3. Artifact (read by planner / implementer)

| | Path |
|---|------|
| Schema (committed) | `docs/workflow/schemas/figma-intake.schema.json` |
| Example (committed) | `docs/workflow/intake/examples/figma-intake.example.json` |
| Output (generated, gitignored) | `docs/workflow/intake/<task_id>-figma-intake.json` |

## 4. MCP

a. **Framelink** `get_figma_data` — read-only; setup: [AGENTS.md](../../../AGENTS.md).
b. Never pass `depth` unless a node refetch fails (then `depth: 3` once).

## 5. Deep fetch

a. **Phase A — Scope:**
   i. Parse URL → `fileKey`, `nodeId` (`0-1` → `0:1`).
   ii. Fetch root (no `depth`); build `figma_scope_tree` (in-scope sections/frames).
   iii. Copy `metadata.components` / `componentSets` into `component_catalog[]`.
b. **Phase B — Per in-scope `SECTION` / `FRAME` (required):**
   i. `get_figma_data({ fileKey, nodeId })`.
   ii. Fill `figma_frames_fetched[]`: `copy_strings`, `components_used`, `states`, `interaction_notes`.
   iii. Add `layout_spec` when MCP provides layout (mode, direction, gap, width, height).
   iv. Append every `INSTANCE` to `instances_flat[]`: `frame_node_id`, `instance_node_id`, `component_set_name`, `component_name`, `variant_properties`, `layer_path`.
   v. Retry with `depth: 3` if children are empty.
c. **Phase C — Synthesis:**
   i. `flows_inventory` + `acceptance_criteria_from_figma` (cite `node_id`); optional `state_matrix[]` for time-based UI.
   ii. `design_tokens_and_components` from `globalVars` / style names.
   iii. `react_candidates[]`: per unique `component_set_name`, suggest `yarn graphify:query find <Name>`; note matches.
   iv. `jira_figma_diffs[]` after Jira read (if any).
   v. Write `docs/workflow/intake/<task_id>-figma-intake.json` with `schema_version: "1.0.0"`, `figma_deep_fetch_complete: true`.
d. Cap: **40** MCP calls per file; overflow → `figma_frames_pending[]`.

## 6. Purification + chat

a. Strip secrets, emails, blob URLs; no raw MCP dumps in chat — JSON artifact + short summary only.
b. Optional short YAML chat summary (file name, frame count, top flows).

## 7. MUST NOT

a. Figma writes.
b. Shallow root-only fetch.
c. Skip `instances_flat` or `figma_frames_fetched` for in-scope frames.
