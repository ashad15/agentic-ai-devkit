# Handoffs

Machine-validated stage handoff JSON from each `/t` pipeline stage.

| File | Pattern |
|------|---------|
| Per-stage handoff | `<task_id>-<stage_id>.json` |

Schema: [`../schemas/stage-handoff.schema.json`](../schemas/stage-handoff.schema.json). Validate with `yarn agent:guardrails:validate-handoff <path>`.
