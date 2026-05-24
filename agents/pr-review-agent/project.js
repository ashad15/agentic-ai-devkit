import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));

export const RULE_FILES = ["pr-review.md", "pr-review-diff.md"];

/**
 * @param {string | undefined | null} [projectRoot]
 */
export function resolveProject(projectRoot) {
  const root = path.resolve(
    projectRoot || process.env.PR_REVIEW_PROJECT_ROOT || process.cwd(),
  );
  if (!fs.existsSync(root) || !fs.statSync(root).isDirectory()) {
    throw new Error(`Project root does not exist: ${root}`);
  }
  return root;
}

/**
 * @param {string} projectRoot
 */
export function findReviewRules(projectRoot) {
  const rulesDir = path.join(projectRoot, ".cursor", "rules");
  /** @type {Record<string, string | null>} */
  const found = {};
  for (const name of RULE_FILES) {
    const p = path.join(rulesDir, name);
    found[name] = fs.existsSync(p) ? p : null;
  }
  return found;
}

export function bundledRulesDir() {
  return path.join(__dirname, "bundled_rules");
}
