# Context bundle CLI

See [`docs/context/README.md`](../../docs/context/README.md).

**`importantFiles.json`** — master manifest with `intake` (jira/figma/notion JSON) + `code` (repo source paths).

```bash
# Add code files for context 631
yarn context:sync --task-id my-feature \
  --code 'rs|src/reusableSnippets/Modal.js|submit handler' \
  --code 'dashboard|src/components/dashboard/Settings.jsx|settings tab'

# From planner handoff
yarn context:sync --task-id my-feature --from-handoff docs/workflow/handoffs/my-feature-planner.json --code-group feature
```

Resume: **`/from-context <id>`**
