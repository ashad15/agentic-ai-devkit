# Context bundles — how it works

One folder per build. Everything you need to resume without starting over.

## The story

### 1. You run `/t` with a Jira link

Agent fetches Jira → linked Figma → etc. (STEP 0a).

**Saved immediately** into `docs/context/631-my-feature/`:

```
jira-intake.json
figma-intake.json
importantFiles.json    ← intake[] populated, code[] empty for now
```

Chat says: **Context id 631 — resume with `/from-context 631`**

### 2. Planner runs — knows which files to change

Planner reads intake, explores code, writes plan with `files_to_modify`.

**Saved automatically** after planner handoff:

```bash
yarn context:sync-handoff --task-id my-feature --stage planner
```

Updates `importantFiles.json`:

```json
{
  "intake": [
    { "role": "jira", "path": ".../jira-intake.json" },
    { "role": "figma", "path": ".../figma-intake.json" }
  ],
  "code": [
    { "group": "rs", "path": "src/reusableSnippets/Modal.js", "intent": "..." },
    { "group": "dashboard", "path": "src/components/dashboard/Settings.jsx", "intent": "..." }
  ]
}
```

Now the folder holds **product context + where code goes**.

### 3. Days later — `/from-context 631`

Agent reads `importantFiles.json`, then:

- All intake JSON (story, design, AC) — no Jira/Figma MCP
- All code paths — no re-searching the repo

You say: *"fix the save button validation"* — agent already knows the ticket, the frames, and the exact files.

## What is NOT in the folder

- Plans → `docs/workflow/plans/`
- Handoffs → `docs/workflow/handoffs/`
- Sheets / test cases → `docs/workflow/`

## Commands

| Step | Command |
|------|---------|
| Create (after intake) | `yarn context:create --slug <task_id> --task-id <task_id> --jira-intake …` |
| Add code files (after planner) | `yarn context:sync-handoff --task-id <task_id> --stage planner` |
| Add code files (after implement) | `yarn context:sync-handoff --task-id <task_id> --stage implementer` |
| Resume | `/from-context <id>` |
| List bundles | `yarn context:list` |

Schema: [`important-files.schema.json`](../workflow/schemas/important-files.schema.json)
