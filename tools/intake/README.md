# tools/intake

- **`intakePurify.js`** — `purifyText` / `purifyDeep` for redacting and bounding MCP or pasted intake text before it goes into prompts or docs.
- **`sheetIntake.js`** — priority-tier Google Sheet extraction (P1 test cases → P4 bug status), **section-first heading selection**, orchestrated context filter, divider detection, FE/BE/UAT status-column split, sheet→test-case mapping, and artifact builder for `docs/workflow/intake/<task_id>-sheet-intake.json`.
- **`sheetWriteback.js`** — **human-gated** write-back planner. Reads `test-cases/<task_id>-test-case.json` + `intake/<task_id>-sheet-intake.json`, emits `writeback/<task_id>-sheet-writeback.plan.json` (FE status-column updates + Engineering-tab appends) with an `approval_token`. Performs **no** network writes; the Sheets MCP write tools apply the plan only after a human approves the token.
- **`workflowPaths.js`** — canonical path helpers for plans, intake, test-cases, writeback, handoffs.

```bash
node tools/intake/sheetIntake.js --self-test
node tools/intake/sheetIntake.js --url "<google-sheet-url>" [--context "<task>"] [--full]

# write-back (human-gated)
yarn sheet:writeback:plan    # build the reviewable plan (no writes)
yarn sheet:writeback:check   # re-print the current plan summary
yarn sheet:selftest          # run both tool self-tests
```

Status vocabulary (FE dropdown): `To Do | In Progress | Passed | Failed | Partially Passed | Unable To Test | NA`. Only `Failed` triggers the implement→validate retry loop. `matchDropdownValue()` maps these to the sheet's exact dropdown spelling at write-back.

**Orchestration:** **`/intake`** is defined in [`.cursor/commands/intake.md`](../../.cursor/commands/intake.md) and implemented by the [intake-loader skill](../../.cursor/skills/intake-loader/SKILL.md): one root URL, extract links only from the root, fetch each linked Jira/Notion/Figma/Sheet child once (no recursion inside children). **`/from-sheet`** uses [google-sheet-context-loader](../../.cursor/skills/google-sheet-context-loader/SKILL.md).

**Graph enrichment:** `yarn graphify:enrich` is a **stub** (see `tools/graphify/enrich.js`) until MCP merge is wired; use **`yarn graphify`** for the code-only typed graph.

See [docs/workflow/intake/intake-tooling-appendix.md](../../docs/workflow/intake/intake-tooling-appendix.md).
