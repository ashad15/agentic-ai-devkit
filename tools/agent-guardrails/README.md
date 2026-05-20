# Agent handoff guardrails

Machine-runnable checks for **stage handoff JSON**, aligned with `docs/workflow/stage-handoff.schema.json` and `docs/workflow/agent-instructions.md`.

## Commands

| Command | Purpose |
|---------|---------|
| `yarn agent:guardrails` | Smoke: runs `validate-handoff.js` on `docs/workflow/stage-handoff.example.json`. |
| `yarn agent:guardrails:validate-handoff <path>` | Validate one handoff file (repo-relative or absolute). Pipeline stages use this on `docs/workflow/handoffs/<task_id>-<stage>.json`. |

## What `validate-handoff.js` checks

1. **Secrets** — Pattern scan on the raw JSON text (Stripe, AWS keys, GitHub PATs, generic secret-like strings).
2. **Required keys** — Every field listed in `schema.required` in `docs/workflow/stage-handoff.schema.json`.
3. **`evidence_refs`** — Must be an array; each item needs `kind`, `ref`, `captured_at`.
4. **Graph or skip** — Non-empty `graphify_skip_reason`, or graph evidence (`kind: graph_query` and/or `ref` / `graph_query_id` matching the query-id pattern).
5. **Scope** — For `implementer` / `testCaseWriter`, paths in `files_to_modify` vs `scope_contract.forbidden_prefixes` and `allowed_write_roots`.
6. **Per-file** (only if the path exists) — Raw `axios` in `*Actions.js` (except `src/helper/Axios.js`), `catch` without `handleException`, React Router v6 APIs when importing `react-router-dom`.

Full JSON Schema validation (types, `additionalProperties`) is **not** run by this script; the schema file is the human/tool contract for shape.
