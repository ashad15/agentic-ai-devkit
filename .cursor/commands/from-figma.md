# 1. `/from-figma` — Priority-1 deep design intake

## 2. Input

{{input}}

Expect a **Figma frame URL** (or file + node reference); if missing, ask once.

## 3. Contract

a. Follow [`figma-design-spec-loader`](../skills/figma-design-spec-loader/SKILL.md) end-to-end — it owns Priority 1, read-only, and deep-fetch rules.
b. Policy: [mcp-allowlist.md](../../docs/workflow/intake/mcp-allowlist.md). MCP setup: [AGENTS.md](../../AGENTS.md).

## 4. Actions

a. Run the skill (Phase A → B → C); it writes `docs/workflow/intake/<task_id>-figma-intake.json`.
b. Map findings to `design-system` / SCSS conventions per `general-conventions.mdc`.
c. Suggest `yarn graphify:query find <Name>` for likely components.

## 5. Stop conditions

a. Missing MCP / API key → `figma_status: needs_info`; never substitute Jira or screenshots.

## 6. Save context bundle (mandatory)

a. Write Figma intake to `figma-intake.json` (from `docs/workflow/intake/<task_id>-figma-intake.json` or purified copy).
b. Run `yarn context:create --slug <frame-slug> --task-id <task_id> --figma-intake <path> --source-figma <url>`.
c. Report: **Context id `<n>` — resume with `/from-context <n>`**.
