import { readKitVersion } from "../lib/kit-version.js";
import { mcpTextResult, runMinimalMcpServer } from "../lib/minimal-mcp.js";

import { buildReviewContext, loadRulesText } from "./context.js";
import {
  currentBranch,
  getDiff,
  getDiffStat,
  getWorkingTreeDiff,
  resolveReviewSlug,
} from "./diff.js";
import { findReviewRules, resolveProject } from "./project.js";
import { formatScanMarkdown, runPrReviewScan } from "./pr-review-scan.js";
import { runPrReview } from "./review.js";
import { defaultTaskPaths } from "./tasks.js";

const SERVER_NAME = "pr-review";
const SERVER_VERSION = readKitVersion();

const OPTIONAL_PATH = {
  project_root: {
    type: "string",
    description:
      "Frontend repo root (default: cwd or PR_REVIEW_PROJECT_ROOT env).",
  },
};

const OPTIONAL_BASE = {
  base: {
    type: "string",
    description: "Git base ref (default: origin/master).",
  },
};

const OPTIONAL_MERGE_SHA = {
  merge_sha: {
    type: "string",
    description: "Review merged branch via merge commit (git diff merge^1...merge^2).",
  },
};

const OPTIONAL_PR = {
  pr_number: {
    type: "integer",
    description: "PR number for review artifact slug (PR-N).",
  },
};

const OPTIONAL_WRITE_TASKS = {
  write_tasks: {
    type: "boolean",
    description:
      "When true, write .cursor/reviews/<slug>-tasks.json and -tasks.md to project_root.",
  },
};

/** @type {Array<{ name: string, description: string, inputSchema: Record<string, unknown> }>} */
const TOOLS = [
  {
    name: "get_pr_diff_stat",
    description:
      "Scope check: git diff stat vs master (or merged-branch diff when merge_sha set). Run this first. Fetches origin/master when needed.",
    inputSchema: {
      type: "object",
      properties: { ...OPTIONAL_PATH, ...OPTIONAL_BASE, ...OPTIONAL_MERGE_SHA },
    },
  },
  {
    name: "get_pr_diff",
    description:
      "Unified diff vs master (origin/master...HEAD) or merge_sha^1...merge_sha^2. Large diffs are truncated; use gh pr diff for full output if needed.",
    inputSchema: {
      type: "object",
      properties: { ...OPTIONAL_PATH, ...OPTIONAL_BASE, ...OPTIONAL_MERGE_SHA },
    },
  },
  {
    name: "scan_pr_diff_antipatterns",
    description:
      "Scan PR diff per pr-review.md: policy hits on added lines, category checklist, high-risk paths. Advisory — confirm in hunks.",
    inputSchema: {
      type: "object",
      properties: { ...OPTIONAL_PATH, ...OPTIONAL_BASE, ...OPTIONAL_MERGE_SHA },
    },
  },
  {
    name: "get_pr_review_rules",
    description:
      "Paths and full text for pr-review.md and pr-review-diff.md (project .cursor/rules/ or bundled fallback).",
    inputSchema: { type: "object", properties: { ...OPTIONAL_PATH } },
  },
  {
    name: "get_pr_review_context",
    description:
      "Full review starter pack: diff stat, diff, automated scan, rules, slug, artifact path. Use before writing the human review per pr-review.md output format.",
    inputSchema: {
      type: "object",
      properties: {
        ...OPTIONAL_PATH,
        ...OPTIONAL_BASE,
        ...OPTIONAL_MERGE_SHA,
        ...OPTIONAL_PR,
        ...OPTIONAL_WRITE_TASKS,
      },
    },
  },
  {
    name: "write_pr_review_task_file",
    description:
      "Scan PR per pr-review.md and write all findings to .cursor/reviews/<slug>-tasks.json and -tasks.md (automated + checklist + high-risk). Run first.",
    inputSchema: {
      type: "object",
      properties: {
        ...OPTIONAL_PATH,
        ...OPTIONAL_BASE,
        ...OPTIONAL_MERGE_SHA,
        ...OPTIONAL_PR,
      },
    },
  },
  {
    name: "resolve_pr_review_artifact_slug",
    description:
      "Suggest .cursor/reviews/<slug>-review.md filename per team conventions.",
    inputSchema: {
      type: "object",
      properties: { ...OPTIONAL_PATH, ...OPTIONAL_MERGE_SHA, ...OPTIONAL_PR },
    },
  },
  {
    name: "get_uncommitted_diff",
    description:
      "Staged and unstaged diff on the current branch (supplement to master...HEAD).",
    inputSchema: { type: "object", properties: { ...OPTIONAL_PATH } },
  },
  {
    name: "format_pr_scan_markdown",
    description:
      "Markdown summary of automated scan for pasting into review artifacts.",
    inputSchema: {
      type: "object",
      properties: { ...OPTIONAL_PATH, ...OPTIONAL_BASE, ...OPTIONAL_MERGE_SHA },
    },
  },
];

/**
 * @param {Record<string, unknown>} args
 */
function toolArgs(args) {
  const projectRoot =
    typeof args.project_root === "string" ? args.project_root : undefined;
  const base = typeof args.base === "string" ? args.base : undefined;
  const mergeSha =
    typeof args.merge_sha === "string" ? args.merge_sha : undefined;
  const prNumber =
    typeof args.pr_number === "number" ? args.pr_number : undefined;
  const writeTasks = args.write_tasks === true;
  return { projectRoot, base, mergeSha, prNumber, writeTasks };
}

/**
 * @param {string} name
 * @param {Record<string, unknown>} args
 */
async function callTool(name, args) {
  const { projectRoot, base, mergeSha, prNumber, writeTasks } = toolArgs(args);

  switch (name) {
    case "get_pr_diff_stat":
      return mcpTextResult(getDiffStat(projectRoot, { base, mergeSha }));
    case "get_pr_diff":
      return mcpTextResult(getDiff(projectRoot, { base, mergeSha }));
    case "scan_pr_diff_antipatterns":
      return mcpTextResult(runPrReviewScan(projectRoot, { base, mergeSha }));
    case "get_pr_review_rules": {
      const root = resolveProject(projectRoot);
      return mcpTextResult({
        project_root: root,
        rules_paths: findReviewRules(root),
        rules: loadRulesText(root),
      });
    }
    case "get_pr_review_context":
      return mcpTextResult(
        buildReviewContext(projectRoot, {
          base,
          prNumber,
          mergeSha,
          writeTasks,
        }),
      );
    case "write_pr_review_task_file": {
      const result = runPrReview(projectRoot, {
        base,
        mergeSha,
        prNumber,
        writeTasks: true,
        includeRulesMeta: false,
      });
      return mcpTextResult({
        rules_basis: result.rules_basis,
        tasks_json_path: result.tasks_json_path,
        tasks_md_path: result.tasks_md_path,
        tasks_written: result.tasks_written,
        summary: result.tasks.summary,
        issue_count: result.tasks.issues?.length ?? 0,
        scan_summary: {
          automated: result.scan.finding_count,
          checklist: result.scan.checklist_count,
          high_risk: result.scan.high_risk_files?.length ?? 0,
        },
        tasks: result.tasks,
      });
    }
    case "resolve_pr_review_artifact_slug": {
      const root = resolveProject(projectRoot);
      const slug = resolveReviewSlug(root, { prNumber, mergeSha });
      const paths = defaultTaskPaths(slug);
      return mcpTextResult({
        slug,
        artifact_path: `.cursor/reviews/${slug}-review.md`,
        tasks_json_path: paths.tasks_json,
        tasks_md_path: paths.tasks_md,
        branch: currentBranch(root),
      });
    }
    case "get_uncommitted_diff":
      return mcpTextResult(getWorkingTreeDiff(projectRoot));
    case "format_pr_scan_markdown":
      return {
        content: [
          {
            type: "text",
            text: formatScanMarkdown(
              runPrReviewScan(projectRoot, { base, mergeSha }),
            ),
          },
        ],
      };
    default:
      throw new Error(`Unknown tool: ${name}`);
  }
}

export async function runServer() {
  await runMinimalMcpServer({
    name: SERVER_NAME,
    version: SERVER_VERSION,
    tools: TOOLS,
    callTool,
  });
}
