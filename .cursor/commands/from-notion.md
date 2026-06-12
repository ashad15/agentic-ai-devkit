# 1. `/from-notion` — read-only Notion intake

## 2. Input

{{input}}

Expect a **Notion page URL** or id.

## 3. Contract

a. Follow [`notion-contract-loader`](../skills/notion-contract-loader/SKILL.md) end-to-end — it owns classification, freshness, and the output template.

## 4. Actions

a. Run the skill (fetch → classify `doc_kind` → purify → extract bullets by kind).
b. Emit the skill's output template with `intake_command: from-notion`.
