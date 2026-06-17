/**
 * Canonical paths for docs/workflow artifacts (per task_id).
 * See docs/workflow/README.md and docs/workflow/test-cases/test-case-format.md.
 */
import path from "path";
import { fileURLToPath } from "url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
export const WORKFLOW_ROOT = path.resolve(__dirname, "..", "..", "docs", "workflow");
export const CONTEXT_ROOT = path.resolve(__dirname, "..", "..", "docs", "context");

export function normalizeTaskId(taskId) {
  return String(taskId || "")
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");
}

export function planPath(taskId) {
  return path.join(WORKFLOW_ROOT, "plans", `${normalizeTaskId(taskId)}.plan.md`);
}

export function planBriefPath(taskId) {
  return path.join(WORKFLOW_ROOT, "plans", `${normalizeTaskId(taskId)}.plan-brief.md`);
}

export function contextIndexPath(bundleDir) {
  return path.join(bundleDir, "context.index.json");
}

export function contextFilesPath(bundleDir) {
  return path.join(bundleDir, "importantFiles.json");
}

/** @deprecated alias — use importantFiles.json */
export function importantFilesPath(bundleDir) {
  return contextFilesPath(bundleDir);
}

export function contextBundleDirName(cid, slug) {
  const n = String(cid || "")
    .trim()
    .replace(/\D/g, "");
  const s = normalizeTaskId(slug || "context");
  return `${n}-${s}`;
}

export function contextBundleDir(cid, slug) {
  return path.join(CONTEXT_ROOT, contextBundleDirName(cid, slug));
}

export function figmaIntakePath(taskId) {
  return path.join(
    WORKFLOW_ROOT,
    "intake",
    `${normalizeTaskId(taskId)}-figma-intake.json`
  );
}

export function sheetIntakePath(taskId) {
  return path.join(
    WORKFLOW_ROOT,
    "intake",
    `${normalizeTaskId(taskId)}-sheet-intake.json`
  );
}

export function testCasePath(taskId) {
  return path.join(
    WORKFLOW_ROOT,
    "test-cases",
    `${normalizeTaskId(taskId)}-test-case.json`
  );
}

export function writebackPlanPath(taskId) {
  return path.join(
    WORKFLOW_ROOT,
    "writeback",
    `${normalizeTaskId(taskId)}-sheet-writeback.plan.json`
  );
}

export function handoffPath(taskId, stageId) {
  return path.join(
    WORKFLOW_ROOT,
    "handoffs",
    `${normalizeTaskId(taskId)}-${stageId}.json`
  );
}

/** Repo-relative POSIX path for docs/handoffs. */
export function rel(p) {
  return path.relative(path.resolve(WORKFLOW_ROOT, "..", ".."), p).split(path.sep).join("/");
}
