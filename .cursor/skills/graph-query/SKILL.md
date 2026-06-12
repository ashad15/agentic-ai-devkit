---
name: graph-query
description: Query the typed code graph at docs/graph/ before grep. Use for impact analysis, redux flow, route-to-component, api callers, dispatch tracing, and feature subgraphs.
---

# 1. graph-query — read the codebase as a graph

a. Owns query **mechanics** (subcommands, kinds, limits).
b. Policy (when to query, `query_id` evidence, freshness, fallback): [`graph-first.mdc`](../../rules/graph-first.mdc).

## 2. Usage

a. `yarn graphify` — build/refresh; `yarn graphify:query <subcommand> [...args]` — query.
b. Add `--pretty` for scannable output; default JSON is what goes into stage handoffs.
c. Sanity check: `yarn graphify:query list-kinds`.

## 3. Subcommand reference

| Subcommand | Args | Returns |
|------------|------|---------|
| `list-kinds` | — | counts of node and edge kinds |
| `find` | `<substring>` | nodes whose id or label contains the substring |
| `show` | `<node_id>` | the node + incoming and outgoing edges |
| `impact` | `<node_id> [depth=3]` | transitive **dependents** (reverse edges) |
| `trace-dispatch` | `<ACTION_TYPE \| actionCreatorName>` | files dispatching the type or matching creators |
| `redux-flow` | `<reducerKey>` | subscribing selectors + files reading them |
| `api-callers` | `<METHOD> <path>` | files calling `_axios.<method>(path)` |
| `route` | `<pathPrefix>` | routes with the prefix + target component files |
| `subgraph` | `<feature>` | every node + edge tagged with that feature |
| `design-of` / `owners-of` | `<component>` / `<file>` | **stubs** — `[]` until `yarn graphify:enrich` is wired |

## 4. Node and edge kinds

a. Code nodes: `file`, `feature`, `component`, `hook`, `function`, `reducer`, `action_type`, `action_creator`, `selector`, `route`, `api_endpoint`.
b. Code edges: `imports`, `renders`, `calls`, `dispatches`, `subscribes_to`, `reads_from`, `writes_to`, `defined_in`, `routes_to`, `calls_endpoint`, `contains`.
c. External nodes/edges (via `yarn graphify:enrich` when implemented): `jira_issue`, `notion_page`, `figma_frame`, `sentry_issue`, `datadog_monitor`, `bitbucket_pr`; `references_design`, `tracked_by`, `monitored_by`, `documented_by`, `proposed_by`, `links_to`.

## 5. Limits (static structure only — not captured)

a. Runtime conditional dispatching where the action type is computed.
b. HOC wiring resolvable only by reading the file.
c. String-keyed dynamic `useSelector` lookups.
d. Non-React module behaviors.
e. Empty-result fallback rule: [`graph-first.mdc`](../../rules/graph-first.mdc) §3.

## 6. Maintenance

a. Source of truth: `tools/graphify/`; schemas: `docs/graph/schema/` (committed); outputs: `docs/graph/{nodes,edges}.jsonl` (gitignored) + `index.json` (committed).
b. `yarn graphify:validate` checks JSONL against schemas and that every edge endpoint resolves.
c. Read-only intake commands complement the graph — purified briefs + suggested queries, never a replacement.
