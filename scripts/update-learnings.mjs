#!/usr/bin/env node
/**
 * Append a learning to ai-devkit (fetch latest → patch file → commit → push).
 * Does not overwrite files — inserts a new entry after the entry marker.
 *
 * Usage:
 *   node scripts/update-learnings.mjs --list
 *   node scripts/update-learnings.mjs --file general-learnings.md --text "Always import X from Y."
 *   node scripts/update-learnings.mjs --file repoSpecific/dashboard-Learnings.md --title "Import path" --text "..."
 *
 * Env:
 *   AI_DEVKIT_GIT_ROOT  — local clone (default: ~/.ai-devkit/repo, cloned on first use)
 *   AI_DEVKIT_GIT_URL   — remote for clone (default from const/learnings-config.json)
 *   AI_DEVKIT_ROOT      — npm kit package root (set by bin/ai-devkit.js)
 */

import fs from "fs";
import os from "os";
import path from "path";
import { spawnSync } from "child_process";
import { fileURLToPath } from "url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));

function die(msg, code = 1) {
  console.error(`[ai-devkit:update-learnings] ${msg}`);
  process.exit(code);
}

function loadConfig(kitRoot) {
  const cfgPath = path.join(kitRoot, "const", "learnings-config.json");
  if (!fs.existsSync(cfgPath)) {
    die(`missing config: ${cfgPath}`);
  }
  return JSON.parse(fs.readFileSync(cfgPath, "utf8"));
}

function resolveKitRoot() {
  const env = process.env.AI_DEVKIT_ROOT;
  if (env && env.trim()) return path.resolve(env.trim());
  return path.resolve(__dirname, "..");
}

function runGit(cwd, args, { allowFail = false } = {}) {
  const result = spawnSync("git", args, {
    cwd,
    encoding: "utf8",
    stdio: ["ignore", "pipe", "pipe"],
  });
  if (result.status !== 0 && !allowFail) {
    const err = (result.stderr || result.stdout || "").trim();
    die(`git ${args.join(" ")} failed${err ? `: ${err}` : ""} (exit ${result.status})`);
  }
  return result;
}

function isGitRepo(dir) {
  return fs.existsSync(path.join(dir, ".git"));
}

function resolveGitRoot(config) {
  const envRoot = process.env.AI_DEVKIT_GIT_ROOT?.trim();
  if (envRoot) {
    const resolved = path.resolve(envRoot);
    if (!isGitRepo(resolved)) die(`AI_DEVKIT_GIT_ROOT is not a git repo: ${resolved}`);
    return resolved;
  }

  const kitRoot = resolveKitRoot();
  if (isGitRepo(kitRoot)) return kitRoot;

  const cacheRoot = path.join(os.homedir(), ".ai-devkit", "repo");
  if (isGitRepo(cacheRoot)) return cacheRoot;

  const gitUrl = process.env.AI_DEVKIT_GIT_URL?.trim() || config.gitUrl;
  if (!gitUrl) die("Set AI_DEVKIT_GIT_URL or configure gitUrl in const/learnings-config.json");

  fs.mkdirSync(path.dirname(cacheRoot), { recursive: true });
  console.log(`[ai-devkit:update-learnings] cloning ${gitUrl} → ${cacheRoot}`);
  const clone = spawnSync("git", ["clone", gitUrl, cacheRoot], {
    encoding: "utf8",
    stdio: "inherit",
  });
  if (clone.status !== 0) die("git clone failed");
  return cacheRoot;
}

function detectBranch(gitRoot, config) {
  if (process.env.AI_DEVKIT_GIT_BRANCH?.trim()) {
    return process.env.AI_DEVKIT_GIT_BRANCH.trim();
  }

  const branch = config.defaultBranch || "master";

  const onRemote = runGit(gitRoot, ["show-ref", "--verify", `refs/remotes/origin/${branch}`], {
    allowFail: true,
  });
  if (onRemote.status === 0) return branch;

  const current = runGit(gitRoot, ["rev-parse", "--abbrev-ref", "HEAD"], { allowFail: true });
  if (current.status === 0 && current.stdout.trim() && current.stdout.trim() !== "HEAD") {
    return current.stdout.trim();
  }

  return branch;
}

function workingTreeDirty(gitRoot) {
  const status = runGit(gitRoot, ["status", "--porcelain"], { allowFail: true });
  return Boolean(status.stdout?.trim());
}

function pullLatest(gitRoot, branch) {
  console.log(`[ai-devkit:update-learnings] fetching origin…`);
  runGit(gitRoot, ["fetch", "origin"]);

  const onBranch = runGit(gitRoot, ["rev-parse", "--abbrev-ref", "HEAD"], { allowFail: true });
  const currentBranch = onBranch.stdout?.trim();

  if (currentBranch && currentBranch !== branch) {
    if (workingTreeDirty(gitRoot)) {
      console.warn(
        `[ai-devkit:update-learnings] on branch ${currentBranch} with local changes — skipping checkout to ${branch}`
      );
    } else {
      const localBranch = runGit(gitRoot, ["show-ref", "--verify", `refs/heads/${branch}`], {
        allowFail: true,
      });
      if (localBranch.status === 0) {
        runGit(gitRoot, ["checkout", branch]);
      } else {
        runGit(gitRoot, ["checkout", "-B", branch, `origin/${branch}`], { allowFail: true });
        if (runGit(gitRoot, ["rev-parse", "--abbrev-ref", "HEAD"], { allowFail: true }).status !== 0) {
          runGit(gitRoot, ["checkout", "-b", branch]);
        }
      }
    }
  }

  if (workingTreeDirty(gitRoot)) {
    console.warn("[ai-devkit:update-learnings] skipping pull — uncommitted changes in clone");
    return;
  }

  const activeBranch =
    runGit(gitRoot, ["rev-parse", "--abbrev-ref", "HEAD"], { allowFail: true }).stdout?.trim() ||
    branch;

  console.log(`[ai-devkit:update-learnings] pulling latest (${activeBranch})…`);
  const pull = runGit(gitRoot, ["pull", "--rebase", "origin", activeBranch], { allowFail: true });
  if (pull.status !== 0) {
    runGit(gitRoot, ["pull", "--ff-only", "origin", activeBranch], { allowFail: true });
  }
}

function listLearningFiles(gitRoot, config) {
  const base = path.join(gitRoot, config.learningsDir);
  if (!fs.existsSync(base)) die(`learnings dir missing: ${base}`);

  const files = [];
  function walk(dir, relPrefix = "") {
    for (const ent of fs.readdirSync(dir, { withFileTypes: true })) {
      const rel = relPrefix ? `${relPrefix}/${ent.name}` : ent.name;
      const full = path.join(dir, ent.name);
      if (ent.isDirectory()) walk(full, rel);
      else if (ent.name.endsWith(".md")) files.push(rel);
    }
  }
  walk(base);
  return files.sort();
}

function normalizeRelFile(fileArg, config) {
  let rel = fileArg.replace(/\\/g, "/").trim();
  if (rel.startsWith(".cursor/learnings/")) rel = rel.slice(".cursor/learnings/".length);
  if (rel.startsWith(config.learningsDir + "/")) rel = rel.slice(config.learningsDir.length + 1);
  if (rel.includes("..") || path.isAbsolute(rel)) die(`invalid --file path: ${fileArg}`);
  if (!rel.endsWith(".md")) die(`--file must be a .md under ${config.learningsDir}/`);
  return rel;
}

function formatEntry(title, text) {
  const date = new Date().toISOString().slice(0, 10);
  const heading = title?.trim()
    ? `### ${date} — ${title.trim()}`
    : `### ${date}`;
  const body = text
    .trim()
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter(Boolean)
    .slice(0, 3)
    .join("\n");
  if (!body) die("--text is required and must contain at least one non-empty line");
  return `${heading}\n${body}\n`;
}

function patchFile(filePath, entry, marker) {
  let content = fs.readFileSync(filePath, "utf8");
  if (!content.includes(marker)) {
    if (!content.endsWith("\n")) content += "\n";
    content += `\n${marker}\n`;
  }
  const idx = content.indexOf(marker);
  const insertAt = idx + marker.length;
  const before = content.slice(0, insertAt);
  const after = content.slice(insertAt);
  const needsGap = !after.startsWith("\n");
  const patched = `${before}\n\n${entry}${needsGap ? "\n" : ""}${after.replace(/^\n*/, "")}`;
  fs.writeFileSync(filePath, patched, "utf8");
}

function parseArgs(argv) {
  const out = {
    list: false,
    file: null,
    title: null,
    text: null,
    dryRun: false,
    noPush: false,
  };
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (a === "--list" || a === "-l") out.list = true;
    else if (a === "--file" || a === "-f") out.file = argv[++i];
    else if (a === "--title" || a === "-t") out.title = argv[++i];
    else if (a === "--text" || a === "-b") out.text = argv[++i];
    else if (a === "--dry-run") out.dryRun = true;
    else if (a === "--no-push") out.noPush = true;
    else if (a === "--help" || a === "-h") out.help = true;
    else die(`unknown argument: ${a}`);
  }
  return out;
}

function printHelp(config) {
  console.log(`ai-devkit update-learnings

Fetch latest ai-devkit, append a learning (patch only — never overwrites), commit, push.

Usage:
  ai-devkit update-learnings --list
  ai-devkit update-learnings --file <path> --text "<1-3 lines>" [--title "Short title"]
  ai-devkit update-learnings --file repoSpecific/dashboard-Learnings.md --text "..." [--dry-run] [--no-push]

Options:
  --list, -l           List learning files under ${config.learningsDir}/
  --file, -f           Target file (relative to ${config.learningsDir}/)
  --text, -b           Learning body (max 3 lines; required with --file)
  --title, -t          Optional heading suffix for the dated entry
  --dry-run            Show patch without git write/push
  --no-push            Commit locally but do not push

Env:
  AI_DEVKIT_GIT_ROOT   Local ai-devkit clone (default: ~/.ai-devkit/repo)
  AI_DEVKIT_GIT_URL    Clone URL if cache missing (${config.gitUrl})
  AI_DEVKIT_GIT_BRANCH Override branch (default: ${config.defaultBranch})
`);
}

function main() {
  const kitRoot = resolveKitRoot();
  const config = loadConfig(kitRoot);
  const args = parseArgs(process.argv.slice(2));

  if (args.help) {
    printHelp(config);
    process.exit(0);
  }

  const gitRoot = resolveGitRoot(config);

  if (args.list) {
    pullLatest(gitRoot, detectBranch(gitRoot, config));
    const files = listLearningFiles(gitRoot, config);
    if (files.length === 0) {
      console.log("(no learning files found)");
      process.exit(0);
    }
    for (const f of files) console.log(f);
    process.exit(0);
  }

  if (!args.file || !args.text) {
    printHelp(config);
    die("Provide --file and --text, or use --list");
  }

  const relFile = normalizeRelFile(args.file, config);
  const branch = detectBranch(gitRoot, config);

  pullLatest(gitRoot, branch);

  const targetPath = path.join(gitRoot, config.learningsDir, relFile);
  if (!fs.existsSync(targetPath)) {
    const available = listLearningFiles(gitRoot, config);
    die(
      `file not found: ${config.learningsDir}/${relFile}\nAvailable:\n  ${available.join("\n  ")}`
    );
  }

  const entry = formatEntry(args.title, args.text);
  console.log(`[ai-devkit:update-learnings] patching ${config.learningsDir}/${relFile}`);

  if (args.dryRun) {
    console.log("\n--- entry preview ---\n");
    console.log(entry);
    console.log("--- end preview (dry-run; no git changes) ---");
    process.exit(0);
  }

  patchFile(targetPath, entry, config.entryMarker);

  const relGitPath = path.posix.join(config.learningsDir, relFile.split(path.sep).join("/"));
  runGit(gitRoot, ["add", relGitPath]);

  const status = runGit(gitRoot, ["status", "--porcelain"]);
  if (!status.stdout.trim()) {
    console.log("[ai-devkit:update-learnings] nothing to commit");
    process.exit(0);
  }

  const commitTitle = args.title?.trim() || relFile;
  const commitMsg = `docs(learnings): add entry to ${relFile}\n\n${args.text.trim().slice(0, 200)}`;
  runGit(gitRoot, ["commit", "-m", commitMsg]);

  if (args.noPush) {
    console.log("[ai-devkit:update-learnings] committed locally (--no-push)");
    process.exit(0);
  }

  console.log(`[ai-devkit:update-learnings] pushing to origin/${branch}…`);
  runGit(gitRoot, ["push", "origin", branch]);
  console.log("[ai-devkit:update-learnings] done");
}

main();
