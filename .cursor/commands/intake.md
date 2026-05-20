# `/intake` — depth-1 read-only crawl (Jira / Notion / Figma)

## Input

{{input}}

Expect **one HTTP(S) URL** (Jira issue, Notion page, or Figma file/frame). If multiple URLs or no URL, ask once or return `needs_info`.

## Contract

- **Read-only.** No writes to Jira, Notion, or Figma.
- Follow skill: [`.cursor/skills/intake-loader/SKILL.md`](../skills/intake-loader/SKILL.md)
- Policy: [docs/workflow/mcp-allowlist.md](../../docs/workflow/mcp-allowlist.md), [docs/workflow/intake-readonly-contract.md](../../docs/workflow/intake-readonly-contract.md)

## Behavior (summary)

1. Fetch and purify the **root** URL.
2. Extract outbound links **only from the root document** (not from children).
3. Fetch each link that is clearly **Jira, Notion, or Figma** — **once each**, deduped, max **15** children; **do not** follow links inside those child pages.
4. Emit the **output template** from the intake-loader skill (`intake_command: intake`, `root` + `children`).

## Coexistence

- **`/from-jira`**, **`/from-notion`**, **`/from-figma`** stay as single-source commands when you already know the system.
- Use **`/intake`** when you have **one entry link** and want **one hop** of related Jira/Notion/Figma context only.
- **`/t …`** — if the TASK body includes an in-scope URL, the orchestrator runs the **same** depth-1 intake as this command in **STEP 0a** before graph loading (see [`t.md`](t.md)); explicit **`/intake`** in the same thread is **reused** when the root URL matches.

## Stop conditions

- MCP unavailable → `needs_info` + ask for sanitized paste per child system.
- Host not in allowlist → list under `unfollowed_links` / `skipped_links`, do not fetch.
