# `/from-figma` — read-only design intake

## Input

{{input}}

Expect a **Figma frame URL** (or file + node reference). If missing, ask once.

## Contract

- **Read-only** Figma. No canvas/file writes.
- Skill: [`.cursor/skills/figma-design-spec-loader/SKILL.md`](../skills/figma-design-spec-loader/SKILL.md)
- Policies: [docs/workflow/mcp-allowlist.md](../../docs/workflow/mcp-allowlist.md)
- **MCP:** [AGENTS.md](../../AGENTS.md) — **Framelink-Figma** + `FIGMA_API_KEY` in `~/.cursor/mcp.json`.

## Actions

1. Fetch design tokens / component names via Figma MCP (read); purify.
2. Map to `design-system` / SCSS conventions per `.cursor/rules/dashboard-conventions.mdc`.
3. Suggest `yarn graphify:query find <Name>` for likely components.
4. Emit figma-design-spec-loader **output template** with `intake_command: from-figma`.
