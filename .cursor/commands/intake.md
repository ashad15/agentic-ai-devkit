# `/intake` — depth-1 read-only crawl (Jira / Notion / Figma / Google Sheets)

## Input

{{input}}

Expect **one HTTP(S) URL** (Jira issue, Notion page, Figma file/frame, or Google Sheet). If multiple URLs or no URL, ask once or return `needs_info`.

## Contract

- **Read-only.** No writes to Jira, Notion, Figma, or Google Sheets.
- Follow skill: [`.cursor/skills/intake-loader/SKILL.md`](../skills/intake-loader/SKILL.md)
- Policy: [docs/workflow/mcp-allowlist.md](../../docs/workflow/mcp-allowlist.md), [docs/workflow/intake-readonly-contract.md](../../docs/workflow/intake-readonly-contract.md)

## Behavior (summary)

1. **Figma Priority 1:** Any Figma URL (root or linked) → [figma-design-spec-loader](../skills/figma-design-spec-loader/SKILL.md) **deep fetch first** (every in-scope section/frame). Figma is authoritative for UI.
2. **Google Sheets:** Any sheet URL (root or linked) → [google-sheet-context-loader](../skills/google-sheet-context-loader/SKILL.md) tier-capped extraction → `docs/workflow/sheet-intake.json`.
3. Fetch and purify the **root** URL (Jira/Notion after Figma when ticket links design).
4. Extract outbound links **only from the root document** (not from children).
5. Fetch each child Jira/Notion/Sheet link once (max **15**); Figma children use deep fetch, not shallow.
6. Emit intake-loader **output template** merged with Figma/Sheet fields when linked.

## Coexistence

- **`/from-jira`**, **`/from-notion`**, **`/from-figma`**, **`/from-sheet`** stay as single-source commands when you already know the system.
- Use **`/intake`** when you have **one entry link** and want **one hop** of related Jira/Notion/Figma/Sheet context only.
- **`/t …`** — if the TASK body includes in-scope URLs, the orchestrator runs **0a-F**, **0a-S**, and **0a** before graph loading (see [`t.md`](t.md)); explicit **`/intake`** in the same thread is **reused** when the root URL matches.

## Stop conditions

- MCP unavailable → `needs_info` + ask for sanitized paste per child system.
- Host not in allowlist → list under `unfollowed_links` / `skipped_links`, do not fetch.
