---
name: notion-contract-loader
description: >-
  Loads any Notion page via read-only Notion MCP, classifies it (scope, api_contract, mixed, other),
  applies freshness checks, and emits a purified summary for planner/reviewer. Use for /from-notion or when
  the user links a Notion RFC, contract, scope page, or general doc.
---

# 1. notion-contract-loader

## 2. Preconditions

a. [mcp-allowlist.md](../../../docs/workflow/intake/mcp-allowlist.md) — Notion read-only; no page writes.
b. [intake-readonly-contract.md](../../../docs/workflow/intake/intake-readonly-contract.md).

## 3. Steps

a. Resolve the **page URL or id** from user input.
b. Read via Notion MCP (read-only); record `fetched_at` and, when visible, `last_edited_time` as `doc_version_or_last_edited_at`.
c. **Classify `doc_kind`** (required before extraction; use title + purified body, never URL alone):
   i. `scope` — PRD, RFC, requirements, AC, in/out of scope, user stories, milestones.
   ii. `api_contract` — HTTP method + path, OpenAPI/Swagger, request/response shapes, status codes, auth headers, error shapes.
   iii. `mixed` — substantive sections for both scope and API contract.
   iv. `other` — scrum/standup updates, meeting notes, retros, runbooks, calendars.
   v. Ambiguous → prefer `other`, add a `risks_and_unknowns` bullet, set `doc_kind_confidence: low`.
d. **Freshness:** `last_edited_time` older than the task's window (default **7 days**) → `stale_doc: true`; recommend re-fetch or human confirmation. For `other` docs (rolling logs), apply to the latest dated section.
e. **Purify** via `intakePurify.js` patterns (emails, tokens; long tables → short bullets).
f. **Extract by kind** (short bullets only — never the full page):
   i. `scope` / `mixed` → `scope_bullets`.
   ii. `api_contract` / `mixed` → `api_surface_bullets` (one line each).
   iii. `other` → `summary_bullets` from the latest relevant section.
   iv. All kinds → `open_questions` when decisions are unresolved.
g. Propose `suggested_graph_queries` when scope/API hints map to repo features.

## 4. Output template

```yaml
intake_command: from-notion
intake_subject: "<url-or-id>"
sources_read: ["notion:<id>"]
fetched_at: "<ISO>"
doc_version_or_last_edited_at: "<from Notion when available>"
doc_kind: scope | api_contract | mixed | other
doc_kind_confidence: high | low
doc_kind_rationale: "<one line>"
stale_doc: false
purification_applied: true
scope_bullets: []          # scope or mixed
api_surface_bullets: []    # api_contract or mixed
summary_bullets: []        # other (or high-level summary)
open_questions: []
risks_and_unknowns: []
suggested_graph_queries: []
mismatches_to_verify_in_repo: []
forbidden_actions:
  - "No Notion writes."
```

## 5. MUST NOT

a. Create or update Notion pages from the agent.
b. Assume every page is a contract or scope doc — always classify first (step 3c).
