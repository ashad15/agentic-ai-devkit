#!/usr/bin/env node
"use strict";

import fs from "node:fs";
import path from "node:path";
import { execSync } from "node:child_process";
import { fileURLToPath } from "node:url";
import { loadConsumerProfile } from "../kit/loadConsumerProfile.cjs";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, "../..");
const SCHEMA_PATH = path.join(ROOT, "docs", "workflow", "schemas", "stage-handoff.schema.json");
const HANDOFFS_DIR = path.join(ROOT, "docs", "workflow", "handoffs");
const CONSISTENCY_LOG = path.join(HANDOFFS_DIR, "consistency-log.jsonl");
const QUERY_ID_RE = /^q:[a-z0-9:-]+\([^)]*\)@[a-f0-9]{8,}$/i;
const STAGES = new Set(["context", "planner", "implementer", "testCaseWriter", "validator", "reviewer"]);

const SECRET_PATTERNS = [
  { name: "stripe_live", re: /sk_live_[0-9a-zA-Z]{10,}/ },
  { name: "aws_access_key", re: /AKIA[0-9A-Z]{16}/ },
  { name: "github_pat", re: /ghp_[0-9a-zA-Z]{20,}/ },
  { name: "generic_secret", re: /secret[_-]?(key|token|id)?[='":\s]+[A-Za-z0-9/+]{20,}/i },
];

function norm(s) {
  return String(s || "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, " ")
    .trim();
}

function jaccard(a, b) {
  const sa = new Set(norm(a).split(/\s+/).filter(Boolean));
  const sb = new Set(norm(b).split(/\s+/).filter(Boolean));
  if (!sa.size || !sb.size) return 0;
  let inter = 0;
  for (const t of sa) if (sb.has(t)) inter += 1;
  const uni = new Set([...sa, ...sb]).size;
  return inter / uni;
}

function hasGraphOrSkipEvidence(h) {
  if (typeof h.graphify_skip_reason === "string" && h.graphify_skip_reason.trim()) return true;
  for (const ev of h.evidence_refs || []) {
    if (ev.kind === "graph_query") return true;
    const r = ev.ref || "";
    const gq = ev.graph_query_id || "";
    if (QUERY_ID_RE.test(r) || QUERY_ID_RE.test(gq)) return true;
  }
  return false;
}

function addErr(errors, msg) {
  errors.push(msg);
}

function validateBySchemaShape(handoff, schema, errors) {
  // Enforce unknown-field rejection + required fields from schema.
  const allowedTop = new Set(Object.keys(schema.properties || {}));
  for (const key of Object.keys(handoff)) {
    if (!allowedTop.has(key)) addErr(errors, `Unknown top-level field: ${key}`);
  }

  for (const req of schema.required || []) {
    if (!(req in handoff)) addErr(errors, `Missing required field: ${req}`);
  }

  const typeChecks = [
    ["task_id", "string"],
    ["stage_id", "string"],
    ["task_scope", "string"],
    ["decision", "string"],
    ["next_action", "string"],
    ["reflection_check", "string"],
  ];
  for (const [k, t] of typeChecks) {
    if (k in handoff && typeof handoff[k] !== t) addErr(errors, `${k} must be ${t}`);
  }

  const arrChecks = ["inputs", "assumptions", "files_read", "files_to_modify", "forbidden_actions", "risks"];
  for (const k of arrChecks) {
    if (!(k in handoff)) continue;
    if (!Array.isArray(handoff[k])) addErr(errors, `${k} must be an array`);
  }

  if ("scope_contract" in handoff) {
    const sc = handoff.scope_contract;
    if (typeof sc !== "object" || sc === null || Array.isArray(sc)) {
      addErr(errors, "scope_contract must be an object");
    } else {
      const allowedScope = new Set(["stage", "allowed_write_roots", "forbidden_prefixes"]);
      for (const key of Object.keys(sc)) {
        if (!allowedScope.has(key)) addErr(errors, `Unknown scope_contract field: ${key}`);
      }
      if ("stage" in sc && typeof sc.stage !== "string") addErr(errors, "scope_contract.stage must be string");
      for (const arrK of ["allowed_write_roots", "forbidden_prefixes"]) {
        if (!(arrK in sc)) continue;
        if (!Array.isArray(sc[arrK])) {
          addErr(errors, `scope_contract.${arrK} must be an array`);
        } else if (sc[arrK].some((x) => typeof x !== "string" || !x.trim())) {
          addErr(errors, `scope_contract.${arrK} must contain non-empty strings`);
        }
      }
    }
  }

  if (!Array.isArray(handoff.evidence_refs)) {
    addErr(errors, "evidence_refs must be an array");
  } else {
    for (const [i, ev] of handoff.evidence_refs.entries()) {
      if (typeof ev !== "object" || ev === null || Array.isArray(ev)) {
        addErr(errors, `evidence_refs[${i}] must be an object`);
        continue;
      }
      const allowedEv = new Set(["kind", "ref", "captured_at", "graph_query_id"]);
      for (const key of Object.keys(ev)) {
        if (!allowedEv.has(key)) addErr(errors, `Unknown evidence_refs[${i}] field: ${key}`);
      }
      if (!ev.kind || !ev.ref || !ev.captured_at) {
        addErr(errors, `evidence_refs[${i}] missing required fields (kind, ref, captured_at)`);
      }
    }
  }
}

function getTaskHistory(taskId, currentPath) {
  if (!fs.existsSync(HANDOFFS_DIR)) return [];
  const files = fs.readdirSync(HANDOFFS_DIR).filter((f) => f.endsWith(".json"));
  const out = [];
  for (const f of files) {
    const fp = path.join(HANDOFFS_DIR, f);
    if (path.resolve(fp) === path.resolve(currentPath)) continue;
    try {
      const parsed = JSON.parse(fs.readFileSync(fp, "utf8"));
      if (parsed.task_id === taskId) out.push({ file: fp, data: parsed });
    } catch {
      // ignore invalid historical files
    }
  }
  return out;
}

function validateDriftAndPrecedence(handoff, history, errors) {
  if (!STAGES.has(handoff.stage_id)) {
    addErr(errors, `Unknown stage_id: ${handoff.stage_id}`);
  }

  if (!hasGraphOrSkipEvidence(handoff)) {
    addErr(
      errors,
      'Evidence gate failed: set non-empty "graphify_skip_reason" OR cite graph evidence (kind "graph_query" and/or q:...(...)@<hex>).',
    );
  }

  const planner = history
    .map((h) => h.data)
    .filter((d) => d.stage_id === "planner")
    .sort((a, b) => String(b.next_action || "").localeCompare(String(a.next_action || "")))[0];

  if (handoff.stage_id !== "planner" && !planner) {
    addErr(errors, `Drift guardrail: no prior planner handoff found for task_id=${handoff.task_id}`);
  }

  if (planner && handoff.stage_id !== "planner") {
    const sim = jaccard(handoff.task_scope, planner.task_scope);
    if (sim < 0.35) {
      addErr(
        errors,
        `Prompt deviation detected: task_scope drift vs planner (similarity=${sim.toFixed(2)} < 0.35).`,
      );
    }
  }

  if (planner && (handoff.stage_id === "implementer" || handoff.stage_id === "testCaseWriter")) {
    const plannerScope = planner.scope_contract || {};
    const allowedRoots = plannerScope.allowed_write_roots || [];
    const forbiddenPrefixes = plannerScope.forbidden_prefixes || [];
    for (const f of handoff.files_to_modify || []) {
      if (forbiddenPrefixes.some((p) => String(f).startsWith(p))) {
        addErr(errors, `File modification forbidden by planner scope_contract.forbidden_prefixes: ${f}`);
      }
      if (allowedRoots.length && !allowedRoots.some((r) => String(f).startsWith(r))) {
        addErr(errors, `File modification outside planner allowed_write_roots: ${f}`);
      }
    }
  }
}

/**
 * Text added in the working tree vs HEAD (staged + unstaged). Untracked new files = full content.
 * Returns "" when git is unavailable or the file has no detectable diff — skip handleException check.
 */
function getGitAddedText(repoRoot, file) {
  const full = path.resolve(repoRoot, file);
  let diff = "";
  try {
    diff = execSync(`git diff -U0 HEAD -- ${file}`, {
      cwd: repoRoot,
      encoding: "utf8",
      stdio: ["pipe", "pipe", "pipe"],
    }).trim();
  } catch {
    /* not a git repo or git missing */
  }

  if (diff) {
    return diff
      .split("\n")
      .filter((line) => line.startsWith("+") && !line.startsWith("+++"))
      .map((line) => line.slice(1))
      .join("\n");
  }

  try {
    const status = execSync(`git status --porcelain -- ${file}`, {
      cwd: repoRoot,
      encoding: "utf8",
      stdio: ["pipe", "pipe", "pipe"],
    }).trim();
    if (status.startsWith("??") && fs.existsSync(full)) {
      return fs.readFileSync(full, "utf8");
    }
  } catch {
    /* ignore */
  }

  return "";
}

/** New agent code: try + _axios API + catch, but catch does not call handleException. */
function newCodeHasApiTryCatchWithoutHandleException(addedText) {
  if (!addedText.trim()) return false;
  const hasTryWithApi =
    /\btry\s*\{[\s\S]*?(_axios\.|await\s+_axios\b)/m.test(addedText) ||
    (/\btry\s*\{/.test(addedText) && /\b_axios\.(get|post|put|patch|delete)\b/.test(addedText));
  const hasCatch = /\bcatch\s*\(/.test(addedText);
  const hasHandleException = /\bhandleException\s*\(/.test(addedText);
  return hasTryWithApi && hasCatch && !hasHandleException;
}

function validatePerFileGuards(handoff, errors) {
  let axiosHelperPath = "kit-profile/paths/axiosHelper";
  try {
    axiosHelperPath = loadConsumerProfile(ROOT).paths?.axiosHelper || axiosHelperPath;
  } catch {
    /* profile optional for guardrails in kit-only checkout */
  }

  for (const file of handoff.files_to_modify || []) {
    const fullModPath = path.resolve(ROOT, file);
    if (!fs.existsSync(fullModPath)) continue;
    const content = fs.readFileSync(fullModPath, "utf8");

    if (file.includes("Actions.js") && file !== axiosHelperPath) {
      if (/import\s+(?:[\w{},\s]+from\s+)?['"]axios['"]/.test(content)) {
        addErr(
          errors,
          `Raw axios import detected in action file ${file}. Must use _axios from ${axiosHelperPath}`
        );
      }
    }

    // handleException: only on NEW code with try + _axios API + catch (not legacy catches in touched files)
    if (handoff.stage_id === "implementer") {
      const addedText = getGitAddedText(ROOT, file);
      if (addedText && newCodeHasApiTryCatchWithoutHandleException(addedText)) {
        addErr(
          errors,
          `New try/catch around _axios in ${file} must call handleException in the catch block (added lines only)`
        );
      }
    }

    if (/import\s+(?:[\w{},\s]+from\s+)?['"]react-router-dom['"]/.test(content)) {
      if (/\b(Routes|useNavigate|createBrowserRouter)\b/.test(content)) {
        addErr(errors, `react-router-dom v6 APIs (Routes, useNavigate, createBrowserRouter) detected in ${file}`);
      }
    }
  }
}

function writeConsistencyTelemetry(handoff, filePath, errors, historyCount) {
  try {
    fs.mkdirSync(HANDOFFS_DIR, { recursive: true });
    const entry = {
      ts: new Date().toISOString(),
      handoff_path: path.relative(ROOT, path.resolve(filePath)),
      task_id: handoff.task_id,
      stage_id: handoff.stage_id,
      status: errors.length ? "fail" : "pass",
      error_count: errors.length,
      errors: errors.slice(0, 20),
      history_count: historyCount,
      evidence_count: Array.isArray(handoff.evidence_refs) ? handoff.evidence_refs.length : 0,
    };
    fs.appendFileSync(CONSISTENCY_LOG, `${JSON.stringify(entry)}\n`, "utf8");
  } catch (e) {
    console.error(`[WARN] Failed to write consistency telemetry: ${e.message}`);
  }
}

function main() {
  const args = process.argv.slice(2);
  const filePath = args.find((a) => !a.startsWith("--"));
  if (!filePath) {
    console.error("Usage: node validate-handoff.js <path/to/handoff.json>");
    process.exit(1);
  }

  const fullPath = path.resolve(ROOT, filePath);
  if (!fs.existsSync(fullPath)) {
    console.error(`[ERROR] Handoff file not found: ${filePath}`);
    process.exit(1);
  }

  const errors = [];
  let raw = "";
  let handoff = null;
  let schema = null;

  try {
    raw = fs.readFileSync(fullPath, "utf8");
  } catch (e) {
    console.error(`[ERROR] Failed to read ${filePath}: ${e.message}`);
    process.exit(1);
  }

  for (const pat of SECRET_PATTERNS) {
    if (pat.re.test(raw)) addErr(errors, `Secret pattern detected: ${pat.name}`);
  }

  try {
    handoff = JSON.parse(raw);
  } catch (e) {
    addErr(errors, `Invalid JSON in ${filePath}: ${e.message}`);
  }

  try {
    schema = JSON.parse(fs.readFileSync(SCHEMA_PATH, "utf8"));
  } catch (e) {
    addErr(errors, `Missing/invalid schema at ${SCHEMA_PATH}: ${e.message}`);
  }

  let history = [];
  if (handoff && schema) {
    validateBySchemaShape(handoff, schema, errors);
    history = getTaskHistory(handoff.task_id, fullPath);
    validateDriftAndPrecedence(handoff, history, errors);
    validatePerFileGuards(handoff, errors);
    writeConsistencyTelemetry(handoff, fullPath, errors, history.length);
  }

  if (errors.length) {
    for (const e of errors) console.error(`[ERROR] ${e}`);
    process.exit(1);
  }

  console.log(`[PASS] Handoff validation successful: ${filePath}`);
}

main();
