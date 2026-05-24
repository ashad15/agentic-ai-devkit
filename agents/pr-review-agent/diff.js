import { spawnSync } from "node:child_process";

import { resolveProject } from "./project.js";

const DEFAULT_BASE = "origin/master";
const MERGE_BASE_FALLBACK = "master";

/**
 * @param {string} root
 * @param {string[]} args
 */
function runGit(root, ...args) {
  const result = spawnSync("git", args, {
    cwd: root,
    encoding: "utf8",
  });
  if (result.status !== 0) {
    const err = (result.stderr || result.stdout || "").trim();
    throw new Error(`git ${args.join(" ")} failed: ${err}`);
  }
  return result.stdout ?? "";
}

/**
 * @param {string} root
 * @param {string} ref
 */
function refExists(root, ref) {
  const result = spawnSync("git", ["rev-parse", "--verify", ref], {
    cwd: root,
    encoding: "utf8",
  });
  return result.status === 0;
}

/**
 * @param {string} root
 * @param {string | undefined | null} [base]
 */
export function resolveBaseRef(root, base) {
  if (base) {
    if (!refExists(root, base)) {
      throw new Error(`Base ref not found: ${base}`);
    }
    return base;
  }
  if (refExists(root, DEFAULT_BASE)) return DEFAULT_BASE;
  const local = `origin/${MERGE_BASE_FALLBACK}`;
  if (refExists(root, local)) return local;
  if (refExists(root, MERGE_BASE_FALLBACK)) return MERGE_BASE_FALLBACK;
  throw new Error("No master base ref found. Run: git fetch origin master");
}

/**
 * @param {string} root
 * @param {string | undefined | null} [base]
 */
export function fetchBase(root, base) {
  const baseRef = resolveBaseRef(root, base);
  if (baseRef.startsWith("origin/")) {
    const slash = baseRef.indexOf("/");
    const remote = baseRef.slice(0, slash);
    const branch = baseRef.slice(slash + 1);
    spawnSync("git", ["fetch", remote, branch], {
      cwd: root,
      encoding: "utf8",
    });
  }
  return baseRef;
}

/**
 * @param {string} root
 */
export function currentBranch(root) {
  return runGit(root, "rev-parse", "--abbrev-ref", "HEAD").trim();
}

/**
 * @param {string} branch
 */
export function slugFromBranch(branch) {
  return branch.replace(/\//g, "-").trim() || "unknown-branch";
}

/**
 * @param {string} root
 * @param {{ prNumber?: number | null, mergeSha?: string | null }} [opts]
 */
export function resolveReviewSlug(root, { prNumber, mergeSha } = {}) {
  if (prNumber != null) return `PR-${prNumber}`;
  if (mergeSha) {
    const short = mergeSha.length >= 7 ? mergeSha.slice(0, 7) : mergeSha;
    return `merge-${short}`;
  }
  return slugFromBranch(currentBranch(root));
}

/**
 * @param {string} stat
 */
export function parseDiffStat(stat) {
  /** @type {Array<{ path: string, insertions: number, deletions: number }>} */
  const files = [];
  for (const raw of stat.split("\n")) {
    const line = raw.trim();
    if (!line.includes("|") || line.endsWith("changed")) continue;
    const parts = line.split("|");
    if (parts.length !== 2) continue;
    const pathPart = parts[0].trim();
    const changes = parts[1].trim();
    let insertions = 0;
    let deletions = 0;
    const insMatch = changes.match(/(\d+)\s+insertion/);
    if (insMatch) insertions = Number(insMatch[1]);
    const delMatch = changes.match(/(\d+)\s+deletion/);
    if (delMatch) deletions = Number(delMatch[1]);
    files.push({ path: pathPart, insertions, deletions });
  }
  return files;
}

/**
 * @param {string | undefined | null} [projectRoot]
 * @param {{ base?: string | null, mergeSha?: string | null, mergeParent?: number }} [opts]
 */
export function getDiffStat(projectRoot, { base, mergeSha, mergeParent = 1 } = {}) {
  const root = resolveProject(projectRoot);
  let stat;
  let diffRange;
  let mode;

  if (mergeSha) {
    const left = `${mergeSha}^${mergeParent}`;
    const right = `${mergeSha}^${mergeParent + 1}`;
    stat = runGit(root, "diff", `${left}...${right}`, "--stat");
    diffRange = `${left}...${right}`;
    mode = "merged-branch";
  } else {
    const baseRef = fetchBase(root, base);
    stat = runGit(root, "diff", `${baseRef}...HEAD`, "--stat");
    diffRange = `${baseRef}...HEAD`;
    mode = "branch";
  }

  const files = parseDiffStat(stat);
  const trimmed = stat.trim();
  return {
    project_root: root,
    diff_range: diffRange,
    mode,
    stat: trimmed,
    files_changed: files.length,
    files,
    is_empty: !trimmed,
  };
}

/**
 * @param {string | undefined | null} [projectRoot]
 * @param {{ base?: string | null, mergeSha?: string | null, maxChars?: number }} [opts]
 */
export function getDiff(projectRoot, { base, mergeSha, maxChars = 120_000 } = {}) {
  const root = resolveProject(projectRoot);
  let diff;
  let diffRange;
  let mode;

  if (mergeSha) {
    const left = `${mergeSha}^1`;
    const right = `${mergeSha}^2`;
    diff = runGit(root, "diff", `${left}...${right}`);
    diffRange = `${left}...${right}`;
    mode = "merged-branch";
  } else {
    const baseRef = fetchBase(root, base);
    diff = runGit(root, "diff", `${baseRef}...HEAD`);
    diffRange = `${baseRef}...HEAD`;
    mode = "branch";
  }

  const truncated = diff.length > maxChars;
  if (truncated) {
    diff =
      diff.slice(0, maxChars) +
      "\n\n... [diff truncated — use gh pr diff or git diff locally for full output]\n";
  }

  return {
    project_root: root,
    diff_range: diffRange,
    mode,
    truncated,
    diff,
    char_count: diff.length,
  };
}

/**
 * @param {string | undefined | null} [projectRoot]
 */
export function getWorkingTreeDiff(projectRoot) {
  const root = resolveProject(projectRoot);
  const unstaged = runGit(root, "diff");
  const staged = runGit(root, "diff", "--cached");
  return {
    unstaged: unstaged.trim() || null,
    staged: staged.trim() || null,
    has_uncommitted: Boolean(unstaged.trim() || staged.trim()),
  };
}

/**
 * @param {string} patch
 * @returns {Record<string, Array<[number, string]>>}
 */
export function parseAddedLinesFromPatch(patch) {
  /** @type {Record<string, Array<[number, string]>>} */
  const byFile = {};
  let currentFile = null;
  let newLine = 0;

  for (const line of patch.split("\n")) {
    if (line.startsWith("+++ b/")) {
      currentFile = line.slice(6).trim();
      byFile[currentFile] = [];
      newLine = 0;
      continue;
    }
    if (line.startsWith("@@")) {
      const m = line.match(/\+(\d+)/);
      newLine = m ? Number(m[1]) : 0;
      continue;
    }
    if (!currentFile) continue;
    if (line.startsWith("+") && !line.startsWith("+++")) {
      byFile[currentFile].push([newLine, line.slice(1)]);
      newLine += 1;
    } else if (line.startsWith("-") && !line.startsWith("---")) {
      continue;
    } else if (line.startsWith(" ")) {
      newLine += 1;
    }
  }

  return byFile;
}
