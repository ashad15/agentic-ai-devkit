import fs from "node:fs";
import path from "node:path";

import { resolveReviewSlug } from "./diff.js";
import { resolveProject } from "./project.js";

export const TASKS_SCHEMA_VERSION = "2";

/**
 * @param {string} slug
 */
export function defaultTaskPaths(slug) {
  return {
    tasks_json: `.cursor/reviews/${slug}-tasks.json`,
    tasks_md: `.cursor/reviews/${slug}-tasks.md`,
  };
}

/**
 * @param {Record<string, unknown>} scan
 * @param {Record<string, unknown>} [stat]
 * @param {{
 *   slug: string,
 *   branch?: string,
 *   diffRange?: string,
 *   prNumber?: number | null,
 * }} meta
 */
export function buildTasksFromScan(scan, stat, meta) {
  const findings = /** @type {Array<Record<string, unknown>>} */ (
    scan.automated_findings ?? []
  );
  const checklist = /** @type {Array<Record<string, unknown>>} */ (
    scan.review_checklist ?? []
  );
  const highRisk = /** @type {string[]} */ (scan.high_risk_files ?? []);
  const rulesBasis =
    typeof scan.rules_basis === "string" ? scan.rules_basis : "pr-review.md";

  /** @type {Array<Record<string, unknown>>} */
  const automatedIssues = findings.map((f, index) => ({
    id: `auto-${index + 1}`,
    source: "automated_scan",
    status: "needs_verification",
    severity: f.severity,
    category: f.category,
    check_id: f.check_id,
    file: f.file,
    line: f.line ?? null,
    title: `${f.check_id} in ${f.file}`,
    whats_wrong: f.message,
    matched: f.matched,
    suggested_fix:
      "Confirm in the changed hunk; fix per pr-review.md region/API policies if valid.",
    author_action: ["Fix in this PR"],
    rules_section: rulesBasis,
  }));

  /** @type {Array<Record<string, unknown>>} */
  const checklistIssues = checklist.map((c, index) => {
    const related = /** @type {string[]} */ (c.related_files ?? []);
    const file = related[0] ?? "(see diff)";
    return {
      id: `checklist-${index + 1}`,
      source: "pr_review_checklist",
      status: "open",
      severity: c.severity,
      category: c.category,
      check_id: c.check_id,
      file,
      line: null,
      title: c.title,
      whats_wrong: c.whats_wrong,
      related_files: related,
      suggested_fix: c.suggested_fix,
      author_action: ["Fix in this PR", "Document test plan in PR"],
      rules_section: rulesBasis,
    };
  });

  /** @type {Array<Record<string, unknown>>} */
  const riskPathIssues = highRisk.map((filePath, index) => ({
    id: `risk-${index + 1}`,
    source: "high_risk_path",
    status: "open",
    severity: "important",
    category: "Risk",
    file: filePath,
    line: null,
    title: `High-risk path: ${filePath}`,
    whats_wrong:
      "Touched shared or sensitive module — full manual review required per pr-review.md.",
    suggested_fix:
      "Review diff hunks only; check permissions, Redux, routes, API region setup, blast radius.",
    author_action: ["Fix in this PR", "Document test plan in PR"],
    rules_section: rulesBasis,
  }));

  const issues = [...automatedIssues, ...checklistIssues, ...riskPathIssues];

  const blockerCount = issues.filter((i) => i.severity === "blocker").length;
  const importantCount = issues.filter((i) => i.severity === "important").length;

  return {
    schema_version: TASKS_SCHEMA_VERSION,
    generated_at: new Date().toISOString(),
    rules_basis: rulesBasis,
    slug: meta.slug,
    branch: meta.branch ?? null,
    pr_number: meta.prNumber ?? null,
    diff_range: meta.diffRange ?? scan.diff_range ?? null,
    diff_mode: scan.mode ?? null,
    tooling_only: scan.tooling_only ?? false,
    files_in_diff: scan.files_in_diff ?? 0,
    files_changed: stat?.files_changed ?? null,
    categories_scanned: scan.categories_scanned ?? [],
    summary: {
      automated_findings: findings.length,
      checklist_items: checklist.length,
      high_risk_paths: riskPathIssues.length,
      total_tasks: issues.length,
      blocker: blockerCount,
      important: importantCount,
      needs_verification: automatedIssues.length,
    },
    issues,
    workflow: {
      review_artifact: `.cursor/reviews/${meta.slug}-review.md`,
      note:
        "Scan per pr-review.md. Confirm automated hits in hunks; complete checklist tasks; write review artifact.",
    },
  };
}

/**
 * @param {Record<string, unknown>} tasks
 */
export function formatTasksMarkdown(tasks) {
  const summary = /** @type {Record<string, unknown>} */ (tasks.summary ?? {});
  const lines = [
    `# PR review tasks — ${tasks.slug}`,
    "",
    `**Generated:** ${tasks.generated_at}  `,
    `**Diff:** \`${tasks.diff_range ?? ""}\`  `,
    `**Branch:** ${tasks.branch ?? "—"}  `,
    "",
    "## Summary",
    "",
    "| Metric | Count |",
    "|--------|------:|",
    `| Automated findings (verify in hunk) | ${summary.automated_findings ?? 0} |`,
    `| pr-review.md checklist items | ${summary.checklist_items ?? 0} |`,
    `| High-risk path follow-ups | ${summary.high_risk_paths ?? summary.manual_followups ?? 0} |`,
    `| Total tasks | ${summary.total_tasks ?? issues.length} |`,
    `| Blocker | ${summary.blocker ?? 0} |`,
    `| Important | ${summary.important ?? 0} |`,
    "",
    `**Full review artifact:** \`${/** @type {{ review_artifact?: string }} */ (tasks.workflow ?? {}).review_artifact ?? ""}\``,
    "",
    `_Rules basis: **${tasks.rules_basis ?? "pr-review.md"}**. Automated items need hunk confirmation; checklist items require manual review per team rules._`,
    "",
  ];

  const issues = /** @type {Array<Record<string, unknown>>} */ (tasks.issues ?? []);
  if (!issues.length) {
    lines.push("## Tasks", "", "No automated issues. Continue manual review per team rules.");
    return lines.join("\n");
  }

  lines.push("## Tasks", "");

  for (const issue of issues) {
    const sev = issue.severity ?? "?";
    const cat = issue.category ?? "?";
    const status = issue.status ?? "open";
    lines.push(`### ${issue.id} — ${sev} · ${cat} · \`${status}\``);
    lines.push("");
    lines.push(`**File:** \`${issue.file}\`  `);
    if (issue.line != null) lines.push(`**Line:** ${issue.line}  `);
    lines.push(`**Source:** ${issue.source}  `);
    lines.push("");
    lines.push(`**What's wrong:** ${issue.whats_wrong}  `);
    if (issue.matched) lines.push(`**Matched:** \`${issue.matched}\`  `);
    lines.push("");
    lines.push(`**Suggested fix:** ${issue.suggested_fix}  `);
    lines.push("");
    const actions = /** @type {string[]} */ (issue.author_action ?? []);
    lines.push("**Author action:**");
    for (const a of actions) lines.push(`- [ ] ${a}`);
    lines.push("");
  }

  return lines.join("\n");
}

/**
 * @param {string | undefined | null} projectRoot
 * @param {Record<string, unknown>} tasks
 * @param {{ jsonPath?: string, mdPath?: string }} [opts]
 */
export function writeTaskFiles(projectRoot, tasks, opts = {}) {
  const root = resolveProject(projectRoot);
  const slug = String(tasks.slug ?? "unknown");
  const defaults = defaultTaskPaths(slug);
  const jsonRel = opts.jsonPath ?? defaults.tasks_json;
  const mdRel = opts.mdPath ?? defaults.tasks_md;

  const jsonAbs = path.join(root, jsonRel);
  const mdAbs = path.join(root, mdRel);

  fs.mkdirSync(path.dirname(jsonAbs), { recursive: true });
  fs.writeFileSync(jsonAbs, `${JSON.stringify(tasks, null, 2)}\n`, "utf8");
  fs.writeFileSync(mdAbs, `${formatTasksMarkdown(tasks)}\n`, "utf8");

  return {
    tasks_json_path: jsonRel,
    tasks_md_path: mdRel,
    tasks_json_absolute: jsonAbs,
    tasks_md_absolute: mdAbs,
  };
}

/**
 * @param {string | undefined | null} projectRoot
 * @param {{
 *   base?: string | null,
 *   mergeSha?: string | null,
 *   prNumber?: number | null,
 *   scan: Record<string, unknown>,
 *   stat?: Record<string, unknown>,
 *   branch?: string,
 *   write?: boolean,
 * }} opts
 */
export function buildAndMaybeWriteTasks(projectRoot, opts) {
  const root = resolveProject(projectRoot);
  const slug = resolveReviewSlug(root, {
    prNumber: opts.prNumber,
    mergeSha: opts.mergeSha,
  });

  const tasks = buildTasksFromScan(opts.scan, opts.stat, {
    slug,
    branch: opts.branch,
    diffRange: typeof opts.scan.diff_range === "string" ? opts.scan.diff_range : undefined,
    prNumber: opts.prNumber,
  });

  /** @type {Record<string, unknown>} */
  const result = {
    ...defaultTaskPaths(slug),
    tasks,
  };

  if (opts.write !== false) {
    const written = writeTaskFiles(root, tasks);
    Object.assign(result, written);
  }

  return result;
}
