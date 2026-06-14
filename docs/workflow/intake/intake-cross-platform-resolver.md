# 1. Cross-platform link resolver (read-only)

a. Given a primary external key (usually a **Jira issue key**), produce one planner-oriented bundle of linked design, contracts, observability signals, and opaque PR links — all purified.
b. For a single URL with depth-1 crawl use `/intake` + [intake-loader](../../../.cursor/skills/intake-loader/SKILL.md); this doc stays Jira-primary.

## 2. Inputs

a. `primary_key` — Jira key, or a Notion/Figma URL when that command is primary.

## 3. Steps (agents)

a. **Discover Figma links** from the primary (or a minimal read just to extract links); each Figma URL → [figma-design-spec-loader](../../../.cursor/skills/figma-design-spec-loader/SKILL.md) first (owns Priority 1 + deep fetch).
b. **Fetch primary** via the correct read-only MCP ([mcp-allowlist.md](mcp-allowlist.md)) — Jira/Notion after Figma when linked.
c. **Extract links** from the purified summary (Notion, Confluence, Sentry, Datadog, Google Sheets); Bitbucket PR URLs → `links` only, no MCP.
d. **Fetch each remaining linked artifact** read-only + purify:
   i. Never shallow-fetch Figma again.
   ii. Sheets → [google-sheet-context-loader](../../../.cursor/skills/google-sheet-context-loader/SKILL.md) (tier-capped `intake/<task_id>-sheet-intake.json` only; **section-first** when orchestrated context is present).
e. **Emit `planner_brief`** with:
   i. `figma_priority: 1` when Figma ran; `acceptance_criteria_from_figma` / `figma_frames_fetched` required when linked.
   ii. `sheet_fetch_complete` / `priority_extracted` summary when Sheets linked.
   iii. `summary_bullets` (max 12; Jira metadata when Figma present); `acceptance_criteria_bullets` (Figma first, Jira supplement).
   iv. `links` — `{ type, ref, fetched_at }[]` without secrets.
   v. `suggested_graph_queries` — concrete `yarn graphify:query ...` lines.
f. **Graph** — baseline from `yarn graphify` (code only); when `yarn graphify:enrich` is wired, purified external nodes may merge per `docs/graph/schema/`; until then external context stays in the brief.

## 4. Reserved: enrichment edge conventions

a. Edge kinds (`docs/graph/schema/edge.schema.json`): `tracked_by`, `references_design`, `documented_by`, `monitored_by`, `proposed_by`, `links_to`.
b. External nodes require `fetched_at` + short `attrs` only.
