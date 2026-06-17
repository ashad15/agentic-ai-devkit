/**
 * Context bundle: Jira + Figma + Notion intake JSON + importantFiles.json manifest.
 * importantFiles.json lists intake paths AND important repo code files (RS, dashboard, etc.).
 * No plans or handoffs — those stay in docs/workflow/.
 * See docs/context/README.md.
 */
import fs from "fs";
import path from "path";
import {
  CONTEXT_ROOT,
  contextBundleDir,
  contextBundleDirName,
  contextFilesPath,
  contextIndexPath,
  figmaIntakePath,
  handoffPath,
  normalizeTaskId,
  rel,
} from "../intake/workflowPaths.js";

const SCHEMA_VERSION = "1.0.0";

const INTAKE_FILES = [
  { key: "jira_intake", role: "jira", filename: "jira-intake.json" },
  { key: "figma_intake", role: "figma", filename: "figma-intake.json" },
  { key: "notion_intake", role: "notion", filename: "notion-intake.json" },
];

/** @param {string} id */
export function normalizeContextId(id) {
  return String(id || "")
    .trim()
    .replace(/\D/g, "");
}

/** @param {object|null|undefined} index */
export function indexContextId(index) {
  if (!index) return null;
  return normalizeContextId(index.id || index.cid);
}

function ensureDir(dir) {
  fs.mkdirSync(dir, { recursive: true });
}

function readJsonSafe(filePath) {
  try {
    return JSON.parse(fs.readFileSync(filePath, "utf8"));
  } catch {
    return null;
  }
}

function statMtimeMs(filePath) {
  try {
    return fs.statSync(filePath).mtimeMs;
  } catch {
    return 0;
  }
}

function pathExists(p) {
  if (!p) return false;
  const abs = path.isAbsolute(p) ? p : path.resolve(process.cwd(), p);
  return fs.existsSync(abs);
}

/** Normalize to repo-relative POSIX path. */
export function normalizeRepoPath(p) {
  if (!p) return "";
  const abs = path.isAbsolute(p) ? p : path.resolve(process.cwd(), p);
  return rel(abs);
}

function writeIntakeJson(bundleDir, filename, data) {
  if (data === undefined || data === null) return null;
  const dest = path.join(bundleDir, filename);
  const payload =
    typeof data === "string" ? data : `${JSON.stringify(data, null, 2)}\n`;
  fs.writeFileSync(dest, payload, "utf8");
  return rel(dest);
}

function copyIntakeFile(src, dest) {
  if (!src || !fs.existsSync(src)) return false;
  ensureDir(path.dirname(dest));
  fs.copyFileSync(src, dest);
  return true;
}

/**
 * Parse `--code 'group|path|intent'` tokens.
 * @param {string} token
 */
export function parseCodeFileToken(token) {
  const parts = String(token).split("|");
  if (parts.length < 2) {
    return { group: "code", path: normalizeRepoPath(parts[0]), intent: undefined };
  }
  return {
    group: parts[0].trim() || "code",
    path: normalizeRepoPath(parts[1].trim()),
    intent: parts[2]?.trim() || undefined,
  };
}

/**
 * Merge code file entries by path (later wins).
 * @param {Array<{path: string, group: string, intent?: string}>} existing
 * @param {Array<{path: string, group: string, intent?: string}>} incoming
 */
export function mergeCodeFiles(existing, incoming) {
  const map = new Map();
  for (const e of existing || []) {
    if (e?.path) map.set(normalizeRepoPath(e.path), { ...e, path: normalizeRepoPath(e.path) });
  }
  for (const e of incoming || []) {
    if (e?.path) map.set(normalizeRepoPath(e.path), { ...e, path: normalizeRepoPath(e.path) });
  }
  return [...map.values()].sort((a, b) => a.path.localeCompare(b.path));
}

/**
 * Infer code group from repo path (rs, dashboard, redux, feature).
 * @param {string} filePath
 */
export function inferCodeGroup(filePath) {
  const p = String(filePath || "").toLowerCase().replace(/\\/g, "/");
  if (p.includes("reusablesnippets") || p.includes("reusable-snippets")) return "rs";
  if (p.includes("/dashboard/") || p.includes("dashboard")) return "dashboard";
  if (p.includes("/actions/") || p.includes("/reducers/") || p.includes("actiontypes")) {
    return "redux";
  }
  if (p.includes("/helpers/") || p.includes("/helper/")) return "helper";
  return "feature";
}

/**
 * Build code file entries from a validated stage handoff.
 * @param {object} handoff
 */
export function codeFilesFromHandoff(handoff) {
  if (!handoff) return [];
  const scope = handoff.task_scope || "";
  const paths = [...new Set([...(handoff.files_to_modify || []), ...(handoff.files_read || [])])];
  return paths.map((p) => ({
    path: normalizeRepoPath(p),
    group: inferCodeGroup(p),
    intent: scope,
  }));
}

/**
 * After planner/implementer: merge handoff file lists into importantFiles.json.
 * @param {object} opts
 * @param {string} opts.taskId
 * @param {string} opts.stageId e.g. planner, implementer
 * @param {string} [opts.handoffPath] defaults to docs/workflow/handoffs/<task_id>-<stage>.json
 */
export function syncContextFromHandoff(opts) {
  const taskId = normalizeTaskId(opts.taskId);
  const stageId = opts.stageId;
  if (!taskId || !stageId) throw new Error("taskId and stageId are required");

  const hp = opts.handoffPath || handoffPath(taskId, stageId);

  const abs = path.isAbsolute(hp) ? hp : path.resolve(process.cwd(), hp);

  if (!fs.existsSync(abs)) {
    throw new Error(`Handoff not found: ${rel(abs)}`);
  }

  const handoff = readJsonSafe(abs);
  return syncContextBundle({
    taskId,
    id: opts.id,
    codeFiles: codeFilesFromHandoff(handoff),
  });
}

/** @param {string} id */
export function findBundleDirById(id) {
  const n = normalizeContextId(id);
  if (!n) return null;
  if (!fs.existsSync(CONTEXT_ROOT)) return null;

  const matches = fs
    .readdirSync(CONTEXT_ROOT, { withFileTypes: true })
    .filter((d) => d.isDirectory() && d.name.startsWith(`${n}-`))
    .map((d) => path.join(CONTEXT_ROOT, d.name));

  if (matches.length === 0) return null;
  if (matches.length === 1) return matches[0];
  return matches.sort((a, b) => statMtimeMs(b) - statMtimeMs(a))[0];
}

/** @param {string} taskId */
export function findBundleByTaskId(taskId) {
  const normalized = normalizeTaskId(taskId);
  if (!normalized || !fs.existsSync(CONTEXT_ROOT)) return null;

  let latest = null;
  let latestMtime = 0;

  for (const d of fs.readdirSync(CONTEXT_ROOT, { withFileTypes: true })) {
    if (!d.isDirectory() || !/^\d+-/.test(d.name)) continue;
    const bundleDir = path.join(CONTEXT_ROOT, d.name);
    const index = readContextIndex(bundleDir);
    if (index && normalizeTaskId(index.task_id) === normalized) {
      const mtime = statMtimeMs(contextIndexPath(bundleDir));
      if (mtime >= latestMtime) {
        latestMtime = mtime;
        latest = bundleDir;
      }
    }
  }
  return latest;
}

/** @param {string} bundleDir */
export function readContextIndex(bundleDir) {
  const indexPath = contextIndexPath(bundleDir);
  if (!fs.existsSync(indexPath)) return null;
  return readJsonSafe(indexPath);
}

/** @param {string} bundleDir */
export function readImportantFiles(bundleDir) {
  const fp = contextFilesPath(bundleDir);
  if (!fs.existsSync(fp)) return null;
  const data = readJsonSafe(fp);
  if (!data) return null;
  if (data.files && !data.intake) {
    return {
      ...data,
      intake: data.files,
      code: data.code || [],
    };
  }
  return data;
}

function buildIntakeManifest(intakes) {
  return INTAKE_FILES.map(({ key, role }) => {
    const p = intakes[key];
    if (!p) return null;
    return { role, path: p, exists: pathExists(p) };
  }).filter(Boolean);
}

function buildCodeManifest(codeFiles) {
  return (codeFiles || []).map((entry) => ({
    group: entry.group || "code",
    path: normalizeRepoPath(entry.path),
    intent: entry.intent,
    exists: pathExists(entry.path),
  }));
}

function writeImportantFilesManifest({
  bundleDir,
  id,
  slug,
  taskId,
  updatedAt,
  intakes,
  codeFiles,
}) {
  const manifest = {
    schema_version: SCHEMA_VERSION,
    context_id: id,
    task_id: taskId,
    slug,
    updated_at: updatedAt,
    intake: buildIntakeManifest(intakes),
    code: buildCodeManifest(codeFiles),
  };

  fs.writeFileSync(
    contextFilesPath(bundleDir),
    `${JSON.stringify(manifest, null, 2)}\n`,
    "utf8"
  );

  return rel(contextFilesPath(bundleDir));
}

/**
 * @param {object} opts
 * @param {string} [opts.id]
 * @param {string} [opts.slug]
 * @param {string} opts.taskId
 * @param {object} [opts.sources]
 * @param {object|string} [opts.jiraIntake]
 * @param {object|string} [opts.figmaIntake]
 * @param {object|string} [opts.notionIntake]
 * @param {string} [opts.jiraIntakePath]
 * @param {string} [opts.figmaIntakePath]
 * @param {string} [opts.notionIntakePath]
 * @param {Array<{path: string, group: string, intent?: string}>} [opts.codeFiles]
 * @param {boolean} [opts.replaceCodeFiles] when true, do not merge with existing code entries
 */
export function saveContextBundle(opts) {
  const taskId = normalizeTaskId(opts.taskId);
  if (!taskId) throw new Error("taskId is required");

  let id = opts.id ? normalizeContextId(opts.id) : null;
  let slug = opts.slug ? normalizeTaskId(opts.slug) : null;

  const byTask = findBundleByTaskId(taskId);
  const byTaskIndex = byTask ? readContextIndex(byTask) : null;

  if (!id && byTaskIndex) id = indexContextId(byTaskIndex);
  if (!id && opts.id === undefined) id = nextContextId();
  if (!id) throw new Error("context id is required");

  const existingDir = id ? findBundleDirById(id) : byTask;
  const existingIndex = existingDir ? readContextIndex(existingDir) : byTaskIndex;
  const existingImportant = existingDir ? readImportantFiles(existingDir) : null;

  if (!slug && existingIndex?.slug) slug = existingIndex.slug;
  if (!slug) slug = taskId;

  const bundleDir =
    existingDir && existingIndex?.slug === slug
      ? existingDir
      : contextBundleDir(id, slug);

  ensureDir(bundleDir);

  const now = new Date().toISOString();
  const createdAt = existingIndex?.created_at || now;

  /** @type {Record<string, string>} */
  const intakes = { ...(existingIndex?.intakes || {}) };

  const intakeData = {
    jira_intake: opts.jiraIntake,
    figma_intake: opts.figmaIntake,
    notion_intake: opts.notionIntake,
  };

  const intakePaths = {
    jira_intake: opts.jiraIntakePath,
    figma_intake: opts.figmaIntakePath,
    notion_intake: opts.notionIntakePath,
  };

  for (const { key, filename } of INTAKE_FILES) {
    const data = intakeData[key];
    const srcPath = intakePaths[key];

    if (data !== undefined && data !== null) {
      const written = writeIntakeJson(bundleDir, filename, data);
      if (written) intakes[key] = written;
      continue;
    }

    if (srcPath) {
      const abs = path.isAbsolute(srcPath)
        ? srcPath
        : path.resolve(process.cwd(), srcPath);
      const dest = path.join(bundleDir, filename);
      if (copyIntakeFile(abs, dest)) intakes[key] = rel(dest);
      continue;
    }

    if (key === "figma_intake" && !intakes[key]) {
      const workflowFigma = figmaIntakePath(taskId);
      const dest = path.join(bundleDir, filename);
      if (copyIntakeFile(workflowFigma, dest)) intakes[key] = rel(dest);
      continue;
    }

    const existing = path.join(bundleDir, filename);
    if (fs.existsSync(existing)) intakes[key] = rel(existing);
  }

  const priorCode = opts.replaceCodeFiles ? [] : existingImportant?.code || [];
  const codeFiles = mergeCodeFiles(priorCode, opts.codeFiles || []);

  const importantFilesRel = writeImportantFilesManifest({
    bundleDir,
    id,
    slug,
    taskId,
    updatedAt: now,
    intakes,
    codeFiles,
  });

  const sources = { ...(existingIndex?.sources || {}) };
  if (opts.sources) {
    for (const k of ["jira", "figma", "notion"]) {
      if (opts.sources[k]) sources[k] = opts.sources[k];
    }
  }

  const index = {
    schema_version: SCHEMA_VERSION,
    id,
    slug,
    task_id: taskId,
    created_at: createdAt,
    updated_at: now,
    sources,
    intakes,
    important_files: importantFilesRel,
  };

  fs.writeFileSync(contextIndexPath(bundleDir), `${JSON.stringify(index, null, 2)}\n`, "utf8");

  return {
    bundleDir,
    index,
    importantFilesRel,
    bundleRel: rel(bundleDir),
    indexRel: rel(contextIndexPath(bundleDir)),
  };
}

export function createContextBundle(opts) {
  return saveContextBundle(opts);
}

export function syncContextBundle(opts) {
  let id = opts.id ? normalizeContextId(opts.id) : null;
  if (!id && opts.taskId) {
    const dir = findBundleByTaskId(opts.taskId);
    if (dir) id = indexContextId(readContextIndex(dir));
  }
  return saveContextBundle({ ...opts, id: id || undefined });
}

/** Add or update code file entries on an existing bundle. */
export function addCodeFilesToContext(opts) {
  return saveContextBundle({
    ...opts,
    codeFiles: opts.codeFiles,
  });
}

/** @param {string} id */
export function resolveContextBundle(id) {
  const bundleDir = findBundleDirById(id);
  const normalizedId = normalizeContextId(id);

  if (!bundleDir) {
    return {
      found: false,
      id: normalizedId,
      error: `No context bundle for id ${normalizedId} under docs/context/`,
    };
  }

  const index = readContextIndex(bundleDir);
  if (!index) {
    return {
      found: false,
      id: normalizedId,
      bundleDir,
      error: `Bundle directory exists but context.index.json is missing: ${rel(bundleDir)}`,
    };
  }

  const importantFiles = readImportantFiles(bundleDir);
  const importantFilesRel = rel(contextFilesPath(bundleDir));

  const filesToRead = [];
  const pushPath = (p) => {
    if (!p) return;
    const normalized = normalizeRepoPath(p);
    if (!filesToRead.includes(normalized)) filesToRead.push(normalized);
  };

  pushPath(importantFilesRel);

  if (importantFiles) {
    for (const entry of importantFiles.intake || []) {
      if (entry.exists !== false) pushPath(entry.path);
    }
    for (const entry of importantFiles.code || []) {
      pushPath(entry.path);
    }
  } else {
    for (const p of Object.values(index.intakes || {})) pushPath(p);
  }

  return {
    found: true,
    id: indexContextId(index),
    slug: index.slug,
    task_id: index.task_id,
    bundleDir,
    bundleRel: rel(bundleDir),
    importantFilesRel,
    index,
    importantFiles,
    filesToRead,
  };
}

export function nextContextId() {
  if (!fs.existsSync(CONTEXT_ROOT)) return "1";
  let max = 0;
  for (const name of fs.readdirSync(CONTEXT_ROOT, { withFileTypes: true })) {
    if (!name.isDirectory()) continue;
    const m = name.name.match(/^(\d+)-/);
    if (m) max = Math.max(max, Number(m[1]));
  }
  return String(max + 1);
}

export function listContextBundles() {
  if (!fs.existsSync(CONTEXT_ROOT)) return [];
  return fs
    .readdirSync(CONTEXT_ROOT, { withFileTypes: true })
    .filter((d) => d.isDirectory() && /^\d+-/.test(d.name))
    .map((d) => {
      const bundleDir = path.join(CONTEXT_ROOT, d.name);
      const index = readContextIndex(bundleDir);
      const important = readImportantFiles(bundleDir);
      return {
        dir: d.name,
        bundleRel: rel(bundleDir),
        id: indexContextId(index) || d.name.split("-")[0],
        slug: index?.slug,
        task_id: index?.task_id,
        updated_at: index?.updated_at,
        intakes: Object.keys(index?.intakes || {}),
        code_file_count: important?.code?.length || 0,
        important_files: index?.important_files || rel(contextFilesPath(bundleDir)),
      };
    })
    .sort((a, b) => Number(a.id) - Number(b.id));
}

export function selfTest() {
  const slug = "selftest";
  const taskId = "selftest-task";
  let bundleDir = null;

  try {
    const created = createContextBundle({
      slug,
      taskId,
      jiraIntake: { issue: "PROJ-1", summary: "selftest" },
      sources: { jira: "PROJ-1" },
      codeFiles: [
        { group: "rs", path: "src/reusableSnippets/Modal.js", intent: "submit handler" },
        { group: "dashboard", path: "src/components/dashboard/Settings.js", intent: "settings tab" },
      ],
    });

    bundleDir = created.bundleDir;

    const manifestPath = contextFilesPath(bundleDir);
    if (!fs.existsSync(manifestPath)) {
      throw new Error("importantFiles.json was not written");
    }
    if (!manifestPath.endsWith("importantFiles.json")) {
      throw new Error("manifest must be importantFiles.json");
    }

    const manifest = readImportantFiles(bundleDir);
    if (!manifest?.intake?.some((f) => f.role === "jira")) {
      throw new Error("importantFiles.json missing jira intake");
    }
    if (manifest.code?.length !== 2) {
      throw new Error("importantFiles.json missing code entries");
    }

    const resolved = resolveContextBundle(created.index.id);
    if (!resolved.found) throw new Error("resolve failed");
    if (!resolved.filesToRead.some((f) => f.endsWith("importantFiles.json"))) {
      throw new Error("missing importantFiles.json in filesToRead");
    }
    if (!resolved.filesToRead.some((f) => f.includes("reusableSnippets"))) {
      throw new Error("missing RS code path in filesToRead");
    }

    fs.rmSync(bundleDir, { recursive: true, force: true });
    return { ok: true };
  } catch (e) {
    if (bundleDir && fs.existsSync(bundleDir)) {
      fs.rmSync(bundleDir, { recursive: true, force: true });
    }
    throw e;
  }
}

export { contextBundleDirName, CONTEXT_ROOT, readImportantFiles as readContextFiles };
