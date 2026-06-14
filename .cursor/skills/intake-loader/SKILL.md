---
name: intake-loader
description: >-
  Read-only depth-1 intake from a single URL (Jira, Notion, Figma, or Google Sheets): fetch root, extract outbound links only from the root body,
  fetch each linked Jira/Notion/Figma child once (no link following inside children). Caps, dedupe, purification. Use when the user runs /intake, when /t TASK embeds an in-scope URL (see .cursor/commands/t.md STEP 0a), or pastes one canonical product link.
---

# 1. intake-loader — `/intake` (depth-1, four systems)

## 2. Preconditions

a. [mcp-allowlist.md](../../../docs/workflow/intake/mcp-allowlist.md) + [intake-readonly-contract.md](../../../docs/workflow/intake/intake-readonly-contract.md) — read-only MCP only.
b. Figma MCP setup: [AGENTS.md](../../../AGENTS.md).
c. Purification patterns: `tools/intake/intakePurify.js` ([intake-tooling-appendix.md](../../../docs/workflow/intake/intake-tooling-appendix.md)).

## 3. In-scope hosts (root or child)

a. Jira/Atlassian: `*.atlassian.net`, Jira browse/issue URLs, Atlassian-hosted Confluence pages.
b. Notion: `notion.so`, `*.notion.site` (custom domains → `needs_info` if unknown).
c. Figma: `figma.com`, `*.figma.com`.
d. Google Sheets: `docs.google.com/spreadsheets/`.
e. Out of scope (Bitbucket, Sentry, Datadog, generic web) → `unfollowed_links`, never fetched.

## 4. Specialized loaders (delegate, don't duplicate)

a. Any Figma URL (root or child, deduped) → [figma-design-spec-loader](../figma-design-spec-loader/SKILL.md) **first** (owns Priority 1 + deep fetch). Jira root with embedded Figma link → Figma deep fetch before summarizing the root. Never emit intake with only a shallow Figma root fetch.
b. Any Sheet URL → [google-sheet-context-loader](../google-sheet-context-loader/SKILL.md): `full` for standalone `/intake`, `orchestrated` from `/t` with TASK context. Chat brief = counts + top P1 summaries only.

## 5. Depth rule (strict)

a. **Root:** fetch exactly one URL; normalize. Not HTTP(S) or ambiguous → `needs_info`.
b. **Extract links** from root content only; collect absolute `https://` links.
c. **Classify:** keep only in-scope hosts (§3); dedupe by normalized URL.
d. **Children:** fetch each kept URL at most once, read-only, then purify. Figma children → deep loader; Sheet children → sheet loader. Never parse child bodies for further links (no depth 2+).
e. **Caps:** hard stop after **15** child fetches; remainder → `skipped_links` (`cap_exceeded`). Exception: Figma deep fetch may use up to **40** `get_figma_data` calls per file (per its skill), outside the 15-child cap.

## 6. Purification

a. Run all narrative fields through `purifyText` / `purifyDeep` discipline (emails, tokens, secret patterns, ~8k cap per chunk).
b. Never paste raw MCP JSON into the planner handoff; summaries only.

## 7. Output template (paste into `/t`)

```yaml
intake_command: intake
intake_subject: "<root-url>"
sources_read: ["<root-url>", "<child-url-1>"]
fetched_at: "<ISO-8601>"
purification_applied: true
root:
  kind: jira | notion | figma | sheet
  summary_bullets: ["<fact>"]
  acceptance_criteria_bullets: []   # when root is Jira-like
children:
  - url: "<child-url>"
    kind: jira | notion | figma | sheet
    summary_bullets: ["<one line each>"]
unfollowed_links: []    # in-scope hosts not fetched
skipped_links: []       # over cap or blocked
suggested_graph_queries: ["yarn graphify:query find <token>"]
forbidden_actions:
  - "No Jira / Notion / Figma / Google Sheet writes."
  - "Do not recurse past depth 1."
```

## 8. MUST NOT

a. Follow links inside a child document.
b. Exceed the child cap without listing skips.
c. Call write APIs on Jira, Notion, Figma, or Google Sheets.

## 9. Relation to other commands

a. `/from-*` commands remain single-source shortcuts; `/intake` = one URL + one hop.
b. [intake-cross-platform-resolver.md](../../../docs/workflow/intake/intake-cross-platform-resolver.md) stays Jira-primary for `/from-jira`; this skill is URL-agnostic depth-1.
