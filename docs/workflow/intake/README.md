# Intake

Purified read-only intake artifacts and contracts.

## Generated artifacts (gitignored)

| File | Source |
|------|--------|
| `<task_id>-figma-intake.json` | [figma-design-spec-loader](../../../.cursor/skills/figma-design-spec-loader/SKILL.md) |
| `<task_id>-sheet-intake.json` | [google-sheet-context-loader](../../../.cursor/skills/google-sheet-context-loader/SKILL.md) |

Schemas: [`../schemas/`](../schemas/) (`figma-intake.schema.json`, `sheet-intake.schema.json`).

## Contracts (this folder)

| File | Purpose |
|------|---------|
| [`intake-readonly-contract.md`](intake-readonly-contract.md) | Read-only intake rules |
| [`mcp-allowlist.md`](mcp-allowlist.md) | MCP read/write policy |
| [`intake-cross-platform-resolver.md`](intake-cross-platform-resolver.md) | Jira-primary linked-artifact resolver |
| [`intake-tooling-appendix.md`](intake-tooling-appendix.md) | Purification + sheet extraction tooling |
