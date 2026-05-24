import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

import { runOssAudit, runOssRemediate } from "./audit.js";
import { runServer } from "./mcp-server.js";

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
 * @typedef {{ repoPath: string, format: 'json' | 'table', dryRun: boolean }} CliOptions
 */

/**
 * @param {string[]} argv
 * @returns {{ command: string | null, options: CliOptions }}
 */
function parseArgv(argv) {
  /** @type {CliOptions} */
  const options = {
    repoPath: ".",
    format: "table",
    dryRun: false,
  };
  let command = null;
  let i = 0;

  const knownCommands = new Set(["audit", "scan", "fix", "mcp", "help", "--help", "-h"]);

  if (argv[0] && knownCommands.has(argv[0])) {
    command = argv[0];
    if (command === "--help" || command === "-h") command = "help";
    i = 1;
  }

  while (i < argv.length) {
    const arg = argv[i];
    if (arg === "--path" || arg === "-p") {
      options.repoPath = argv[++i] ?? ".";
    } else if (arg === "--format" || arg === "-f") {
      const fmt = (argv[++i] ?? "table").toLowerCase();
      options.format = fmt === "json" ? "json" : "table";
    } else if (arg === "--dry-run") {
      options.dryRun = true;
    } else if (arg === "--version" || arg === "-v") {
      command = "version";
    } else if (arg === "--help" || arg === "-h") {
      command = "help";
    } else {
      console.error(`[oss-audit-agent] unknown argument: ${arg}`);
      process.exit(1);
    }
    i += 1;
  }

  return { command, options };
}

/**
 * @param {Record<string, unknown>} report
 * @param {string} [label]
 */
function printTable(report, label = "Audit") {
  console.log(`\n=== ${label} ===`);
  console.log(`Repository: ${report.path ?? "."}`);
  console.log(`Total advisories: ${report.total ?? 0}`);

  const summary = /** @type {Record<string, number>} */ (report.severity_summary ?? {});
  const keys = Object.keys(summary).sort();
  if (keys.length) {
    console.log("\nBy severity:");
    for (const severity of keys) {
      console.log(`  ${severity || "unknown"}: ${summary[severity]}`);
    }
  }

  const vulnerabilities = /** @type {Array<Record<string, unknown>>} */ (
    report.vulnerabilities ?? []
  );
  if (!vulnerabilities.length) {
    console.log("\nNo vulnerabilities reported.");
    return;
  }

  console.log("\nVulnerabilities:");
  for (const item of vulnerabilities) {
    const severity = String(item.severity ?? "?").toUpperCase();
    console.log(`\n  [${severity}] ${item.module} — ${item.title}`);
    if (item.recommendation) {
      console.log(`    → ${item.recommendation}`);
    }
  }
}

/**
 * @param {Array<Record<string, unknown>>} fixes
 */
function printFixes(fixes) {
  if (!fixes?.length) return;
  console.log("\n=== Fixes applied ===");
  for (const fix of fixes) {
    const action = fix.action ?? "?";
    const module = fix.module ?? "?";
    const version = fix.version ?? "";
    if (fix.dry_run) {
      console.log(`  [dry-run] ${action} ${module}@${version}`);
      continue;
    }
    const status = fix.success ? "ok" : "failed";
    console.log(`  [${status}] ${action} ${module}@${version}`);
    if (!fix.success && fix.stderr) {
      console.log(`         ${String(fix.stderr).trim()}`);
    }
  }
}

/**
 * @param {Record<string, unknown>} result
 * @param {'json' | 'table'} outputFormat
 */
function printRemediateResult(result, outputFormat) {
  if (outputFormat === "json") {
    console.log(JSON.stringify(result, null, 2));
    return;
  }

  const before = /** @type {Record<string, unknown>} */ (result.before ?? {});
  const after = /** @type {Record<string, unknown>} */ (result.after ?? {});

  printTable(before, "Before");
  printFixes(/** @type {Array<Record<string, unknown>>} */ (result.fixes ?? []));
  printFixes(
    /** @type {Array<Record<string, unknown>>} */ (result.resolution_fixes ?? []),
  );

  const mid = result.after_upgrade_scan;
  if (mid && typeof mid === "object" && (mid.total ?? 0) > 0) {
    printTable(/** @type {Record<string, unknown>} */ (mid), "After upgrades (before resolutions)");
  }

  if (Object.keys(after).length) {
    printTable(after, "Final verification");
  }

  if (result.message) console.log(`\n${result.message}`);
  if (result.resolved === true) {
    console.log("✓ All issues resolved.");
  } else if (result.resolved === false) {
    console.error("✗ Some issues remain.");
  }
}

/**
 * @param {CliOptions} options
 */
function executeRemediate(options) {
  const result = runOssRemediate(options.repoPath, { dryRun: options.dryRun });

  if (!result.success && result.phase === "initial_scan") {
    console.error(result.error ?? "Remediation failed");
    process.exit(1);
  }

  printRemediateResult(result, options.format);

  if (options.dryRun) process.exit(0);
  if (!result.resolved) process.exit(1);
}

function printHelp() {
  console.log(`oss-audit-agent v${readVersion()}

OSS Audit Agent — scan, fix, and verify Yarn security audits.

Usage:
  oss-audit-agent [options]              Scan → fix → verify (default)
  oss-audit-agent audit [options]      Same as default
  oss-audit-agent scan [options]       Scan only (yarn audit, no fixes)
  oss-audit-agent mcp                  Start MCP server (stdio) for Cursor

Options:
  --path, -p <dir>     Path to Yarn project (default: .)
  --format, -f <fmt>   Output: table | json (default: table)
  --dry-run            Preview fixes without changing files
  --version, -v        Print version
  --help, -h           Show this help

Examples:
  oss-audit-agent --path /path/to/app
  oss-audit-agent audit --path /path/to/app --dry-run
  oss-audit-agent scan --path /path/to/app --format json
  oss-audit-agent mcp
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

  if (command === "scan") {
    const report = runOssAudit(options.repoPath);
    if (!report.success) {
      console.error(report.error ?? "Audit failed");
      process.exit(1);
    }
    if (options.format === "json") {
      console.log(JSON.stringify(report, null, 2));
    } else {
      printTable(report);
    }
    if ((report.total ?? 0) > 0) process.exit(1);
    return;
  }

  if (command === "audit" || command === "fix" || command === null) {
    executeRemediate(options);
    return;
  }

  console.error(`[oss-audit-agent] unknown command: ${command}`);
  printHelp();
  process.exit(1);
}
