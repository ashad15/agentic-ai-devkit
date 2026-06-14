#!/usr/bin/env node
/**
 * Install ai-devkit into a consumer repo: sync kit trees (add missing paths, replace
 * existing paths — consumer-only files at other paths are untouched), merge package.json
 * scripts, select repo profile, write .cursor/kit-profile.json, graph build.
 *
 * Usage: node scripts/install.mjs [consumerRoot] [--repo dashboard|adminPanel|chat]
 * Env: AI_DEVKIT_ROOT, AI_DEVKIT_REPO
 */

import fs from "fs";
import path from "path";
import { spawnSync } from "child_process";
import { fileURLToPath } from "url";
import {
  loadKitConst,
  resolveRepoNameForInstall,
  writeKitProfile,
} from "../const/loadKitProfile.mjs";

const __dirname = path.dirname(fileURLToPath(import.meta.url));

const KIT_DIRS = [
  [".cursor", ".cursor"],
  ["docs/workflow", "docs/workflow"],
  ["docs/graph", "docs/graph"],
  ["tools/intake", "tools/intake"],
  ["tools/agent-guardrails", "tools/agent-guardrails"],
  ["tools/graphify", "tools/graphify"],
  ["tools/kit", "tools/kit"],
  ["const", "const"],
];

function die(msg) {
  console.error(`[ai-devkit:install] ${msg}`);
  process.exit(1);
}

function parseInstallArgs(argv) {
  const out = { consumerRoot: ".", repo: null, forceRepoPrompt: false };
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (a === "--repo" && argv[i + 1]) {
      out.repo = argv[++i];
      continue;
    }
    if (a === "--force-repo-prompt") {
      out.forceRepoPrompt = true;
      continue;
    }
    if (!a.startsWith("-") && out.consumerRoot === ".") {
      out.consumerRoot = a;
    }
  }
  return out;
}

function resolveKitRoot(consumerRoot) {
  const env = process.env.AI_DEVKIT_ROOT;
  if (env && env.trim()) return path.resolve(env.trim());
  return path.join(consumerRoot, "ai-devkit");
}

function createSyncStats() {
  return { added: 0, replaced: 0 };
}

function syncKitFile(from, to, consumerRoot, stats) {
  fs.mkdirSync(path.dirname(to), { recursive: true });
  const rel = path.relative(consumerRoot, to);
  const existed = fs.existsSync(to);
  fs.copyFileSync(from, to);
  if (existed) {
    stats.replaced += 1;
    console.log(`[ai-devkit:install] replaced ${rel}`);
  } else {
    stats.added += 1;
    console.log(`[ai-devkit:install] added ${rel}`);
  }
}

function syncDir(src, dest, consumerRoot, stats) {
  if (!fs.existsSync(src)) die(`missing kit path: ${src}`);
  if (path.resolve(src) === path.resolve(dest)) {
    console.log(`[ai-devkit:install] skip sync (kit root equals consumer): ${src}`);
    return;
  }
  fs.mkdirSync(dest, { recursive: true });
  for (const ent of fs.readdirSync(src, { withFileTypes: true })) {
    if (ent.name === ".git") continue;
    const from = path.join(src, ent.name);
    const to = path.join(dest, ent.name);
    if (ent.isDirectory()) syncDir(from, to, consumerRoot, stats);
    else syncKitFile(from, to, consumerRoot, stats);
  }
}

function mergePackageJson(consumerRoot, mergePath) {
  const pkgPath = path.join(consumerRoot, "package.json");
  if (!fs.existsSync(pkgPath)) {
    console.warn("[ai-devkit:install] no package.json; skip merge");
    return;
  }
  const merge = JSON.parse(fs.readFileSync(mergePath, "utf8"));
  const pkg = JSON.parse(fs.readFileSync(pkgPath, "utf8"));
  pkg.scripts = pkg.scripts || {};
  for (const [k, v] of Object.entries(merge)) {
    if (k.startsWith("$")) continue;
    pkg.scripts[k] = v;
  }
  fs.writeFileSync(pkgPath, JSON.stringify(pkg, null, 2) + "\n", "utf8");
  console.log("[ai-devkit:install] merged scripts into package.json");
}

function stripLegacyConsumerScripts(consumerRoot) {
  const REMOVED = ["agentic-kit:install", "ai-devkit:install"];
  const pkgPath = path.join(consumerRoot, "package.json");
  if (!fs.existsSync(pkgPath)) return;
  try {
    const pkg = JSON.parse(fs.readFileSync(pkgPath, "utf8"));
    if (!pkg.scripts) return;
    let changed = false;
    for (const k of REMOVED) {
      if (Object.prototype.hasOwnProperty.call(pkg.scripts, k)) {
        delete pkg.scripts[k];
        changed = true;
      }
    }
    if (changed) {
      fs.writeFileSync(pkgPath, JSON.stringify(pkg, null, 2) + "\n", "utf8");
      console.log("[ai-devkit:install] removed legacy package.json scripts");
    }
  } catch (e) {
    console.warn(`[ai-devkit:install] could not strip legacy scripts: ${e.message}`);
  }
}

function syncAgentsMdFromKit(kitRoot, consumerRoot, stats) {
  if (path.resolve(kitRoot) === path.resolve(consumerRoot)) {
    console.log("[ai-devkit:install] skip AGENTS.md sync (kit root equals consumer)");
    return;
  }
  const src = path.join(kitRoot, "AGENTS.md");
  const dest = path.join(consumerRoot, "AGENTS.md");
  if (!fs.existsSync(src)) die(`kit missing AGENTS.md: ${src}`);
  syncKitFile(src, dest, consumerRoot, stats);
}

function ensureWorkflowDirs(consumerRoot, stats) {
  const stubs = {
    "docs/workflow/handoffs": "# Handoffs\n\nStage handoff JSON per `/t` pipeline stage. See kit `docs/workflow/handoffs/README.md`.\n",
    "docs/workflow/intake": "# Intake\n\nPurified intake artifacts and contracts. See kit `docs/workflow/intake/README.md`.\n",
    "docs/workflow/test-cases": "# Test cases\n\nPer-build validation checklist JSON. See kit `docs/workflow/test-cases/README.md`.\n",
    "docs/workflow/writeback": "# Writeback\n\nHuman-gated sheet write-back plans. See kit `docs/workflow/writeback/README.md`.\n",
  };
  for (const [rel, body] of Object.entries(stubs)) {
    const d = path.join(consumerRoot, rel);
    fs.mkdirSync(d, { recursive: true });
    const readme = path.join(d, "README.md");
    if (!fs.existsSync(readme)) {
      fs.writeFileSync(readme, body, "utf8");
      stats.added += 1;
      console.log(`[ai-devkit:install] added ${path.relative(consumerRoot, readme)}`);
    }
  }
}

function runGraphBuild(consumerRoot) {
  const srcDir = path.join(consumerRoot, "src");
  if (!fs.existsSync(srcDir)) {
    console.warn("[ai-devkit:install] no src/; skip graph build");
    return;
  }

  const graphifyIndex = path.join(consumerRoot, "tools", "graphify", "index.js");
  if (!fs.existsSync(graphifyIndex)) {
    console.warn("[ai-devkit:install] tools/graphify missing; skip graph build");
    return;
  }

  const pkgPath = path.join(consumerRoot, "package.json");
  let cmd;
  let args;

  if (fs.existsSync(pkgPath)) {
    try {
      const pkg = JSON.parse(fs.readFileSync(pkgPath, "utf8"));
      if (pkg.scripts && pkg.scripts.graphify) {
        cmd = process.platform === "win32" ? "yarn.cmd" : "yarn";
        args = ["graphify"];
      }
    } catch {
      /* fall through */
    }
  }

  if (!cmd) {
    cmd = process.execPath;
    args = [graphifyIndex];
  }

  console.log("[ai-devkit:install] running graph build...");
  const result = spawnSync(cmd, args, {
    cwd: consumerRoot,
    stdio: "inherit",
    env: process.env,
  });

  if (result.status !== 0) {
    die(`graph build failed (exit ${result.status ?? 1})`);
  }
  console.log("[ai-devkit:install] graph build completed");
}

async function main() {
  const { consumerRoot, repo, forceRepoPrompt } = parseInstallArgs(process.argv.slice(2));
  const resolvedConsumer = path.resolve(consumerRoot);
  const kitRoot = resolveKitRoot(resolvedConsumer);

  if (!fs.existsSync(path.join(kitRoot, "const", "kit-const.json"))) {
    die(`invalid AI_DEVKIT_ROOT / kit layout: ${kitRoot}`);
  }

  const kitConst = loadKitConst(kitRoot);
  const profile = await resolveRepoNameForInstall({
    kitConst,
    consumerRoot: resolvedConsumer,
    repoFlag: repo,
    forcePrompt: forceRepoPrompt,
  });

  console.log(`[ai-devkit:install] repo profile: ${profile.repoName}`);

  const syncStats = createSyncStats();

  for (const [relKit, relConsumer] of KIT_DIRS) {
    const src = path.join(kitRoot, relKit);
    const dest = path.join(resolvedConsumer, relConsumer);
    console.log(`[ai-devkit:install] syncing ${relKit} -> ${relConsumer}`);
    syncDir(src, dest, resolvedConsumer, syncStats);
  }

  const profilePath = writeKitProfile(resolvedConsumer, profile);
  console.log(`[ai-devkit:install] wrote ${path.relative(resolvedConsumer, profilePath)}`);

  ensureWorkflowDirs(resolvedConsumer, syncStats);
  mergePackageJson(resolvedConsumer, path.join(kitRoot, "scripts", "package-merge.json"));
  stripLegacyConsumerScripts(resolvedConsumer);

  syncAgentsMdFromKit(kitRoot, resolvedConsumer, syncStats);

  runGraphBuild(resolvedConsumer);

  console.log(
    `[ai-devkit:install] file sync summary: ${syncStats.added} added, ${syncStats.replaced} replaced`
  );
  console.log("[ai-devkit:install] done");
}

main().catch((e) => die(e.message || String(e)));
