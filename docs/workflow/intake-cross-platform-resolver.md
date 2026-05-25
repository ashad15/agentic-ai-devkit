# Cross-platform link resolver (read-only)

**Purpose:** Given a primary external key (usually a **Jira issue key**), produce a **single planner-oriented bundle** listing linked design, contracts, observability signals, and opaque PR links — all **purified** (see `tools/intake/intakePurify.js` and loader skills). **Bitbucket PRs** are listed only; they are **not** fetched via MCP (see [mcp-allowlist.md](mcp-allowlist.md)).

**Note:** For a **single URL** and **depth-1** Jira/Notion/Figma/**Sheet** only (no link extraction inside child pages), use **`/intake`** and [`.cursor/skills/intake-loader/SKILL.md`](../../.cursor/skills/intake-loader/SKILL.md) instead.

**Figma Priority 1:** Whenever a **Figma URL** is discovered (primary input or link from Jira/Notion), run [`.cursor/skills/figma-design-spec-loader/SKILL.md`](../../.cursor/skills/figma-design-spec-loader/SKILL.md) **before** other linked artifacts. Figma is **authoritative** for UI; Jira/Notion are secondary.

**Google Sheets:** Whenever a **`docs.google.com/spreadsheets/`** URL is discovered, run [`.cursor/skills/google-sheet-context-loader/SKILL.md`](../../.cursor/skills/google-sheet-context-loader/SKILL.md) — tier-capped P1–P4 into `docs/workflow/sheet-intake.json`. In `/t`, **all tiers** are filtered to TASK context (strict).

## Inputs

- `primary_key` — e.g. `PROJ-123` (Jira) or a Notion URL or Figma URL when that command is primary.

## Steps (agents)

1. **Discover Figma links** from primary (or minimal primary read to extract links). For each Figma URL → **deep fetch** per figma-design-spec-loader (**first**, Priority 1).
2. **Fetch primary** via the correct read-only MCP (see [mcp-allowlist.md](mcp-allowlist.md)) — Jira/Notion **after** Figma when Figma was linked.
3. **Extract links** from purified summary (Notion, Confluence, Sentry, Datadog, **Google Sheets**). **Bitbucket PR URLs** — record in `links` only; no Bitbucket MCP.
4. **Fetch each remaining linked artifact** (Notion, Confluence, Sentry, Datadog, **Sheets**) read-only; purify. Do **not** shallow-fetch Figma again. Sheets → tier-capped `sheet-intake.json` only.
5. **Emit `planner_brief`** — markdown or JSON with:
   - `figma_priority: 1` when Figma ran
   - `acceptance_criteria_from_figma` / `figma_frames_fetched` (required when Figma linked)
   - `sheet_fetch_complete` / `priority_extracted` summary when Sheets linked (read full tiers from `docs/workflow/sheet-intake.json`)
   - `summary_bullets` (max 12; Jira metadata when Figma present)
   - `acceptance_criteria_bullets` (from Figma first; Jira only as supplement)
   - `links` — `{ type, ref, fetched_at }[]` without secrets
   - `suggested_graph_queries` — concrete `yarn graphify:query ...` lines for repo work
6. **Graph** — baseline from **`yarn graphify`** (code). When **`yarn graphify:enrich`** is wired, optional merge of purified external nodes into `docs/graph/` follows schema in `docs/graph/schema/`; until then keep external context in the planner brief only.

## Reserved: graph edge conventions (enrichment)

When enrichment is implemented, edge kinds in `docs/graph/schema/edge.schema.json` include `tracked_by`, `references_design`, `documented_by`, `monitored_by`, `proposed_by`, `links_to`. External nodes require `fetched_at` and short `attrs` only.
