---
name: figma-design-spec-loader
description: >-
  Priority-1 read-only Figma deep fetch via Framelink MCP. Writes rich intake to
  docs/workflow/figma-intake.json (schema in docs/workflow/schemas/). Use when any
  figma.com URL appears in /from-figma, /t, /intake, or Jira-linked UI work.
---

# figma-design-spec-loader

## Priority 1

When a Figma URL exists: fetch Figma **before** Jira/Notion for UI facts. On conflict, **Figma wins**. Deep fetch every in-scope section/frame — root-only pass is not enough.

## Artifact (planner / implementer)

| | Path |
|---|------|
| **Schema (committed)** | `docs/workflow/schemas/figma-intake.schema.json` |
| **Example (committed)** | `docs/workflow/figma-intake.example.json` |
| **Output (generated, gitignored)** | `docs/workflow/figma-intake.json` |

After intake, **write** `figma-intake.json` matching the schema. Planner and implementer should **read this file** for UI context (in addition to chat/handoff).

## MCP

- **Framelink** `get_figma_data` — read-only; [AGENTS.md](../../../AGENTS.md) + `FIGMA_API_KEY`
- Do not pass `depth` unless a node refetch fails (then `depth: 3` once)

## Deep fetch

### Phase A — Scope

1. Parse URL → `fileKey`, `nodeId` (`0-1` → `0:1`).
2. Fetch root (no `depth`). Build `figma_scope_tree` (sections/frames in scope for the ticket).
3. Copy `metadata.components` / `componentSets` into **`component_catalog[]`**.

### Phase B — Per frame (required)

For each in-scope `SECTION` / `FRAME`:

1. `get_figma_data({ fileKey, nodeId })`.
2. Fill **`figma_frames_fetched[]`**: `copy_strings`, `components_used`, `states`, `interaction_notes`.
3. **`layout_spec`** on the frame when MCP provides layout (mode, direction, gap, width, height).
4. Append every **`INSTANCE`** to **`instances_flat[]`**: `frame_node_id`, `instance_node_id`, `component_set_name`, `component_name`, `variant_properties`, `layer_path`.
5. Retry with `depth: 3` if children are empty.

### Phase C — Synthesis

1. `flows_inventory`, `acceptance_criteria_from_figma` (cite `node_id` where useful).
2. `state_matrix[]` when the ticket has time-based UI (optional).
3. `design_tokens_and_components` from `globalVars` / style names.
4. **`react_candidates[]`**: per unique `component_set_name`, suggest `yarn graphify:query find <Name>` and note any matches.
5. `jira_figma_diffs[]` after Jira read (if any).
6. **Write** `docs/workflow/figma-intake.json` with `schema_version: "1.0.0"`, `figma_deep_fetch_complete: true`.

Cap: **40** MCP calls per file; overflow → `figma_frames_pending[]`.

## Purification

Strip secrets, emails, blob URLs. No raw MCP dumps in chat — only the JSON artifact + short summary.

## Chat summary (optional)

After writing JSON, you may paste a **short** YAML summary (file name, frame count, top flows) — full data lives in `figma-intake.json`.

## MUST NOT

- Figma writes.
- Shallow root-only fetch.
- Skip `instances_flat` or `figma_frames_fetched` for in-scope frames.
