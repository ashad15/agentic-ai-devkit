# tools/intake

- **`intakePurify.js`** — `purifyText` / `purifyDeep` for redacting and bounding MCP or pasted intake text before it goes into prompts or docs.
- **`sheetIntake.js`** — priority-tier Google Sheet extraction (P1 test cases → P4 bug status), orchestrated context filter, and artifact builder for `docs/workflow/sheet-intake.json`.

```bash
node tools/intake/sheetIntake.js --self-test
node tools/intake/sheetIntake.js --url "<google-sheet-url>" [--context "<task>"] [--full]
```

**Orchestration:** **`/intake`** is defined in [`.cursor/commands/intake.md`](../../.cursor/commands/intake.md) and implemented by the [intake-loader skill](../../.cursor/skills/intake-loader/SKILL.md): one root URL, extract links only from the root, fetch each linked Jira/Notion/Figma/Sheet child once (no recursion inside children). **`/from-sheet`** uses [google-sheet-context-loader](../../.cursor/skills/google-sheet-context-loader/SKILL.md).

**Graph enrichment:** `yarn graphify:enrich` is a **stub** (see `tools/graphify/enrich.js`) until MCP merge is wired; use **`yarn graphify`** for the code-only typed graph.

See [docs/workflow/intake-tooling-appendix.md](../../docs/workflow/intake-tooling-appendix.md).
