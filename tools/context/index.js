#!/usr/bin/env node
/**
 * CLI for context bundles:
 *   intake JSON (jira / figma / notion) + importantFiles.json manifest (intake + code paths).
 */
import fs from "fs";
import path from "path";
import {
  createContextBundle,
  codeFilesFromHandoff,
  listContextBundles,
  mergeCodeFiles,
  nextContextId,
  normalizeRepoPath,
  parseCodeFileToken,
  resolveContextBundle,
  saveContextBundle,
  selfTest,
  syncContextBundle,
  syncContextFromHandoff,
} from "./contextBundle.js";

function argValue(args, flag) {
  const i = args.indexOf(flag);
  return i >= 0 && i + 1 < args.length ? args[i + 1] : null;
}

function hasFlag(args, flag) {
  return args.includes(flag);
}

function resolveIdArg(args) {
  return argValue(args, "--id") || argValue(args, "--cid");
}

function readJsonFileArg(filePath) {
  if (!filePath) return undefined;
  const abs = path.isAbsolute(filePath)
    ? filePath
    : path.resolve(process.cwd(), filePath);
  if (!fs.existsSync(abs)) throw new Error(`File not found: ${abs}`);
  const raw = fs.readFileSync(abs, "utf8");
  try {
    return JSON.parse(raw);
  } catch {
    return raw;
  }
}

function collectSources(args) {
  const sources = {};
  for (const key of ["jira", "figma", "notion"]) {
    const v = argValue(args, `--source-${key}`);
    if (v) sources[key] = v;
  }
  return sources;
}

/** Collect `--code 'group|path|intent'` tokens (repeatable). */
function collectCodeFiles(args) {
  const out = [];
  for (let i = 0; i < args.length; i++) {
    if (args[i] === "--code" && args[i + 1]) {
      out.push(parseCodeFileToken(args[i + 1]));
      i++;
    }
  }
  const manifestPath = argValue(args, "--code-manifest");
  if (manifestPath) {
    const parsed = readJsonFileArg(manifestPath);
    if (Array.isArray(parsed)) out.push(...parsed);
    else if (parsed?.code) out.push(...parsed.code);
  }
  const fromHandoff = argValue(args, "--from-handoff");
  if (fromHandoff) {
    const handoff = readJsonFileArg(fromHandoff);
    out.push(...codeFilesFromHandoff(handoff));
  }
  return mergeCodeFiles([], out);
}

function collectIntakeOpts(args) {
  const opts = {};
  const pairs = [
    ["jiraIntake", "--jira-intake"],
    ["figmaIntake", "--figma-intake"],
    ["notionIntake", "--notion-intake"],
  ];
  for (const [key, flag] of pairs) {
    const p = argValue(args, flag);
    if (p) {
      opts[`${key}Path`] = p;
      const parsed = readJsonFileArg(p);
      if (typeof parsed === "object") opts[key] = parsed;
    }
  }
  const legacyBrief = argValue(args, "--brief");
  if (legacyBrief && !opts.jiraIntakePath) {
    opts.jiraIntakePath = legacyBrief;
    const parsed = readJsonFileArg(legacyBrief);
    if (typeof parsed === "object") opts.jiraIntake = parsed;
  }
  return opts;
}

function usage() {
  console.error(`Usage:
  yarn context:resolve --id <id> [--json]
  yarn context:create --slug <slug> [--task-id <task_id>] [--jira-intake <path>] ...
       [--code 'group|path|intent'] [--code-manifest <path>] [--from-handoff <handoff.json>]
  yarn context:save --id <id> --task-id <task_id> [--code 'rs|src/...|intent'] ...
  yarn context:sync --task-id <task_id> [--id <id>] [--code ...] [--from-handoff <path>]
  yarn context:sync-handoff --task-id <task_id> --stage <planner|implementer|...>
  yarn context:next-id
  yarn context:list [--json]
  yarn context:selftest

Code file token format: --code 'rs|src/reusableSnippets/Modal.js|submit handler'
`);
  process.exit(1);
}

const args = process.argv.slice(2);
const cmd = args[0];

if (!cmd || cmd === "--help" || cmd === "-h") usage();

if (cmd === "selftest") {
  try {
    console.log(JSON.stringify(selfTest(), null, 2));
    process.exit(0);
  } catch (e) {
    console.error(e.message || e);
    process.exit(1);
  }
}

if (cmd === "next-id") {
  console.log(nextContextId());
  process.exit(0);
}

if (cmd === "list") {
  const bundles = listContextBundles();
  if (hasFlag(args, "--json")) {
    console.log(JSON.stringify(bundles, null, 2));
  } else if (bundles.length === 0) {
    console.log("No context bundles under docs/context/");
  } else {
    for (const b of bundles) {
      const intakes = (b.intakes || []).join(", ") || "none";
      console.log(
        `id ${b.id}  ${b.dir}  task=${b.task_id || "?"}  intakes=[${intakes}]  code_files=${b.code_file_count || 0}  updated=${b.updated_at || "?"}`
      );
    }
    console.log("\nResume with: /from-context <id>");
  }
  process.exit(0);
}

if (cmd === "resolve") {
  const id = resolveIdArg(args);
  if (!id) usage();
  const result = resolveContextBundle(id);
  if (hasFlag(args, "--json")) {
    console.log(JSON.stringify(result, null, 2));
    process.exit(result.found ? 0 : 1);
  }
  if (!result.found) {
    console.error(result.error);
    process.exit(1);
  }
  console.log(`# Context bundle id ${result.id}`);
  console.log(`bundle: ${result.bundleRel}`);
  console.log(`task_id: ${result.task_id}`);
  console.log(`importantFiles: ${result.importantFilesRel}`);
  console.log("files_to_read:");
  for (const f of result.filesToRead) console.log(`  - ${f}`);
  if (result.importantFiles?.intake?.length) {
    console.log("intake:");
    for (const e of result.importantFiles.intake) console.log(`  - [${e.role}] ${e.path}`);
  }
  if (result.importantFiles?.code?.length) {
    console.log("code:");
    for (const e of result.importantFiles.code) {
      const note = e.intent ? ` — ${e.intent}` : "";
      console.log(`  - [${e.group}] ${e.path}${note}`);
    }
  }
  process.exit(0);
}

function buildSaveOpts(args, requireId) {
  const taskId = argValue(args, "--task-id");
  const id = resolveIdArg(args);
  if (requireId && !id) usage();
  if (!taskId && requireId) usage();
  return {
    id,
    slug: argValue(args, "--slug"),
    taskId,
    sources: collectSources(args),
    codeFiles: collectCodeFiles(args),
    replaceCodeFiles: hasFlag(args, "--replace-code"),
    ...collectIntakeOpts(args),
  };
}

if (cmd === "create") {
  const slug = argValue(args, "--slug");
  if (!slug) usage();
  try {
    const result = createContextBundle({
      slug,
      taskId: argValue(args, "--task-id") || slug,
      sources: collectSources(args),
      codeFiles: collectCodeFiles(args),
      ...collectIntakeOpts(args),
    });
    printSaveResult(result, true);
    process.exit(0);
  } catch (e) {
    console.error(e.message || e);
    process.exit(1);
  }
}

if (cmd === "save") {
  try {
    const result = saveContextBundle(buildSaveOpts(args, true));
    printSaveResult(result, false);
    process.exit(0);
  } catch (e) {
    console.error(e.message || e);
    process.exit(1);
  }
}

if (cmd === "sync") {
  const taskId = argValue(args, "--task-id");
  if (!taskId) usage();
  try {
    const result = syncContextBundle({
      taskId,
      id: resolveIdArg(args),
      slug: argValue(args, "--slug"),
      sources: collectSources(args),
      codeFiles: collectCodeFiles(args),
      replaceCodeFiles: hasFlag(args, "--replace-code"),
      ...collectIntakeOpts(args),
    });
    printSaveResult(result, false);
    process.exit(0);
  } catch (e) {
    console.error(e.message || e);
    process.exit(1);
  }
}

if (cmd === "sync-handoff") {
  const taskId = argValue(args, "--task-id");
  const stageId = argValue(args, "--stage");
  if (!taskId || !stageId) usage();
  try {
    const result = syncContextFromHandoff({
      taskId,
      stageId,
      id: resolveIdArg(args),
      handoffPath: argValue(args, "--handoff"),
    });
    printSaveResult(result, false);
    process.exit(0);
  } catch (e) {
    console.error(e.message || e);
    process.exit(1);
  }
}

function printSaveResult(result, isCreate) {
  if (hasFlag(process.argv.slice(2), "--json")) {
    console.log(JSON.stringify(result, null, 2));
    return;
  }
  const verb = isCreate ? "Created" : "Saved";
  const intakes = Object.keys(result.index.intakes || {}).join(", ") || "(none)";
  let codeN = 0;
  try {
    const m = JSON.parse(
      fs.readFileSync(
        path.resolve(process.cwd(), result.importantFilesRel),
        "utf8"
      )
    );
    codeN = m.code?.length || 0;
  } catch {
    /* ignore */
  }
  console.log(`${verb} context bundle id ${result.index.id} → ${result.bundleRel}`);
  console.log(`importantFiles: ${result.importantFilesRel}`);
  console.log(`intakes: ${intakes}  |  code files: ${codeN}`);
  console.log(`\nResume later with: /from-context ${result.index.id}`);
}

usage();
