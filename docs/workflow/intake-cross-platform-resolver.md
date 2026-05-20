# Cross-platform link resolver (read-only)

**Purpose:** Given a primary external key (usually a **Jira issue key**), produce a **single planner-oriented bundle** listing linked design, contracts, observability signals, and opaque PR links — all **purified** (see `tools/intake/intakePurify.js` and loader skills). **Bitbucket PRs** are listed only; they are **not** fetched via MCP (see [mcp-allowlist.md](mcp-allowlist.md)).

**Note:** For a **single URL** and **depth-1** Jira/Notion/Figma only (no link extraction inside child pages), use **`/intake`** and [`.cursor/skills/intake-loader/SKILL.md`](../../.cursor/skills/intake-loader/SKILL.md) instead; this doc stays **Jira-primary** for `/from-jira` flows.

## Inputs

- `primary_key` — e.g. `PROJ-123` (Jira) or a Notion URL or Figma URL when that command is primary.

## Steps (agents)

1. **Fetch primary** via the correct read-only MCP (see [mcp-allowlist.md](mcp-allowlist.md)).
2. **Extract links** from the purified summary only (issue description, custom fields, Confluence links, Notion URLs, Figma URLs, Sentry issue links, Datadog links). **Bitbucket PR URLs** — record in `links` only; do **not** fetch via Bitbucket MCP.
3. **Fetch each linked artifact** for Notion, Figma, Confluence (Atlassian), Sentry, and Datadog (read-only), purify each return.
4. **Emit `planner_brief`** — markdown or JSON with:
   - `summary_bullets` (max 12)
   - `acceptance_criteria_bullets` (paraphrased)
   - `links` — `{ type, ref, fetched_at }[]` without secrets
   - `suggested_graph_queries` — concrete `yarn graphify:query ...` lines for repo work
5. **Graph** — baseline from **`yarn graphify`** (code). When **`yarn graphify:enrich`** is wired, optional merge of purified external nodes into `docs/graph/` follows schema in `docs/graph/schema/`; until then keep external context in the planner brief only.

## Reserved: graph edge conventions (enrichment)

When enrichment is implemented, edge kinds in `docs/graph/schema/edge.schema.json` include `tracked_by`, `references_design`, `documented_by`, `monitored_by`, `proposed_by`, `links_to`. External nodes require `fetched_at` and short `attrs` only.
