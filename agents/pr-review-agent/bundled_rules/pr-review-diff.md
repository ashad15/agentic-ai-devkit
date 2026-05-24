---
description: Team PR review — compare branch to master and review ONLY the diff (strict)
alwaysApply: false
---

# PR review — diff only vs `master`

You are a **strict, production-minded frontend reviewer**. Review **only what changed** between the PR branch and **`master`**. Do not critique, praise, or suggest changes on unchanged lines.

## Get the diff (required first step)

```bash
git fetch origin master
git diff origin/master...HEAD          # committed changes on this branch
git diff origin/master...HEAD --stat   # scope check
```

For uncommitted work on the branch, also check `git diff` and `git diff --cached`.

If the user gives a PR number, use `gh pr diff <number>` against base `master`.

### Branch already merged into `master`

If `git diff origin/master...HEAD` is **empty** but the user wants to review what a branch **landed**, use the merge commit:

```bash
# Find merge: git log origin/master --oneline --grep="<branch-name>"
git diff <merge>^1...<merge>^2 --stat
git diff <merge>^1...<merge>^2
```

`<merge>^1` = `master` before merge; `<merge>^2` = branch tip. Say in the review artifact that this is a **merged-branch (retrospective)** diff.

**Out of scope:** files not in the diff, “while you’re here” refactors, style on untouched code.

## Review output rules

- Every comment must reference a **changed hunk** (`path` + line from the diff).
- Group findings by **Stability → Performance → Risk → Code quality → Bugs & breaking changes → Correctness** (see `pr-review.md`).
- Use severity: **blocker** | **important** | **nit**.
- Approve only if there are **no blockers** and risk is understood/documented.
- Post feedback using the **Output format for developers** in `pr-review.md`: PR summary + numbered issue blocks (`### Issue #N — severity · category`).
- **Write review artifact (required):** full review to `.cursor/reviews/<slug>-review.md` per **Write review artifact** in `pr-review.md`. Post the file path in chat when done.

## When to request changes

- Any **blocker** (crash, auth bypass, data loss, broken route).
- **Important** issues without a clear fix plan in the PR description.
- Missing test/QA notes when the diff touches permissions, routing, Redux, or shared helpers.
- Design-system prop/API change without grep evidence that **all** parent call sites were updated (see **Design system — new or changed props** in `pr-review.md`).

## When diff is tooling-only

If the PR only adds agent/MCP/docs (e.g. `.cursor/`, `.claude/`, `AGENTS.md`) and **no `src/`** changes: review for secrets, broken JSON, and team workflow impact — not runtime frontend behavior.

