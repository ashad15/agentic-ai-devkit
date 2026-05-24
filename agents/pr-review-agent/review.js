import { currentBranch, getDiffStat } from "./diff.js";
import { loadRulesText } from "./context.js";
import { findReviewRules, resolveProject } from "./project.js";
import { formatScanMarkdown, runPrReviewScan } from "./pr-review-scan.js";
import { buildAndMaybeWriteTasks } from "./tasks.js";

/**
 * Scan PR diff per pr-review.md and write findings to task files.
 *
 * @param {string | undefined | null} [projectRoot]
 * @param {{
 *   base?: string | null,
 *   mergeSha?: string | null,
 *   prNumber?: number | null,
 *   writeTasks?: boolean,
 *   includeRulesMeta?: boolean,
 * }} [opts]
 */
export function runPrReview(projectRoot, opts = {}) {
  const {
    base,
    mergeSha,
    prNumber,
    writeTasks = true,
    includeRulesMeta = true,
  } = opts;

  const root = resolveProject(projectRoot);
  const stat = getDiffStat(projectRoot, { base, mergeSha });
  const scan = runPrReviewScan(projectRoot, { base, mergeSha });
  const branch = currentBranch(root);

  const taskBundle = buildAndMaybeWriteTasks(projectRoot, {
    base,
    mergeSha,
    prNumber,
    scan,
    stat,
    branch,
    write: writeTasks,
  });

  const slug = String(taskBundle.tasks.slug ?? "unknown");

  /** @type {Record<string, unknown>} */
  const result = {
    project_root: root,
    branch,
    rules_basis: scan.rules_basis,
    rules_paths: findReviewRules(root),
    diff_stat: stat,
    scan,
    scan_markdown: formatScanMarkdown(scan),
    tasks: taskBundle.tasks,
    tasks_json_path: taskBundle.tasks_json,
    tasks_md_path: taskBundle.tasks_md,
    artifact_path: `.cursor/reviews/${slug}-review.md`,
    workflow: {
      step_1: `Read ${taskBundle.tasks_md_path} — scan findings from pr-review.md`,
      step_2: "Dismiss false positives; complete checklist tasks in diff hunks",
      step_3: `Write full review to .cursor/reviews/${slug}-review.md`,
      step_4: "Post tasks + review paths in chat per pr-review.md",
    },
  };

  if (writeTasks && taskBundle.tasks_json_absolute) {
    result.tasks_written = {
      json: taskBundle.tasks_json_path,
      markdown: taskBundle.tasks_md_path,
    };
  }

  if (includeRulesMeta) {
    result.rules = Object.fromEntries(
      Object.entries(loadRulesText(root)).map(([name, r]) => [
        name,
        { path: r.path, source: r.source },
      ]),
    );
  }

  return result;
}
