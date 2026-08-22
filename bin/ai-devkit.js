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
const updateLearningsScript = path.join(kitRoot, "scripts", "update-learnings.mjs");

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
  ai-devkit install [consumerRoot] [--repo name]   Integrate kit (prompts for repo if needed)
  ai-devkit --version | -v                         Print package version
  ai-devkit --help | -h                            Show this help

Examples:
  cd /path/to/dashboard && ai-devkit install --repo dashboard
  ai-devkit install --repo adminPanel /path/to/admin
  AI_DEVKIT_REPO=chat ai-devkit install
`);
}

function runInstall(consumerRoot, installArgs = []) {
  const resolved = path.resolve(consumerRoot);
  if (!fs.existsSync(installScript)) {
    console.error(`[ai-devkit] missing install script: ${installScript}`);
    process.exit(1);
  }
  const result = spawnSync(process.execPath, [installScript, resolved, ...installArgs], {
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

function runUpdateLearnings(extraArgs) {
  if (!fs.existsSync(updateLearningsScript)) {
    console.error(`[ai-devkit] missing script: ${updateLearningsScript}`);
    process.exit(1);
  }
  const result = spawnSync(process.execPath, [updateLearningsScript, ...extraArgs], {
    env: { ...process.env, AI_DEVKIT_ROOT: kitRoot },
    stdio: "inherit",
  });
  process.exit(result.status ?? 1);
}

if (first === "install") {
  const rest = argv.slice(1);
  let consumerRoot = process.cwd();
  let installArgs = rest;
  if (rest[0] && !rest[0].startsWith("-")) {
    consumerRoot = rest[0];
    installArgs = rest.slice(1);
  }
  runInstall(consumerRoot, installArgs);
}

if (first === "update-learnings") {
  runUpdateLearnings(argv.slice(1));
}

if (first === undefined) {
  printHelp();
  process.exit(0);
}

console.error(`[ai-devkit] unknown command: ${first}`);
printHelp();
process.exit(1);
