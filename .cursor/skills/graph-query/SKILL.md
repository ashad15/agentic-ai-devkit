---
name: graph-query
description: Query the typed code graph at docs/graph/ before grep. Use for impact analysis, redux flow, route-to-component, api callers, dispatch tracing, and feature subgraphs.
---

# graph-query — read the codebase as a graph

This repo has a generated, typed graph at `docs/graph/` produced by `yarn graphify`. Always query this graph **before** falling back to `rg` / file reads for structural questions like "what depends on X?", "who dispatches Y?", "which routes lead to component Z?".

## When to use this skill

Use whenever you need to answer a *structural* question:

- "If I change `<file>`, what else breaks?" -> `impact`
- "Who dispatches `STORE_CLIENT_DETAILS` or `getClientDetails`?" -> `trace-dispatch`
- "What does the `reports` reducer slice feed?" -> `redux-flow`
- "Who calls `_axios.get('/some/endpoint')`?" -> `api-callers`
- "What routes point at `SomeWrapper`?" -> `route` or `show`
- "Give me everything for the `mtm` feature." -> `subgraph`
- "Where is `ExampleScreen` defined and what does it reference?" -> `find` then `show`

## Quick start

```bash
yarn graphify                                  # build / refresh the graph (~5–8s on this repo)
yarn graphify:query list-kinds                 # node + edge kind counts (sanity check)
yarn graphify:query find ExampleScreen         # case-insensitive substring search over nodes
yarn graphify:query show file:src/App.js       # node + its outgoing + incoming edges
yarn graphify:query impact file:src/components/reports/ReportsWrapper.jsx 3
yarn graphify:query trace-dispatch STORE_CLIENT_DETAILS
yarn graphify:query redux-flow client
yarn graphify:query api-callers GET /v1/clients
yarn graphify:query route /admin-panel
yarn graphify:query subgraph clients
```

Add `--pretty` to any command for newline-friendly output (better for scanning).
Without `--pretty` you get JSON, which is what you should put into stage handoffs.

## Subcommand reference

| Subcommand        | Args                                        | Returns                                                          |
| ----------------- | ------------------------------------------- | ---------------------------------------------------------------- |
| `list-kinds`      | —                                           | counts of node and edge kinds                                    |
| `find`            | `<substring>`                               | nodes whose id or label contains the substring                   |
| `show`            | `<node_id>`                                 | the node, plus its incoming and outgoing edges                   |
| `impact`          | `<node_id> [depth=3]`                       | transitive **dependents** (reverse edges: imports/renders/calls/dispatches/calls_endpoint/subscribes_to/routes_to) |
| `trace-dispatch`  | `<ACTION_TYPE | actionCreatorName>`         | every file that dispatches the type or matching creators         |
| `redux-flow`      | `<reducerKey>`                              | selectors that subscribe + files that read those selectors       |
| `api-callers`     | `<METHOD> <path>`                           | files that call `_axios.<method>(path)`                          |
| `route`           | `<pathPrefix>`                              | routes starting with the prefix + their target component files   |
| `subgraph`        | `<feature>`                                 | every node + edge tagged with that feature                       |
| `design-of`       | `<component>`                               | **stub** — returns `[]` until `yarn graphify:enrich` is wired      |
| `owners-of`       | `<file>`                                    | **stub** — returns `[]` until `yarn graphify:enrich` is wired      |

## Node and edge kinds

Code nodes: `file`, `feature`, `component`, `hook`, `function`, `reducer`, `action_type`, `action_creator`, `selector`, `route`, `api_endpoint`.
External-artifact nodes (via `yarn graphify:enrich` when implemented): `jira_issue`, `notion_page`, `figma_frame`, `sentry_issue`, `datadog_monitor`, `bitbucket_pr`.

Code edges: `imports`, `renders`, `calls`, `dispatches`, `subscribes_to`, `reads_from`, `writes_to`, `defined_in`, `routes_to`, `calls_endpoint`, `contains`.
External edges (enrichment): `references_design`, `tracked_by`, `monitored_by`, `documented_by`, `proposed_by`, `links_to`.

## Output: always cite a `query_id`

Every successful query prints a `query_id: q:<name>(<args>)@<hash>` line on stderr. **You must include this `query_id` in your stage handoff's `evidence_refs` whenever you used the graph to make a decision.** This lets reviewers replay the exact query.

Handoff example:

```json
{
  "evidence_refs": [
    { "kind": "graph_query", "ref": "q:impact(file:src/components/reports/ReportsWrapper.jsx,3)@c962f1d0" },
    { "kind": "graph_query", "ref": "q:redux-flow(reports)@…" }
  ]
}
```

## Freshness

Before the first query in a stage, check `docs/graph/index.json -> generated_at`. If it is older than the freshness window for the task (default: 24h), rebuild with `yarn graphify` first. CI rebuilds it on every PR, so day-to-day work usually has a fresh graph.

## Limits and dead-ends (when to fall back)

The graph captures static structure. It does NOT capture:

- runtime conditional dispatching where the action type is computed at runtime
- HOC wiring you can only resolve by reading the file
- string-keyed `useSelector(s => s["dynamic_key"])` lookups
- non-React module behaviors

If a query returns `[]` and you suspect that's wrong, then (and only then) fall back to `Grep` over `src/` with a narrowly scoped pattern. Cite both the empty graph query and the grep in your evidence.

## Read-only intake commands

Read-only intake slash commands live under `.cursor/commands/` (`intake`, `from-jira`, `refine-ticket`, `from-figma`, `from-notion`, `from-sheet`). They **do not** replace graph queries; they produce **purified** briefs and suggested `yarn graphify:query` lines. Policy: [docs/workflow/mcp-allowlist.md](../../../docs/workflow/mcp-allowlist.md). Purification helpers: [docs/workflow/intake-tooling-appendix.md](../../../docs/workflow/intake-tooling-appendix.md).

## Common recipes

**"I am about to refactor `Axios.js` — who calls each endpoint?"**

```bash
yarn graphify:query find api_endpoint --pretty | head        # discover endpoints
yarn graphify:query api-callers GET /v1/clients              # then drill into each
```

**"Find every file that touches the `mtm` reducer."**

```bash
yarn graphify:query redux-flow mtm
```

**"This component is being renamed — what's the blast radius?"**

```bash
yarn graphify:query find OldComponentName
yarn graphify:query impact file:src/components/.../OldComponentName.jsx 4
```

**"What lives in the `reports` feature?"**

```bash
yarn graphify:query subgraph reports --pretty | less
```

## Maintenance

- Source of truth: `tools/graphify/` (extract, build, validate, query, enrich, lib).
- Schemas: `docs/graph/schema/{node,edge}.schema.json` (committed).
- Outputs: `docs/graph/{nodes,edges}.jsonl` (gitignored) + `docs/graph/index.json` (committed for cache-busting).
- `yarn graphify:validate` checks both the JSONL files against the schemas and verifies every edge endpoint resolves.
