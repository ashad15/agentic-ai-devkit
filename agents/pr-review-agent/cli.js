import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

import { buildReviewContext, loadRulesText } from "./context.js";
import {
  currentBranch,
  getDiff,
  getDiffStat,
  getWorkingTreeDiff,
  resolveReviewSlug,
} from "./diff.js";
import { runServer } from "./mcp-server.js";
import { formatScanMarkdown, runPrReviewScan } from "./pr-review-scan.js";
import { runPrReview } from "./review.js";
import { buildAndMaybeWriteTasks, formatTasksMarkdown } from "./tasks.js";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const KIT_ROOT = path.resolve(__dirname, "../..");

function readVersion() {
  try {
    const raw = fs.readFileSync(path.join(KIT_ROOT, "package.json"), "utf8");
    return JSON.parse(raw).version ?? "0.0.0";
  } catch {
    return "0.0.0";
  }
}

/**
 * @typedef {{
 *   projectRoot: string,
 *   base: string | undefined,
 *   mergeSha: string | undefined,
 *   prNumber: number | undefined,
 *   format: 'json' | 'markdown',
 *   writePath: string | undefined,
 *   writeTasks: boolean,
 * }} CliOptions
 */

/**
 * @param {string[]} argv
 * @returns {{ command: string | null, options: CliOptions }}
 */
function parseArgv(argv) {
  /** @type {CliOptions} */
  const options = {
    projectRoot: ".",
    base: undefined,
    mergeSha: undefined,
    prNumber: undefined,
    format: "json",
    writePath: undefined,
    writeTasks: false,
  };

  let command = null;
  let i = 0;

  const knownCommands = new Set([
    "stat",
    "diff",
    "scan",
    "context",
    "tasks",
    "review",
    "mcp",
    "help",
    "--help",
    "-h",
  ]);

  if (argv[0] && knownCommands.has(argv[0])) {
    command = argv[0];
    if (command === "--help" || command === "-h") command = "help";
    i = 1;
  }

  while (i < argv.length) {
    const arg = argv[i];
    if (arg === "--path" || arg === "-p") {
      options.projectRoot = argv[++i] ?? ".";
    } else if (arg === "--base" || arg === "-b") {
      options.base = argv[++i];
    } else if (arg === "--merge-sha") {
      options.mergeSha = argv[++i];
    } else if (arg === "--pr") {
      const n = Number(argv[++i]);
      if (!Number.isNaN(n)) options.prNumber = n;
    } else if (arg === "--format" || arg === "-f") {
      const fmt = (argv[++i] ?? "json").toLowerCase();
      options.format = fmt === "markdown" ? "markdown" : "json";
    } else if (arg === "--write" || arg === "-w") {
      options.writePath = argv[++i];
    } else if (arg === "--write-tasks") {
      options.writeTasks = true;
    } else if (arg === "--version" || arg === "-v") {
      command = "version";
    } else if (arg === "--help" || arg === "-h") {
      command = "help";
    } else {
      console.error(`[pr-review-agent] unknown argument: ${arg}`);
      process.exit(1);
    }
    i += 1;
  }

  return { command, options };
}

/**
 * @param {CliOptions} options
 */
function runContext(options) {
  const data = buildReviewContext(options.projectRoot, {
    base: options.base,
    mergeSha: options.mergeSha,
    prNumber: options.prNumber,
    writeTasks: options.writeTasks,
  });

  if (options.format === "markdown") {
    console.log(data.scan_markdown ?? "");
    console.log(`\n**Artifact:** \`${data.artifact_path}\``);
    console.log(`**Tasks:** \`${data.tasks_md_path}\``);
    if (data.tasks_written) {
      console.log(`\nWrote tasks to \`${data.tasks_written.markdown}\``);
    }
    return;
  }

  const slim = { ...data };
  delete slim.diff;
  if (slim.rules && typeof slim.rules === "object") {
    slim.rules = Object.fromEntries(
      Object.entries(/** @type {Record<string, Record<string, unknown>>} */ (slim.rules)).map(
        ([name, r]) => [name, { path: r.path, source: r.source }],
      ),
    );
  }
  console.log(JSON.stringify(slim, null, 2));
}

function printHelp() {
  console.log(`pr-review-agent v${readVersion()}

PR review agent — diff context and policy scans for frontend PRs.

Usage:
  pr-review-agent [options]              Full review context JSON (default)
  pr-review-agent context [options]      Same as default
  pr-review-agent stat [options]         Diff stat vs master
  pr-review-agent diff [options]         Unified diff vs master
  pr-review-agent scan [options]         Scan diff per pr-review.md (policy + checklist)
  pr-review-agent tasks [options]        Scan + write .cursor/reviews/<slug>-tasks.* (same as review)
  pr-review-agent review [options]       Scan PR per pr-review.md → write task file (default output)
  pr-review-agent mcp                    Start MCP server (stdio) for Cursor

Options:
  --path, -p <dir>       Frontend repo root (default: .)
  --base, -b <ref>       Git base ref (default: origin/master)
  --merge-sha <sha>      Merged branch review (merge^1...merge^2)
  --pr <number>          PR number for artifact slug (PR-N)
  --format, -f <fmt>     json | markdown (default: json)
  --write, -w <path>     Write scan markdown to path (scan command)
  --write-tasks          Write .cursor/reviews/<slug>-tasks.json and -tasks.md
  --version, -v          Print version
  --help, -h             Show this help

Examples:
  pr-review-agent -p /path/to/actionable-dashboard
  pr-review-agent scan -p /path/to/app -f markdown
  pr-review-agent context -p /path/to/app --pr 3004 --write-tasks
  pr-review-agent review -p /path/to/app --pr 3004
  pr-review-agent tasks -p /path/to/app
  pr-review-agent mcp
`);
}

export async function main(argv = process.argv.slice(2)) {
  const { command, options } = parseArgv(argv);

  if (command === "version") {
    console.log(readVersion());
    return;
  }

  if (command === "help") {
    printHelp();
    return;
  }

  if (command === "mcp") {
    await runServer();
    return;
  }

  try {
    if (command === "stat") {
      const data = getDiffStat(options.projectRoot, {
        base: options.base,
        mergeSha: options.mergeSha,
      });
      console.log(
        options.format === "json"
          ? JSON.stringify(data, null, 2)
          : data.stat ?? "",
      );
      return;
    }

    if (command === "diff") {
      const payload = getDiff(options.projectRoot, {
        base: options.base,
        mergeSha: options.mergeSha,
      });
      console.log(payload.diff ?? "");
      return;
    }

    if (command === "scan") {
      const scan = runPrReviewScan(options.projectRoot, {
        base: options.base,
        mergeSha: options.mergeSha,
      });
      const md = formatScanMarkdown(scan);
      if (options.writePath) {
        const out = path.resolve(options.writePath);
        fs.mkdirSync(path.dirname(out), { recursive: true });
        fs.writeFileSync(out, md, "utf8");
        console.log(`Wrote scan to ${out}`);
      }
      if (options.writeTasks) {
        const stat = getDiffStat(options.projectRoot, {
          base: options.base,
          mergeSha: options.mergeSha,
        });
        const root = path.resolve(options.projectRoot);
        const slug = resolveReviewSlug(root, {
          prNumber: options.prNumber,
          mergeSha: options.mergeSha,
        });
        const written = buildAndMaybeWriteTasks(options.projectRoot, {
          base: options.base,
          mergeSha: options.mergeSha,
          prNumber: options.prNumber,
          scan,
          stat,
          branch: currentBranch(root),
          write: true,
        });
        console.log(
          `Wrote tasks to ${written.tasks_md_path} and ${written.tasks_json_path}`,
        );
      }
      console.log(options.format === "markdown" ? md : JSON.stringify(scan, null, 2));
      return;
    }

    if (command === "tasks" || command === "review") {
      const result = runPrReview(options.projectRoot, {
        base: options.base,
        mergeSha: options.mergeSha,
        prNumber: options.prNumber,
        writeTasks: true,
        includeRulesMeta: false,
      });
      if (options.format === "markdown") {
        console.log(formatTasksMarkdown(result.tasks));
        console.log(
          `\nWrote: \`${result.tasks_md_path}\`, \`${result.tasks_json_path}\``,
        );
      } else {
        console.log(
          JSON.stringify(
            {
              rules_basis: result.rules_basis,
              tasks_json_path: result.tasks_json_path,
              tasks_md_path: result.tasks_md_path,
              tasks_written: result.tasks_written,
              scan_summary: {
                automated: result.scan.finding_count,
                checklist: result.scan.checklist_count,
              },
              tasks: result.tasks,
            },
            null,
            2,
          ),
        );
      }
      return;
    }

    if (command === "context" || command === null) {
      runContext(options);
      return;
    }

    console.error(`[pr-review-agent] unknown command: ${command}`);
    printHelp();
    process.exit(1);
  } catch (err) {
    console.error(err instanceof Error ? err.message : String(err));
    process.exit(1);
  }
}
