import { spawnSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";

/**
 * @param {string} command
 * @param {string} cwd
 */
export function runCommand(command, cwd) {
  const result = spawnSync(command, {
    shell: true,
    encoding: "utf8",
    cwd,
  });
  return {
    stdout: result.stdout ?? "",
    stderr: result.stderr ?? "",
    returncode: result.status ?? 1,
  };
}

/**
 * @param {string | undefined | null} cwd
 * @returns {string | { success: false, error: string }}
 */
export function validateWorkdir(cwd) {
  const workdir = path.resolve(cwd || ".");
  if (!fs.existsSync(path.join(workdir, "package.json"))) {
    return {
      success: false,
      error: `No package.json found in ${workdir}`,
    };
  }
  return workdir;
}

/**
 * @param {string | null | undefined} patchedVersions
 */
export function extractUpgradeTarget(patchedVersions) {
  if (!patchedVersions) return null;
  const match = patchedVersions.match(/(\d+\.\d+\.\d+(?:-[0-9A-Za-z.-]+)?)/);
  return match ? match[1] : null;
}

/**
 * @param {string} stdout
 * @param {string} workdir
 */
function parseAuditStdout(stdout, workdir) {
  /** @type {Array<Record<string, unknown>>} */
  const vulnerabilities = [];

  for (const line of stdout.split("\n")) {
    if (!line.trim()) continue;
    try {
      const data = JSON.parse(line);
      if (data?.type !== "auditAdvisory") continue;
      const advisory = data.data?.advisory;
      if (!advisory) continue;
      vulnerabilities.push({
        module: advisory.module_name,
        severity: advisory.severity,
        title: advisory.title,
        recommendation: advisory.recommendation,
        patched_versions: advisory.patched_versions,
        vulnerable_versions: advisory.vulnerable_versions,
        findings: advisory.findings ?? [],
      });
    } catch {
      continue;
    }
  }

  /** @type {Record<string, number>} */
  const severitySummary = {};
  for (const item of vulnerabilities) {
    const sev = String(item.severity ?? "unknown");
    severitySummary[sev] = (severitySummary[sev] ?? 0) + 1;
  }

  return {
    success: true,
    path: workdir,
    total: vulnerabilities.length,
    severity_summary: severitySummary,
    vulnerabilities,
  };
}

/**
 * @param {string | undefined | null} [cwd]
 */
export function runOssAudit(cwd) {
  const workdir = validateWorkdir(cwd);
  if (typeof workdir !== "string") return workdir;

  const result = runCommand("yarn audit --json", workdir);

  if (result.returncode !== 0 && !result.stdout) {
    return {
      success: false,
      error: result.stderr || "yarn audit failed",
    };
  }

  return parseAuditStdout(result.stdout, workdir);
}

/**
 * @param {Array<Record<string, unknown>>} vulnerabilities
 * @returns {Record<string, string>}
 */
function upgradeTargets(vulnerabilities) {
  /** @type {Record<string, string>} */
  const targets = {};
  for (const vuln of vulnerabilities) {
    const module = vuln.module;
    if (!module || typeof module !== "string") continue;
    const version = extractUpgradeTarget(
      typeof vuln.patched_versions === "string" ? vuln.patched_versions : null,
    );
    if (version) targets[module] = version;
  }
  return targets;
}

/**
 * @param {string} module
 * @param {string} version
 * @param {string} workdir
 */
function yarnUpgrade(module, version, workdir) {
  const cmd = `yarn upgrade "${module}@${version}"`;
  const result = runCommand(cmd, workdir);
  return {
    action: "upgrade",
    module,
    version,
    command: cmd,
    success: result.returncode === 0,
    stdout: result.stdout,
    stderr: result.stderr,
  };
}

/**
 * @param {string} module
 * @param {string} version
 * @param {string} workdir
 */
function addResolution(module, version, workdir) {
  const pkgPath = path.join(workdir, "package.json");
  let packageJson;
  try {
    packageJson = JSON.parse(fs.readFileSync(pkgPath, "utf8"));
  } catch (err) {
    return {
      action: "resolution",
      module,
      version,
      success: false,
      error: String(err),
    };
  }

  if (!packageJson.resolutions) packageJson.resolutions = {};
  const key = `**/${module}`;
  packageJson.resolutions[key] = version;

  try {
    fs.writeFileSync(pkgPath, `${JSON.stringify(packageJson, null, 2)}\n`, "utf8");
  } catch (err) {
    return {
      action: "resolution",
      module,
      version,
      success: false,
      error: String(err),
    };
  }

  const install = runCommand("yarn install", workdir);
  return {
    action: "resolution",
    module,
    version,
    resolution_key: key,
    success: install.returncode === 0,
    stdout: install.stdout,
    stderr: install.stderr,
  };
}

/**
 * @param {Array<Record<string, unknown>>} vulnerabilities
 * @param {string} workdir
 * @param {{ dryRun?: boolean }} [options]
 */
function applyFixes(vulnerabilities, workdir, { dryRun = false } = {}) {
  const targets = upgradeTargets(vulnerabilities);
  /** @type {Array<Record<string, unknown>>} */
  const fixes = [];

  for (const module of Object.keys(targets).sort()) {
    const version = targets[module];
    if (dryRun) {
      fixes.push({
        action: "upgrade",
        module,
        version,
        success: null,
        dry_run: true,
      });
      continue;
    }
    fixes.push(yarnUpgrade(module, version, workdir));
  }

  if (!dryRun) {
    runCommand("yarn install", workdir);
  }

  return fixes;
}

/**
 * @param {Record<string, unknown>} afterUpgrade
 * @param {string} workdir
 * @param {{ dryRun?: boolean }} [options]
 */
function applyResolutionsForRemaining(afterUpgrade, workdir, { dryRun = false } = {}) {
  const remaining = upgradeTargets(
    /** @type {Array<Record<string, unknown>>} */ (
      afterUpgrade.vulnerabilities ?? []
    ),
  );
  /** @type {Array<Record<string, unknown>>} */
  const resolutionFixes = [];

  for (const module of Object.keys(remaining).sort()) {
    const version = remaining[module];
    if (dryRun) {
      resolutionFixes.push({
        action: "resolution",
        module,
        version,
        success: null,
        dry_run: true,
      });
      continue;
    }
    resolutionFixes.push(addResolution(module, version, workdir));
  }

  return resolutionFixes;
}

/**
 * @param {string | undefined | null} [cwd]
 * @param {{ dryRun?: boolean }} [options]
 */
export function runOssRemediate(cwd, { dryRun = false } = {}) {
  const workdir = validateWorkdir(cwd);
  if (typeof workdir !== "string") return workdir;

  const before = runOssAudit(workdir);
  if (!before.success) {
    return {
      success: false,
      phase: "initial_scan",
      error: before.error ?? "Initial audit failed",
      before,
    };
  }

  if ((before.total ?? 0) === 0) {
    return {
      success: true,
      resolved: true,
      dry_run: dryRun,
      before,
      fixes: [],
      resolution_fixes: [],
      after: before,
      message: "No vulnerabilities found.",
    };
  }

  const fixes = applyFixes(before.vulnerabilities ?? [], workdir, { dryRun });

  if (dryRun) {
    return {
      success: true,
      resolved: null,
      dry_run: true,
      before,
      fixes,
      resolution_fixes: [],
      after: null,
      message: "Dry run: no changes applied. Re-run without --dry-run to fix.",
    };
  }

  const afterUpgrade = runOssAudit(workdir);
  /** @type {Array<Record<string, unknown>>} */
  let resolutionFixes = [];

  if ((afterUpgrade.total ?? 0) > 0) {
    resolutionFixes = applyResolutionsForRemaining(afterUpgrade, workdir, {
      dryRun: false,
    });
    runCommand("yarn install", workdir);
  }

  const after = runOssAudit(workdir);
  const resolved = Boolean(after.success) && (after.total ?? 0) === 0;

  return {
    success: Boolean(after.success),
    resolved,
    dry_run: false,
    before,
    fixes,
    after_upgrade_scan: afterUpgrade,
    resolution_fixes: resolutionFixes,
    after,
    message: resolved
      ? "All vulnerabilities resolved."
      : `${after.total ?? "?"} vulnerabilities remain after remediation.`,
  };
}
