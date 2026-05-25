#!/usr/bin/env node
/**
 * Global CLI: runs scripts/install.mjs against a consumer repo with AI_DEVKIT_ROOT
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
  console.log(`ai-devkit v${readVersion()}

Usage:
  ai-devkit install [consumerRoot]   Integrate kit into a repo (default: current directory)
  ai-devkit --version | -v           Print package version
  ai-devkit --help | -h              Show this help

Examples:
  cd /path/to/dashboard && ai-devkit install
  ai-devkit install /path/to/dashboard

Requires consumer AGENTS.md to contain <!-- AI_DEVKIT_PATHS_BEGIN --> ... <!-- AI_DEVKIT_PATHS_END -->.
`);
}

function runInstall(consumerRoot) {
  const resolved = path.resolve(consumerRoot);
  if (!fs.existsSync(installScript)) {
    console.error(`[ai-devkit] missing install script: ${installScript}`);
    process.exit(1);
  }
  const result = spawnSync(process.execPath, [installScript, resolved], {
    env: { ...process.env, AI_DEVKIT_ROOT: kitRoot },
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

console.error(`[ai-devkit] unknown command: ${first}`);
printHelp();
process.exit(1);
