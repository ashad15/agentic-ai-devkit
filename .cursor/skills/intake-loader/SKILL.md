---
name: intake-loader
description: >-
  Read-only depth-1 intake from a single URL (Jira, Notion, Figma, or Google Sheets): fetch root, extract outbound links only from the root body,
  fetch each linked Jira/Notion/Figma child once (no link following inside children). Caps, dedupe, purification. Use when the user runs /intake, when /t TASK embeds an in-scope URL (see .cursor/commands/t.md STEP 0a), or pastes one canonical product link.
---

# intake-loader — `/intake` (depth-1, four systems)

## Preconditions

- [docs/workflow/mcp-allowlist.md](../../../docs/workflow/mcp-allowlist.md) — read-only MCP only.
- [docs/workflow/intake-readonly-contract.md](../../../docs/workflow/intake-readonly-contract.md).
- Figma URLs via MCP: [AGENTS.md](../../../AGENTS.md) (Framelink + `FIGMA_API_KEY`).
- Purification patterns: [tools/intake/intakePurify.js](../../../tools/intake/intakePurify.js) (or [docs/workflow/intake-tooling-appendix.md](../../../docs/workflow/intake-tooling-appendix.md)).

## Supported roots and children

Only these hosts/patterns are **in scope** for fetch (root or child):

- **Jira / Atlassian:** e.g. `*.atlassian.net`, typical Jira browse/issue URLs, Confluence page URLs that are clearly Atlassian-hosted (same read-only policy as Jira skill — **no writes**).
- **Notion:** `notion.so`, `*.notion.site` (adjust if your workspace uses a custom domain — document in `needs_info` if unknown).
- **Figma:** `figma.com`, `*.figma.com`.
- **Google Sheets:** `docs.google.com/spreadsheets/` (read-only; tier-capped extraction per [google-sheet-context-loader](../google-sheet-context-loader/SKILL.md) — **never** store full sheet in intake brief).

**Out of scope for this skill:** Bitbucket, Sentry, Datadog, generic web — list URLs under `unfollowed_links` without fetching (unless user explicitly expands scope later).

## Figma Priority 1 (when any Figma URL appears)

If the root or extracted children include **any** Figma URL:

1. Run [figma-design-spec-loader](../figma-design-spec-loader/SKILL.md) **first** (deep fetch all in-scope sections/frames) on **each distinct** Figma URL (deduped).
2. **Figma is authoritative** for UI; Jira/Notion children supply metadata and contracts only.
3. Do **not** emit intake with only a shallow Figma root fetch.

If root is **Jira** with an embedded Figma link: **Figma deep fetch before** summarizing the Jira root.

If root or child is a **Google Sheet**: run [google-sheet-context-loader](../google-sheet-context-loader/SKILL.md) — **`full`** mode for standalone `/intake`, **`orchestrated`** when invoked from `/t` with TASK context. Write `docs/workflow/sheet-intake.json`; chat brief gets counts + top P1 summaries only.

## Depth rule (strict)

1. **Root:** Fetch exactly one URL from user input. Normalize (trim, single URL). If not HTTP(S) or ambiguous, return `needs_info`.
2. **Extract links:** From **root content only** (description, body, visible text / MCP-rendered fields). Collect absolute `https://` links.
3. **Classify:** Keep only links matching Jira/Notion/Figma/**Google Sheets** allowlist above. Dedupe by normalized URL.
4. **Children:** Fetch each kept URL **at most once**, **read-only**, then **purify**. Figma children use **figma-design-spec-loader** (deep), not a single shallow MCP call. Sheet children use **google-sheet-context-loader** (tier-capped). Do **not** parse child bodies for further links (no depth 2+).
5. **Caps:** Hard stop after **15** child fetches; remaining URLs go in `skipped_links` with reason `cap_exceeded`. **Exception:** Figma deep fetch may use up to **40** `get_figma_data` calls per file per [figma-design-spec-loader](../figma-design-spec-loader/SKILL.md) (counts toward work, not the 15 child URL cap for link following).

## Purification

- Run all narrative fields through the same redaction/size discipline as `purifyText` / `purifyDeep` (emails, bearer tokens, stripe/aws/github patterns, length cap ~8k per chunk).
- Never paste raw MCP JSON into the planner handoff; summaries only.

## Output template (paste into `/t`)

```yaml
intake_command: intake
intake_subject: "<root-url>"
sources_read:
  - "<root-url>"
  - "<child-url-1>"
fetched_at: "<ISO-8601>"
purification_applied: true
root:
  kind: jira | notion | figma | sheet
  summary_bullets:
    - "<fact>"
  acceptance_criteria_bullets: []   # populate when root is Jira-like
children:
  - url: "<child-url>"
    kind: jira | notion | figma | sheet
    summary_bullets:
      - "<one line each>"
unfollowed_links: []    # in-scope hosts not fetched (optional)
skipped_links: []       # over cap or blocked (optional)
suggested_graph_queries:
  - "yarn graphify:query find <token>"
forbidden_actions:
  - "No Jira / Notion / Figma / Google Sheet writes."
  - "Do not recurse past depth 1 (no links from child pages)."
```

## MUST NOT

- Follow links inside a **child** document.
- Exceed child cap without listing skips.
- Call write APIs on Jira, Notion, Figma, or Google Sheets.

## Relation to other commands

- **`/from-jira`**, **`/from-notion`**, **`/from-figma`**, **`/from-sheet`** remain **single-source** shortcuts. **`/intake`** is for “I have one URL; pull root + one hop of Jira/Notion/Figma/Sheet links only.”
- [intake-cross-platform-resolver.md](../../../docs/workflow/intake-cross-platform-resolver.md) stays oriented to **Jira-primary** flows for `/from-jira`; this skill is **URL-agnostic** depth-1.
