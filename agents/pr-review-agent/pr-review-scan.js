import { getDiff, parseAddedLinesFromPatch } from "./diff.js";
import {
  buildHighRiskPathParts,
  loadConsumerProfile,
} from "../../tools/kit/loadConsumerProfile.cjs";

const RULES_BASIS = "pr-review.md";

function createScanContext(projectRoot) {
  const root = projectRoot || process.cwd();
  let profile;
  try {
    profile = loadConsumerProfile(root);
  } catch {
    profile = { paths: {}, highRiskIncludes: [] };
  }

  const paths = profile.paths || {};
  const axiosHelper = paths.axiosHelper || "kit-profile/paths/axiosHelper";
  const highRiskParts = buildHighRiskPathParts(profile);

  const policyChecks = POLICY_CHECKS_BASE.map((check) => {
    if (check.id === "raw_axios_call") {
      return {
        ...check,
        message: `Raw axios call — use _axios/cachedAxios from ${axiosHelper} with path-only URL.`,
      };
    }
    return check;
  });

  const reviewChecklist = buildReviewChecklist(profile);

  return { profile, highRiskParts, policyChecks, reviewChecklist };
}

/** Regex policy checks — aligned with pr-review.md (Bugs, Correctness, Build). */
const POLICY_CHECKS_BASE = [
  {
    id: "config_static_host",
    pattern: /config\.(url|re_url|ce_url|aia_url|qab_url)/,
    severity: "blocker",
    category: "Bugs & breaking changes",
    message:
      "Uses config.* URL for API host — dashboard calls must use _axios/cachedAxios path-only URLs after region setup.",
    productionOnly: true,
  },
  {
    id: "explicit_baseURL",
    pattern: /baseURL\s*:/,
    severity: "blocker",
    category: "Bugs & breaking changes",
    message: "Explicit baseURL — bypasses region-aware interceptors in Axios.js.",
    productionOnly: true,
  },
  {
    id: "https_api_host",
    pattern: /https:\/\/api/,
    severity: "blocker",
    category: "Bugs & breaking changes",
    message: "Hard-coded https://api host in diff.",
    productionOnly: true,
  },
  {
    id: "axios_create_base",
    pattern: /axios\.create\s*\([^)]*baseURL/,
    severity: "blocker",
    category: "Bugs & breaking changes",
    message: "axios.create with baseURL — use _axios/cachedAxios instead.",
    productionOnly: true,
  },
  {
    id: "raw_axios_call",
    pattern: /\baxios\.(get|post|put|patch|delete)\s*\(/,
    severity: "blocker",
    category: "Bugs & breaking changes",
    message: "Raw axios call — use _axios/cachedAxios from paths.axiosHelper (AGENTS.md).",
    productionOnly: true,
  },
  {
    id: "fetch_in_src",
    pattern: /\bfetch\s*\(/,
    severity: "important",
    category: "Bugs & breaking changes",
    message:
      "fetch() in src/ — confirm not a dashboard API; use _axios after region setup if it is.",
    productionOnly: true,
  },
  {
    id: "dashboard_api_path",
    pattern: /['"`]\/v[123]\/[^'"`]+['"`]/,
    severity: "important",
    category: "Bugs & breaking changes",
    message:
      "Dashboard /v1|v2|v3 path — verify region URLs are set before this call (login/Init/onboarding).",
    productionOnly: true,
  },
  {
    id: "fetch_absolute_dashboard",
    pattern: /fetch\s*\(\s*[`'"].*\$\{.*config\.(url|re_url)/,
    severity: "blocker",
    category: "Bugs & breaking changes",
    message: "fetch() with config URL template — use _axios with path-only URL.",
    productionOnly: true,
  },
  {
    id: "react_app_env_legacy",
    pattern: /REACT_APP_[A-Z0-9_]+|process\.env\.REACT_APP_/,
    severity: "important",
    category: "Risk",
    message:
      "Legacy REACT_APP_* env — Vite migrations should use VITE_* and update deploy scripts.",
    productionOnly: false,
  },
  {
    id: "import_meta_env",
    pattern: /import\.meta\.env\.(?!MODE|DEV|PROD|SSR)/,
    severity: "important",
    category: "Risk",
    message: "import.meta.env usage — verify VITE_* parity in deploy/ and config.js.",
    productionOnly: false,
  },
  {
    id: "possible_secret",
    pattern: /(api[_-]?key|secret|password|token)\s*[:=]\s*['"][^'"]{8,}/i,
    severity: "blocker",
    category: "Correctness",
    message: "Possible secret or token literal in diff — remove before merge.",
    productionOnly: false,
  },
  {
    id: "redux_direct_state_assign",
    pattern: /state\.[a-zA-Z_]+\s*=[^=]/,
    severity: "important",
    category: "Stability",
    message: "Possible Redux state mutation — updates should be immutable.",
    productionOnly: true,
  },
  {
    id: "design_system_version_bump",
    pattern: /"design-system"\s*:\s*"[^"]+"/,
    severity: "important",
    category: "Bugs & breaking changes",
    message:
      "design-system version changed — grep all component call sites and update props per pr-review.md.",
    productionOnly: false,
  },
  {
    id: "reusable_snippets_submodule",
    pattern: /reusable-snippets/,
    severity: "important",
    category: "Risk",
    message:
      "reusable-snippets pointer or path changed — review submodule diff separately (high risk).",
    productionOnly: false,
  },
];

function buildReviewChecklist(profile) {
  const paths = profile.paths || {};
  const components = paths.components || "";
  const reducers = paths.reducers || "";
  const actions = paths.actions || "";
  const permissionKeys = paths.permissionKeys || "permissionKeys";
  const routesEntry = paths.routesEntry || "App.js";
  const initEntry = paths.initEntry || "Init.js";
  const axiosHelper = paths.axiosHelper || "Axios.js";
  const reusableSnippets = paths.reusableSnippets || "reusable-snippets";

  return [
  {
    id: "stability_hunk_review",
    category: "Stability",
    severity: "important",
    title: "Stability review (pr-review.md)",
    whats_wrong:
      "Changed UI/state code — verify null guards, async loading/error, Redux immutability, routes, and permissions in diff hunks only.",
    suggested_fix:
      "Walk each changed hunk: optional chaining on API data, useEffect deps, ProtectedRoute order, hasModulePermission for new UI.",
    match: (filePaths) =>
      filePaths.some(
        (p) =>
          (components && p.startsWith(components)) ||
          (reducers && p.startsWith(reducers)) ||
          p.includes("ProtectedRoute") ||
          p.includes("ModuleWrapper"),
      ),
  },
  {
    id: "performance_hunk_review",
    category: "Performance",
    severity: "important",
    title: "Performance review (pr-review.md)",
    whats_wrong:
      "Hooks/selectors/effects changed — check re-renders, duplicate API calls, list virtualization, and bundle impact.",
    suggested_fix:
      "Narrow useSelector; stabilize effect deps; avoid heavy imports in hot paths; match lazy-load patterns in App.js peers.",
    match: (paths, added) =>
      paths.some((p) => p.endsWith(".jsx") || p.endsWith(".js")) &&
      Object.values(added).some((lines) =>
        lines.some(([, c]) =>
          /useEffect|useSelector|connect\(|useMemo|useCallback/.test(c),
        ),
      ),
  },
  {
    id: "permissions_routes",
    category: "Risk",
    severity: "blocker",
    title: "Permissions & routes (pr-review.md)",
    whats_wrong:
      "Permission or route files touched — new UI must not ship without matching hasModulePermission / checkPermissions.",
    suggested_fix:
      "Trace new routes in App.js / ModuleWrapper; align PERMISSION_KEYS and pagewiseAccessAvailable with UI exposure.",
    match: (filePaths) =>
      filePaths.some(
        (p) =>
          p.includes(permissionKeys) ||
          p.includes("PermissionHelper") ||
          p.includes(routesEntry) ||
          p.includes("ProtectedRoute"),
      ),
  },
  {
    id: "region_api_order",
    category: "Bugs & breaking changes",
    severity: "blocker",
    title: "Region before API (pr-review.md)",
    whats_wrong:
      "Auth/init/API code changed — dashboard /v1|v2|v3 calls must run only after updateCurrentRegionURLSInLocalStorage (login/Init/onboarding).",
    suggested_fix:
      "Trace call order in changed file: region URL write → then _axios/cachedAxios. No static config.url hosts.",
    match: (filePaths, added) =>
      filePaths.some(
        (p) =>
          p.includes(initEntry) ||
          p.includes("login") ||
          p.includes("SecureLogin") ||
          p.includes(axiosHelper) ||
          (actions && p.startsWith(actions)),
      ) ||
      Object.values(added).some((lines) =>
        lines.some(
          ([, c]) =>
            /_axios|cachedAxios/.test(c) &&
            /\/v[123]\//.test(c) &&
            !/updateCurrentRegionURLSInLocalStorage|getURLForRegionForApi|getRegionForApi/.test(
              c,
            ),
        ),
      ),
  },
  {
    id: "design_system_call_sites",
    category: "Bugs & breaking changes",
    severity: "blocker",
    title: "Design-system call sites (pr-review.md)",
    whats_wrong:
      "Shared UI or design-system usage changed — every parent call site may need new/changed props in the same PR.",
    suggested_fix:
      "rg component name under src/ (and reusable-snippets if in diff); update all parents or document safe default.",
    match: (filePaths, added) =>
      filePaths.some((p) => p.includes("design-system") || p.includes(reusableSnippets)) ||
      Object.values(added).some((lines) =>
        lines.some(([, c]) => /from ['"]design-system['"]|<[A-Z][a-zA-Z]+/.test(c)),
      ),
  },
  {
    id: "build_deploy_migration",
    category: "Risk",
    severity: "important",
    title: "Build & deploy migration (pr-review.md)",
    whats_wrong:
      "Vite/env/deploy touched — verify VITE_* parity, config.js fallbacks, deploy script consistency, and PWA/cache QA.",
    suggested_fix:
      "Grep REACT_APP_* leftovers; align deploy/*.sh with package.json scripts; note hard-refresh QA if assets change.",
    match: (paths) =>
      paths.some(
        (p) =>
          p.includes("vite.config") ||
          p.includes("deploy/") ||
          p === "package.json" ||
          p.includes("index.html"),
      ),
  },
  {
    id: "api_contract_change",
    category: "Risk",
    severity: "important",
    title: "API contract review (pr-review.md)",
    whats_wrong:
      "Action or API layer changed — confirm request/response shape with backend or document coordinated deploy.",
    suggested_fix:
      "List breaking URL or payload changes in PR description; verify reducer + action type updates.",
    match: (filePaths) => actions && filePaths.some((p) => p.startsWith(actions)),
  },
  ];
}

/**
 * @param {string[]} paths
 */
function isToolingOnly(paths) {
  return !paths.some((p) => p.startsWith("src/"));
}

/**
 * @param {Record<string, Array<[number, string]>>} added
 */
function scanAddedLines(added, policyChecks) {
  /** @type {Array<Record<string, unknown>>} */
  const findings = [];

  for (const [filePath, lines] of Object.entries(added)) {
    const scanProduction = filePath.startsWith("src/");
    for (const [lineNo, content] of lines) {
      const stripped = content.trim();
      if (!stripped || stripped.startsWith("//") || stripped.startsWith("*")) {
        continue;
      }
      for (const check of policyChecks) {
        if (check.productionOnly && !scanProduction && check.id !== "possible_secret") {
          continue;
        }
        const m = check.pattern.exec(content);
        if (m) {
          findings.push({
            check_id: check.id,
            severity: check.severity,
            category: check.category,
            file: filePath,
            line: lineNo,
            message: check.message,
            matched: m[0].slice(0, 120),
            rules_section: RULES_BASIS,
          });
        }
      }
    }
  }

  return findings;
}

/**
 * @param {string[]} paths
 * @param {Record<string, Array<[number, string]>>} added
 */
function buildChecklistItems(paths, added, reviewChecklist) {
  return reviewChecklist.filter((item) => item.match(paths, added)).map((item) => ({
    check_id: item.id,
    category: item.category,
    severity: item.severity,
    title: item.title,
    whats_wrong: item.whats_wrong,
    suggested_fix: item.suggested_fix,
    related_files: paths.filter((p) =>
      item.match([p], { [p]: added[p] ?? [] }),
    ),
    rules_section: RULES_BASIS,
  }));
}

/**
 * Full PR scan per pr-review.md: policy regex on added lines, high-risk paths, category checklist.
 *
 * @param {string | undefined | null} [projectRoot]
 * @param {{ base?: string | null, mergeSha?: string | null }} [opts]
 */
export function runPrReviewScan(projectRoot, { base, mergeSha } = {}) {
  const ctx = createScanContext(projectRoot);
  const diffPayload = getDiff(projectRoot, {
    base,
    mergeSha,
    maxChars: 500_000,
  });
  const added = parseAddedLinesFromPatch(diffPayload.diff);
  const paths = Object.keys(added);

  const automated_findings = scanAddedLines(added, ctx.policyChecks);
  const highRisk = paths.filter((p) =>
    ctx.highRiskParts.some((part) => p.includes(part)),
  );
  const review_checklist = buildChecklistItems(paths, added, ctx.reviewChecklist);

  const categories = [
    ...new Set([
      ...automated_findings.map((f) => f.category),
      ...review_checklist.map((c) => c.category),
    ]),
  ];

  return {
    rules_basis: RULES_BASIS,
    diff_range: diffPayload.diff_range,
    mode: diffPayload.mode,
    files_in_diff: paths.length,
    tooling_only: isToolingOnly(paths),
    high_risk_files: highRisk,
    automated_findings,
    review_checklist,
    categories_scanned: categories,
    finding_count: automated_findings.length,
    checklist_count: review_checklist.length,
    blocker_count: automated_findings.filter((f) => f.severity === "blocker").length,
  };
}

/** @deprecated Use runPrReviewScan — kept for callers expecting scanDiff. */
export function scanDiff(projectRoot, opts) {
  return runPrReviewScan(projectRoot, opts);
}

/**
 * @param {Record<string, unknown>} scan
 */
export function formatScanMarkdown(scan) {
  const lines = [
    "## PR review scan (pr-review.md)",
    "",
    `**Rules basis:** \`${scan.rules_basis ?? RULES_BASIS}\``,
    `**Diff:** \`${scan.diff_range ?? ""}\``,
    `**Files in diff:** ${scan.files_in_diff ?? 0}`,
    `**Tooling-only PR:** ${scan.tooling_only}`,
    "",
  ];

  const hr = /** @type {string[]} */ (scan.high_risk_files ?? []);
  if (hr.length) {
    lines.push("### High-risk paths touched");
    for (const p of hr) lines.push(`- \`${p}\``);
    lines.push("");
  }

  const checklist = /** @type {Array<Record<string, unknown>>} */ (
    scan.review_checklist ?? []
  );
  if (checklist.length) {
    lines.push("### Category checklist (manual confirmation in hunks)");
    for (const c of checklist) {
      lines.push(`- **${c.severity}** · ${c.category} — ${c.title}`);
    }
    lines.push("");
  }

  const findings = /** @type {Array<Record<string, unknown>>} */ (
    scan.automated_findings ?? []
  );
  if (!findings.length && !checklist.length) {
    lines.push(
      "No automated policy hits. Continue manual review per pr-review.md / pr-review-diff.md.",
    );
    return lines.join("\n");
  }

  if (findings.length) {
    lines.push("### Automated findings (verify in diff hunks)");
    lines.push("");
    lines.push("| Severity | File | Line | Check |");
    lines.push("|----------|------|------|-------|");
    for (const f of findings) {
      lines.push(
        `| ${f.severity} | \`${f.file}\` | ${f.line ?? "—"} | ${f.check_id} |`,
      );
    }
    lines.push("");
    findings.forEach((f, i) => {
      lines.push(`#### Auto #${i + 1} — ${f.severity} · ${f.category}`);
      lines.push(`**File:** \`${f.file}\`  `);
      if (f.line) lines.push(`**Line:** ${f.line}  `);
      lines.push(`**Note:** ${f.message}  `);
      lines.push(`**Matched:** \`${f.matched}\``);
      lines.push("");
    });
  }

  lines.push(
    "_Findings are written to `.cursor/reviews/<slug>-tasks.json` and `-tasks.md` when using `tasks` / `write_pr_review_task_file`._",
  );
  return lines.join("\n");
}
