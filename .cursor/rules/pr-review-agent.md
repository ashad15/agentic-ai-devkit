---
description: PR review agent for actionable-dashboard — diff-only review using pr-review.md and pr-review-diff.md
alwaysApply: false
---

# 1. PR review agent

Review PRs for **actionable-dashboard** (or any repo with the same `.cursor/rules/pr-review.md` + `pr-review-diff.md`) via MCP server **`pr-review`** from ai-devkit. Setup: [docs/PR_REVIEW_SETUP.md](../../docs/PR_REVIEW_SETUP.md).

## 2. When to run

a. Before merge on frontend PRs touching `src/`, Redux, routes, permissions, APIs, or build/deploy.
b. User provides a PR number, branch name, or merge commit for retrospective review.
c. After `git fetch origin master` when comparing to `master`.

## 3. Workflow

a. **Scan PR + write task file (required first step):** call `write_pr_review_task_file` (or `get_pr_review_context` with `write_tasks: true`) with `project_root` = consumer repo root. Writes:
   i. `.cursor/reviews/<slug>-tasks.json` — structured issues.
   ii. `.cursor/reviews/<slug>-tasks.md` — author checklist.
   iii. CLI alternative: `node bin/pr-review-agent.js review -p <root>` / `tasks -p <root> --pr <N>`.
b. **Read team rules** (live in the target repo; `get_pr_review_rules` returns the same text):
   i. `pr-review-diff.md` — diff-only scope, how to get `git diff origin/master...HEAD`.
   ii. `pr-review.md` — stability/performance/risk policies + output format.
c. **Confirm tasks in diff hunks** from `<slug>-tasks.md`:
   i. `automated_scan` → verify in the changed hunk; dismiss false positives.
   ii. `pr_review_checklist` → complete manual review per pr-review.md section.
   iii. `high_risk_path` → full blast-radius review.
d. **Manual review (diff-only)** — add missed issues. Category order: Stability → Performance → Risk → Code quality → Bugs & breaking changes → Correctness.
e. **Write artifact (required):** full review per pr-review.md output format → `.cursor/reviews/<slug>-review.md` (slug: `PR-N`, or branch with `/` → `-`). Post both task + review paths in chat.
f. **Verdict:** Request changes (any blocker) / Comment (nits only) / Approve (no blockers; still write the artifact).

## 4. MCP tools quick reference

| Tool | Purpose |
|------|---------|
| `write_pr_review_task_file` | **Start here** — scan + write tasks JSON/md |
| `get_pr_review_context` | Stat, diff, scan, rules, tasks (`write_tasks: true` to persist) |
| `scan_pr_diff_antipatterns` | Policy + checklist scan without writing |
| `get_pr_review_rules` | Full rules text |
| `resolve_pr_review_artifact_slug` | `.cursor/reviews/<slug>-review.md` |
| `get_uncommitted_diff` | Staged/unstaged work on branch |
| `format_pr_scan_markdown` | Scan as markdown section |

## 5. Special cases

a. **Merged branch (retrospective):** `origin/master...HEAD` empty but branch merged → find merge sha via `git log origin/master --oneline --grep="<branch>"`; pass `merge_sha` (CLI `--merge-sha <sha>`).
b. **Tooling-only PRs** (no `src/` changes): review secrets, JSON validity, workflow — not runtime frontend rules.

## 6. Do not

a. Comment on unchanged lines (diff-only rule).
b. Approve with blockers (region before API for any `/v1/`–`/v3/` call, static `config.url` / non-region base URL).
c. Skip writing `.cursor/reviews/<slug>-review.md`.
