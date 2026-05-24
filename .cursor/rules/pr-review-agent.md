---
description: PR review agent for actionable-dashboard — diff-only review using pr-review.md and pr-review-diff.md
alwaysApply: false
---

# PR review agent

Review pull requests for **actionable-dashboard** (or any repo with the same `.cursor/rules/pr-review.md` + `pr-review-diff.md`).

Use MCP server **`pr-review`** from **agentic-kit** (this repo). Setup: [docs/PR_REVIEW_SETUP.md](../../docs/PR_REVIEW_SETUP.md).

## When to run

- Before merge on frontend PRs touching `src/`, Redux, routes, permissions, APIs, or build/deploy
- User provides a PR number, branch name, or merge commit for retrospective review
- After `git fetch origin master` when comparing to `master`

## Workflow

1. **Scan PR + write task file (required first step)**  
   Call `write_pr_review_task_file` (or `get_pr_review_context` with `write_tasks: true`) with:
   - `project_root`: actionable-dashboard repo root (path containing `package.json` and `src/`)

   This **scans the diff per `pr-review.md`** (automated policy hits, category checklist, high-risk paths) and **writes findings to**:
   - `.cursor/reviews/<slug>-tasks.json` — structured issues
   - `.cursor/reviews/<slug>-tasks.md` — author checklist

   Or CLI:
   ```bash
   node /path/to/agentic-kit/bin/pr-review-agent.js review -p <actionable-dashboard-root>
   node /path/to/agentic-kit/bin/pr-review-agent.js tasks -p <root> --pr 3004
   ```

2. **Read team rules**  
   Rules live in the target repo:
   - `.cursor/rules/pr-review-diff.md` — diff-only scope, how to get `git diff origin/master...HEAD`
   - `.cursor/rules/pr-review.md` — stability, performance, risk, region-aware API/design-system policies, **output format**

   MCP `get_pr_review_rules` returns the same text if the project is not open in the workspace.

3. **Confirm tasks in diff hunks**  
   Work through `.cursor/reviews/<slug>-tasks.md`:
   - `automated_scan` items → verify in the changed hunk; dismiss false positives
   - `pr_review_checklist` items → complete manual review per pr-review.md section
   - `high_risk_path` items → full blast-radius review

4. **Manual review (diff-only)**  
   Add any extra issues not caught by automation. Categories (in order): Stability → Performance → Risk → Code quality → Bugs & breaking changes → Correctness.

5. **Write artifact (required)**  
   Full review per **Output format for developers** in `pr-review.md`:
   - Path: `.cursor/reviews/<slug>-review.md`
   - Slug: `PR-N` if user gave PR number; else branch with `/` → `-`
   - Post **both** tasks + review file paths in chat when done

6. **Verdict**  
   - **Request changes** — any blocker  
   - **Comment** — nits / questions only  
   - **Approve** — no blockers; still write artifact

## MCP tools quick reference

| Tool | Purpose |
|------|---------|
| `write_pr_review_task_file` | **Start here** — scan per pr-review.md + write tasks JSON/md |
| `get_pr_review_context` | Stat, diff, scan, rules, tasks (`write_tasks: true` to persist) |
| `scan_pr_diff_antipatterns` | Full pr-review.md scan (policy + checklist); use before tasks if not writing yet |
| `get_pr_review_rules` | Full pr-review.md + pr-review-diff.md text |
| `resolve_pr_review_artifact_slug` | `.cursor/reviews/<slug>-review.md` |
| `get_uncommitted_diff` | Staged/unstaged work on branch |
| `format_pr_scan_markdown` | Scan as markdown section |

## Merged branch (retrospective)

If `origin/master...HEAD` is empty but the branch already merged:

```bash
git log origin/master --oneline --grep="<branch>"
# merge_sha from log
```

Call tools with `merge_sha` set, or CLI `--merge-sha <sha>`.

## Tooling-only PRs

If diff has no `src/` changes (only `.cursor/`, docs): review secrets, JSON validity, workflow — not runtime frontend rules.

## Do not

- Comment on unchanged lines (diff-only rule).
- Approve with blockers (region before API for any `/v1/`/`/v2/`/`/v3/` call, static `config.url` / non-region base URL).
- Skip writing `.cursor/reviews/<slug>-review.md`.
