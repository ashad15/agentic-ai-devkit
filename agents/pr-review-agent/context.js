import fs from "node:fs";
import path from "node:path";

import {
  currentBranch,
  getDiff,
  getDiffStat,
  getWorkingTreeDiff,
  resolveReviewSlug,
} from "./diff.js";
import {
  bundledRulesDir,
  findReviewRules,
  resolveProject,
} from "./project.js";
import { formatScanMarkdown, runPrReviewScan } from "./pr-review-scan.js";
import { buildAndMaybeWriteTasks, defaultTaskPaths } from "./tasks.js";

/**
 * @param {string} projectRoot
 * @param {number} [maxCharsPerFile]
 */
export function loadRulesText(projectRoot, maxCharsPerFile = 80_000) {
  const rules = findReviewRules(projectRoot);
  const bundled = bundledRulesDir();
  /** @type {Record<string, Record<string, unknown>>} */
  const content = {};

  for (const name of ["pr-review.md", "pr-review-diff.md"]) {
    const pathStr = rules[name];
    let source = "project";
    let filePath = pathStr ? pathStr : path.join(bundled, name);

    if (!fs.existsSync(filePath)) {
      content[name] = { path: null, source: null, text: null };
      continue;
    }
    if (!pathStr) source = "bundled";

    let text = fs.readFileSync(filePath, "utf8");
    const truncated = text.length > maxCharsPerFile;
    if (truncated) {
      text = `${text.slice(0, maxCharsPerFile)}\n\n... [truncated]\n`;
    }
    content[name] = {
      path: filePath,
      source,
      truncated,
      text,
    };
  }

  return content;
}

/**
 * @param {string | undefined | null} [projectRoot]
 * @param {{
 *   base?: string | null,
 *   prNumber?: number | null,
 *   mergeSha?: string | null,
 *   includeDiff?: boolean,
 *   includeRules?: boolean,
 *   writeTasks?: boolean,
 * }} [opts]
 */
export function buildReviewContext(projectRoot, opts = {}) {
  const {
    base,
    prNumber,
    mergeSha,
    includeDiff = true,
    includeRules = true,
    writeTasks = false,
  } = opts;

  const root = resolveProject(projectRoot);
  const stat = getDiffStat(projectRoot, { base, mergeSha });
  const scan = runPrReviewScan(projectRoot, { base, mergeSha });
  const wt = getWorkingTreeDiff(projectRoot);
  const slug = resolveReviewSlug(root, { prNumber, mergeSha });
  const artifactPath = `.cursor/reviews/${slug}-review.md`;
  const taskPaths = defaultTaskPaths(slug);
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

  /** @type {Record<string, unknown>} */
  const ctx = {
    project_root: root,
    branch,
    suggested_slug: slug,
    artifact_path: artifactPath,
    tasks_json_path: taskPaths.tasks_json,
    tasks_md_path: taskPaths.tasks_md,
    tasks: taskBundle.tasks,
    rules_paths: findReviewRules(root),
    diff_stat: stat,
    scan,
    scan_markdown: formatScanMarkdown(scan),
    working_tree: wt,
    workflow: {
      step_1: "Read pr-review-diff.md — diff-only scope vs master",
      step_2: "Scan per pr-review.md (automated + checklist) — see tasks file",
      step_3: `Confirm/dismiss tasks in ${taskPaths.tasks_md}; add manual findings`,
      step_4: `Write full review to ${artifactPath}`,
      step_5: `Task JSON: ${taskPaths.tasks_json}`,
    },
  };

  if (writeTasks && taskBundle.tasks_json_absolute) {
    ctx.tasks_written = {
      json: taskBundle.tasks_json_path,
      markdown: taskBundle.tasks_md_path,
    };
  }

  if (includeDiff) {
    ctx.diff = getDiff(projectRoot, { base, mergeSha });
  }
  if (includeRules) {
    ctx.rules = loadRulesText(root);
  }

  return ctx;
}
