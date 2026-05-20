# `/refine-ticket` — ticket analysis only (read-only Jira)

## Input

{{input}}

Expect a **Jira issue key**.

## Contract

- **Analysis only.** No Jira writes. No code changes in this command unless user explicitly asks afterward.
- Skill: [`.cursor/skills/jira-context-loader/SKILL.md`](../skills/jira-context-loader/SKILL.md)

## Actions

1. Summarize scope gaps, ambiguous AC, missing engineering details, suggested test cases (bullets).
2. List **questions for humans** to resolve in Jira (agent does not post them).
3. Output `intake_command: refine-ticket` YAML block + suggested graph queries for when implementation starts.
