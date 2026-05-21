# `/intake` — depth-1 read-only crawl (Jira / Notion / Figma)

## Input

{{input}}

Expect **one HTTP(S) URL** (Jira issue, Notion page, or Figma file/frame). If multiple URLs or no URL, ask once or return `needs_info`.

## Contract

- **Read-only.** No writes to Jira, Notion, or Figma.
- Follow skill: [`.cursor/skills/intake-loader/SKILL.md`](../skills/intake-loader/SKILL.md)
- Policy: [docs/workflow/mcp-allowlist.md](../../docs/workflow/mcp-allowlist.md), [docs/workflow/intake-readonly-contract.md](../../docs/workflow/intake-readonly-contract.md)

## Behavior (summary)

1. **Figma Priority 1:** Any Figma URL (root or linked) → [figma-design-spec-loader](../skills/figma-design-spec-loader/SKILL.md) **deep fetch first** (every in-scope section/frame). Figma is authoritative for UI.
2. Fetch and purify the **root** URL (Jira/Notion after Figma when ticket links design).
3. Extract outbound links **only from the root document** (not from children).
4. Fetch each child Jira/Notion link once (max **15**); Figma children use deep fetch, not shallow.
5. Emit intake-loader **output template** merged with Figma fields (`figma_frames_fetched`, `acceptance_criteria_from_figma`, etc.).

## Coexistence

- **`/from-jira`**, **`/from-notion`**, **`/from-figma`** stay as single-source commands when you already know the system.
- Use **`/intake`** when you have **one entry link** and want **one hop** of related Jira/Notion/Figma context only.
- **`/t …`** — if the TASK body includes an in-scope URL, the orchestrator runs the **same** depth-1 intake as this command in **STEP 0a** before graph loading (see [`t.md`](t.md)); explicit **`/intake`** in the same thread is **reused** when the root URL matches.

## Stop conditions

- MCP unavailable → `needs_info` + ask for sanitized paste per child system.
- Host not in allowlist → list under `unfollowed_links` / `skipped_links`, do not fetch.
