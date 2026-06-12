# 1. `/refine-ticket` — ticket analysis only (read-only Jira)

## 2. Input

{{input}}

Expect a **Jira issue key**.

## 3. Contract

a. Analysis only — no Jira writes; no code changes unless the user explicitly asks afterward.
b. Skill: [`jira-context-loader`](../skills/jira-context-loader/SKILL.md).

## 4. Actions

a. Summarize scope gaps, ambiguous AC, missing engineering details, suggested test cases (bullets).
b. List questions for humans to resolve in Jira (agent never posts them).
c. Output `intake_command: refine-ticket` YAML block + suggested graph queries for implementation time.
