# `/from-notion` — read-only Notion intake

## Input

{{input}}

Expect **Notion page URL** or id.

## Contract

- **Read-only** Notion.
- Skill: [`.cursor/skills/notion-contract-loader/SKILL.md`](../skills/notion-contract-loader/SKILL.md)

## Actions

1. Fetch page; record `fetched_at` and `doc_version_or_last_edited_at` when available.
2. **Classify** `doc_kind`: `scope`, `api_contract`, `mixed`, or `other` (see skill heuristics).
3. Purify; extract bullets by kind (`scope_bullets`, `api_surface_bullets`, or `summary_bullets`) plus open questions.
4. Emit notion-contract-loader **output template** with `intake_command: from-notion`.
