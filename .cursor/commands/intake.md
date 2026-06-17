# 1. `/intake` — depth-1 read-only crawl (Jira / Notion / Figma / Google Sheets)

## 2. Input

{{input}}

Expect **one HTTP(S) URL**. Multiple URLs or none → ask once or return `needs_info`.

## 3. Contract

a. Read-only per [intake-readonly-contract.md](../../docs/workflow/intake/intake-readonly-contract.md) + [mcp-allowlist.md](../../docs/workflow/intake/mcp-allowlist.md).
b. Follow [`intake-loader`](../skills/intake-loader/SKILL.md) end-to-end (allowlist, depth rule, caps, purification, output template).

## 4. Behavior (summary — detail owned by the skill)

a. Figma URL anywhere → [figma-design-spec-loader](../skills/figma-design-spec-loader/SKILL.md) deep fetch first (Priority 1).
b. Sheet URL anywhere → [google-sheet-context-loader](../skills/google-sheet-context-loader/SKILL.md) → `docs/workflow/intake/<task_id>-sheet-intake.json` (section headings discovered; orchestrated context selects one section).
c. Fetch + purify the root; extract outbound links from the **root only**; fetch each child once (max 15).
d. Emit the intake-loader output template merged with Figma/Sheet fields when linked.

## 5. Coexistence

a. `/from-*` commands stay as single-source shortcuts; `/intake` = one entry link + one hop.
b. Under `/t`, the orchestrator runs STEP 0a itself and reuses a prior `/intake` brief when the root URL matches ([`t.md`](t.md)).

## 6. Stop conditions

a. MCP unavailable → `needs_info` + ask for a sanitized paste per child system.
b. Host not in allowlist → list under `unfollowed_links` / `skipped_links`; never fetch.

## 7. Save context bundle (mandatory)

a. Write purified intake to `jira-intake.json`, `figma-intake.json`, and/or `notion-intake.json` (per sources fetched).
b. Run `yarn context:create --slug <slug> --task-id <slug> [--jira-intake|--figma-intake|--notion-intake <path>]`.
c. Report: **Context id `<n>` — resume with `/from-context <n>`**.
