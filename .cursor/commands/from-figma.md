# `/from-figma` — Priority-1 deep design intake

## Input

{{input}}

Expect a **Figma frame URL** (or file + node reference). If missing, ask once.

## Contract

- **Priority 1** — Figma is authoritative over Jira, Notion, and other text sources for all UI/UX facts.
- **Read-only** Figma. No canvas/file writes.
- **Deep fetch mandatory** — every in-scope section and frame must be fetched; shallow root-only pass is non-compliant.
- Skill: [`.cursor/skills/figma-design-spec-loader/SKILL.md`](../skills/figma-design-spec-loader/SKILL.md) (follow end-to-end).
- Policies: [docs/workflow/mcp-allowlist.md](../../docs/workflow/mcp-allowlist.md)
- **MCP:** [AGENTS.md](../../AGENTS.md) — **Framelink-Figma** + `FIGMA_API_KEY` in `~/.cursor/mcp.json`.

## Actions

1. Run **figma-design-spec-loader** (Phase A → B → C).
2. Write **`docs/workflow/figma-intake.json`** (schema: `docs/workflow/schemas/figma-intake.schema.json`).
3. Map to `design-system` / SCSS conventions per `.cursor/rules/general-conventions.mdc`.
4. Suggest `yarn graphify:query find <Name>` for likely components.

## Stop conditions

- Missing MCP / API key → `figma_status: needs_info`; do not substitute Jira or screenshots.
