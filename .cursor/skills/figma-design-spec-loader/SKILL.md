---
name: figma-design-spec-loader
description: >-
  Loads Figma Dev Mode specs via read-only Figma MCP and maps tokens/components to design-system usage.
  Use for /from-figma or when the user shares a Figma frame URL for UI work.
---

# figma-design-spec-loader

## Preconditions

- [docs/workflow/mcp-allowlist.md](docs/workflow/mcp-allowlist.md) — Figma **read-only**; no canvas edits.
- [docs/workflow/intake-readonly-contract.md](docs/workflow/intake-readonly-contract.md).
- **Figma MCP (URL → REST):** **Framelink Figma** + **`FIGMA_API_KEY`** in `~/.cursor/mcp.json`. [AGENTS.md](../../../AGENTS.md).

## Steps

1. Parse **frame / file URL**; refuse if the input is not a URL or known id format (return `needs_info`).
2. Fetch **read-only** design context (variables, component names, layout notes) via Figma MCP.
3. **Purify:** strip embed HTML, comments with PII, image blobs; cap text **~8k chars**; keep **token names + component names** as the valuable payload.
4. Map to repo conventions: prefer **`design-system`** imports and existing SCSS variables per [.cursor/rules/dashboard-conventions.mdc](.cursor/rules/dashboard-conventions.mdc).
5. Emit **compliance checklist** for implementer: typography, spacing, radius, color tokens (pass/fail unknowns explicitly).

## Output template

```yaml
intake_command: from-figma
intake_subject: "<figma-url>"
sources_read: ["figma:<fileKey>/<nodeId>"]
fetched_at: "<ISO>"
purification_applied: true
design_tokens_and_components:
  - "<tokenOrComponent> — <intended usage>"
compliance_checklist:
  - "<check>"
suggested_graph_queries:
  - "yarn graphify:query find <ComponentName>"
forbidden_actions:
  - "No Figma canvas or file writes."
```

## MUST NOT

- Apply edits in Figma or use any write-capable Figma tool.
