# Known issues — fixes shipped in agentic-kit

| Issue | Solution |
|-------|----------|
| Graph JSONL missing after install | `scripts/install.mjs` runs `yarn graphify` (or `node tools/graphify/index.js`) at end of install on the **consumer** repo |
| Stale/wrong `index.json` from another app | Install triggers fresh graph build for consumer `src/`; commit only schema + index from that repo’s build |
| Hardcoded `actionable-dashboard` in schema `$id` | `stage-handoff.schema.json` uses `https://local/repo/stage-handoff.schema.json` |
| Sample test cases tied to one app (tenure/dashboard) | `docs/workflow/test-cases.json` is a generic template for any consumer |
| Rule name `dashboard-conventions` | Renamed to `.cursor/rules/general-conventions.mdc`; all references updated |
| README example named one product | README uses “your consumer app” wording |

Re-run in consumer after pulling kit:

```bash
yarn agentic-kit:install
```
