---
name: notion-contract-loader
description: >-
  Loads Notion scope or API contract pages via read-only Notion MCP, applies freshness checks,
  and emits a purified contract summary for planner/reviewer. Use for /from-notion or when the user links a Notion RFC, contract, or scope page.
---

# notion-contract-loader

## Preconditions

- [docs/workflow/mcp-allowlist.md](docs/workflow/mcp-allowlist.md) — Notion **read-only**; no page writes.
- [docs/workflow/intake-readonly-contract.md](docs/workflow/intake-readonly-contract.md).

## Steps

1. Resolve **page URL or page id** from user input.
2. Read page via **Notion MCP (read-only)**. Record `fetched_at` and, if visible, **last_edited_time** as `doc_version_or_last_edited_at`.
3. **Freshness rule:** if the contract is older than the task’s stated freshness window (default **7 days** unless task specifies), flag `stale_contract: true` and recommend re-fetch or human confirmation.
4. **Purify** per [docs/workflow/intake-tooling-appendix.md](docs/workflow/intake-tooling-appendix.md) §1 patterns (emails, tokens, long tables → short bullet extractions).
5. Extract **API surface** if applicable: endpoints (method + path), auth requirements, error shapes — as **short bullets**, not full page copy.

## Output template

```yaml
intake_command: from-notion
intake_subject: "<url-or-id>"
sources_read: ["notion:<id>"]
fetched_at: "<ISO>"
doc_version_or_last_edited_at: "<from Notion when available>"
purification_applied: true
contract_summary_bullets:
  - "<requirement>"
api_surface_bullets:
  - "GET /example — <one line>"
mismatches_to_verify_in_repo: []
forbidden_actions:
  - "No Notion writes."
```

## MUST NOT

- Create or update Notion pages from the agent.
