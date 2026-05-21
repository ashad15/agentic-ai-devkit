#!/usr/bin/env node
/**
 * Global CLI: runs scripts/install.mjs against a consumer repo with AGENTIC_KIT_ROOT
 * pointing at this package (the globally linked / npm-installed copy).
 */

import fs from "fs";
import path from "path";
import { fileURLToPath } from "url";
import { spawnSync } from "child_process";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const kitRoot = path.resolve(__dirname, "..");
const installScript = path.join(kitRoot, "scripts", "install.mjs");

function readVersion() {
  try {
    const raw = fs.readFileSync(path.join(kitRoot, "package.json"), "utf8");
    const pkg = JSON.parse(raw);
    return pkg.version || "0.0.0";
  } catch {
    return "unknown";
  }
}

function printHelp() {
  console.log(`agentic-kit v${readVersion()}

Usage:
  agentic-kit install [consumerRoot]   Integrate kit into a repo (default: current directory)
  agentic-kit --version | -v           Print package version
  agentic-kit --help | -h              Show this help

Examples:
  cd /path/to/dashboard && agentic-kit install
  agentic-kit install /path/to/dashboard

Requires consumer AGENTS.md to contain <!-- AGENTIC_KIT_PATHS_BEGIN --> ... <!-- AGENTIC_KIT_PATHS_END -->.
`);
}

function runInstall(consumerRoot) {
  const resolved = path.resolve(consumerRoot);
  if (!fs.existsSync(installScript)) {
    console.error(`[agentic-kit] missing install script: ${installScript}`);
    process.exit(1);
  }
  const result = spawnSync(process.execPath, [installScript, resolved], {
    env: { ...process.env, AGENTIC_KIT_ROOT: kitRoot },
    stdio: "inherit",
  });
  process.exit(result.status ?? 1);
}

const argv = process.argv.slice(2);
const first = argv[0];

if (first === "--version" || first === "-v") {
  console.log(readVersion());
  process.exit(0);
}

if (first === "--help" || first === "-h" || first === "help") {
  printHelp();
  process.exit(0);
}

if (first === "install") {
  const consumerRoot = argv[1] || process.cwd();
  runInstall(consumerRoot);
}

if (first === undefined) {
  printHelp();
  process.exit(0);
}

console.error(`[agentic-kit] unknown command: ${first}`);
printHelp();
process.exit(1);
