/**
 * Canonical paths for docs/workflow artifacts (per task_id).
 * See docs/workflow/README.md and docs/workflow/test-cases/test-case-format.md.
 */
import path from "path";
import { fileURLToPath } from "url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
export const WORKFLOW_ROOT = path.resolve(__dirname, "..", "..", "docs", "workflow");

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
