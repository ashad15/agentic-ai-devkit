---
name: notion-contract-loader
description: >-
  Loads any Notion page via read-only Notion MCP, classifies it (scope, api_contract, mixed, other),
  applies freshness checks, and emits a purified summary for planner/reviewer. Use for /from-notion or when
  the user links a Notion RFC, contract, scope page, or general doc.
---

# notion-contract-loader

## Preconditions

- [docs/workflow/mcp-allowlist.md](docs/workflow/mcp-allowlist.md) — Notion **read-only**; no page writes.
- [docs/workflow/intake-readonly-contract.md](docs/workflow/intake-readonly-contract.md).

## Steps

1. Resolve **page URL or page id** from user input.
2. Read page via **Notion MCP (read-only)**. Record `fetched_at` and, if visible, **last_edited_time** as `doc_version_or_last_edited_at`.
3. **Classify doc kind** (required before extraction). Set `doc_kind` to exactly one of:
   - `scope` — product scope, PRD, RFC, requirements, acceptance criteria, in/out of scope.
   - `api_contract` — HTTP/API surface: method + path, request/response shapes, auth, status/error payloads.
   - `mixed` — strong signals for **both** scope and API contract on the same page.
   - `other` — status/ops/wiki content that is not primary scope or API contract (e.g. scrum updates, meeting notes, runbooks, team calendars).
4. **Classification heuristics** (use title + purified body; do not guess from URL alone):
   - **`api_contract`:** patterns like `GET|POST|PUT|PATCH|DELETE` + path (`/api/`, `/v1/`), OpenAPI/Swagger, request body, response schema, status codes, auth headers, error shapes.
   - **`scope`:** acceptance criteria, user stories, requirements, milestones/deliverables, in scope / out of scope, RFC/PRD/spec language, must/should requirement lists.
   - **`other`:** scrum, standup, sprint, release cadence, weekly updates, meeting notes, retros, POD updates, operational runbooks without product/API contract structure.
   - **`mixed`:** page has substantive sections for both scope/requirements **and** API endpoints/schemas.
   - If ambiguous, prefer `other` and add a bullet under `risks_and_unknowns`; set `doc_kind_confidence: low`.
5. **Freshness rule:** if `last_edited_time` (or equivalent) is older than the task’s stated freshness window (default **7 days** unless task specifies), flag `stale_doc: true` and recommend re-fetch or human confirmation. For `other` docs (e.g. rolling scrum logs), freshness applies to the **latest dated section**, not the page root alone.
6. **Purify** per [docs/workflow/intake-tooling-appendix.md](docs/workflow/intake-tooling-appendix.md) §1 patterns (emails, tokens, long tables → short bullet extractions).
7. **Extract by doc kind** (short bullets only — never paste full page):
   - **`scope` or `mixed`:** `scope_bullets` — requirements, AC, in/out of scope, deliverables.
   - **`api_contract` or `mixed`:** `api_surface_bullets` — endpoints (method + path), auth, error shapes (one line each).
   - **`other`:** `summary_bullets` — operational/status facts from the latest relevant section (e.g. most recent dated toggle).
   - **All kinds:** `open_questions` when the page leaves decisions unresolved.
8. Propose **`suggested_graph_queries`** when scope or API hints map to repo features (e.g. `yarn graphify:query find <keyword>`, `api-callers GET /path`).

## Output template

```yaml
intake_command: from-notion
intake_subject: "<url-or-id>"
sources_read: ["notion:<id>"]
fetched_at: "<ISO>"
doc_version_or_last_edited_at: "<from Notion when available>"
doc_kind: scope | api_contract | mixed | other
doc_kind_confidence: high | low
doc_kind_rationale: "<one line — why this classification>"
stale_doc: false
purification_applied: true
scope_bullets: []          # when doc_kind is scope or mixed
api_surface_bullets: []    # when doc_kind is api_contract or mixed
summary_bullets: []        # when doc_kind is other (or high-level page summary for any kind)
open_questions: []
risks_and_unknowns: []
suggested_graph_queries: []
mismatches_to_verify_in_repo: []
forbidden_actions:
  - "No Notion writes."
```

## MUST NOT

- Create or update Notion pages from the agent.
- Assume every Notion page is an API contract or scope doc — always run step 3 classification first.
