# `/from-notion` — read-only scope / RFC intake

## Input

{{input}}

Expect **Notion page URL** or id.

## Contract

- **Read-only** Notion.
- Skill: [`.cursor/skills/notion-contract-loader/SKILL.md`](../skills/notion-contract-loader/SKILL.md)

## Actions

1. Fetch page; record `fetched_at` and `doc_version_or_last_edited_at` when available.
2. Purify; extract scope bullets and open questions.
3. Emit notion-contract-loader **output template** with `intake_command: from-notion`.
