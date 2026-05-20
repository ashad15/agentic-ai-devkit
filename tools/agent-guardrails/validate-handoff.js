#!/usr/bin/env node

"use strict";

const fs = require("fs");
const path = require("path");

const ROOT = path.resolve(__dirname, "../..");
const SCHEMA_PATH = path.join(ROOT, "docs", "workflow", "stage-handoff.schema.json");

const QUERY_ID_RE = /^q:[a-z0-9:-]+\([^)]*\)@[a-f0-9]{8,}$/i;

const SECRET_PATTERNS = [
  { name: "stripe_live", re: /sk_live_[0-9a-zA-Z]{10,}/ },
  { name: "aws_access_key", re: /AKIA[0-9A-Z]{16}/ },
  { name: "github_pat", re: /ghp_[0-9a-zA-Z]{20,}/ },
  { name: "generic_secret", re: /secret[_-]?(key|token|id)?[='":\s]+[A-Za-z0-9\/+]{20,}/i }
];

function logError(msg) {
  console.error(`[ERROR] ${msg}`);
}

/** Graph is optional: either skip with a reason, or cite a graph query in evidence. */
function hasGraphOrSkipEvidence(h) {
  if (typeof h.graphify_skip_reason === "string" && h.graphify_skip_reason.trim().length > 0) {
    return true;
  }
  for (const ev of h.evidence_refs) {
    if (ev.kind === "graph_query") return true;
    const r = ev.ref || "";
    const gq = ev.graph_query_id || "";
    if (QUERY_ID_RE.test(r) || QUERY_ID_RE.test(gq)) return true;
  }
  return false;
}

function main() {
  const args = process.argv.slice(2);
  const filePath = args.find(a => !a.startsWith("--"));

  if (!filePath) {
    console.error("Usage: node validate-handoff.js <path/to/handoff.json>");
    process.exit(1);
  }

  const fullPath = path.resolve(ROOT, filePath);
  if (!fs.existsSync(fullPath)) {
    logError(`Handoff file not found: ${filePath}`);
    process.exit(1);
  }

  let raw;
  try {
    raw = fs.readFileSync(fullPath, "utf8");
  } catch (e) {
    logError(`Failed to read ${filePath}: ${e.message}`);
    process.exit(1);
  }

  // 3. Secret scan
  for (const pat of SECRET_PATTERNS) {
    if (pat.re.test(raw)) {
      logError(`Secret pattern detected: ${pat.name}`);
      process.exit(1);
    }
  }

  let handoff;
  try {
    handoff = JSON.parse(raw);
  } catch (e) {
    logError(`Invalid JSON in ${filePath}: ${e.message}`);
    process.exit(1);
  }

  // 1. JSON shape checks
  let schemaRaw;
  try {
    schemaRaw = fs.readFileSync(SCHEMA_PATH, "utf8");
  } catch (e) {
    logError(`Missing schema file at ${SCHEMA_PATH}`);
    process.exit(1);
  }
  const schema = JSON.parse(schemaRaw);

  for (const req of schema.required) {
    if (!(req in handoff)) {
      logError(`Missing required field: ${req}`);
      process.exit(1);
    }
  }
  
  if (!Array.isArray(handoff.evidence_refs)) {
    logError(`evidence_refs must be an array`);
    process.exit(1);
  }
  
  for (const ev of handoff.evidence_refs) {
    if (!ev.kind || !ev.ref || !ev.captured_at) {
      logError(`evidence_refs item missing required fields (kind, ref, captured_at)`);
      process.exit(1);
    }
  }

  if (!hasGraphOrSkipEvidence(handoff)) {
    logError(
      'Evidence: set non-empty "graphify_skip_reason" (graph not needed for this handoff) OR cite graph work (kind "graph_query" and/or ref / graph_query_id matching q:...(...)@<hex>)'
    );
    process.exit(1);
  }

  // 4 & 5. Scope contract
  const scope = handoff.scope_contract || {};
  const isCodeStage = handoff.stage_id === "implementer" || handoff.stage_id === "testCaseWriter";
  
  if (Array.isArray(handoff.files_to_modify)) {
    for (const file of handoff.files_to_modify) {
      const isForbidden = (scope.forbidden_prefixes || []).some(prefix => file.startsWith(prefix));
      
      if (isCodeStage && isForbidden) {
        logError(`File modification forbidden by scope contract (forbidden_prefixes): ${file}`);
        process.exit(1);
      }
      
      if (scope.allowed_write_roots && scope.allowed_write_roots.length > 0) {
        const allowed = scope.allowed_write_roots.some(root => file.startsWith(root));
        if (!allowed) {
          logError(`File modification outside allowed_write_roots: ${file}`);
          process.exit(1);
        }
      }
    }
  }

  // 7. Per-file guards on modified paths only
  if (Array.isArray(handoff.files_to_modify)) {
    for (const file of handoff.files_to_modify) {
      const fullModPath = path.resolve(ROOT, file);
      if (!fs.existsSync(fullModPath)) continue;
      
      const content = fs.readFileSync(fullModPath, "utf8");
      
      if (file.includes("Actions.js") && !file.includes("src/helper/Axios.js")) {
        if (/import\s+(?:[\w{},\s]+from\s+)?['"]axios['"]/.test(content)) {
          logError(`Raw axios import detected in action file ${file}. Must use _axios from src/helper/Axios.js`);
          process.exit(1);
        }
      }
      
      if (/\bcatch\s*\(/.test(content)) {
        if (!/\bhandleException\s*\(/.test(content)) {
          logError(`catch block without handleException in ${file}`);
          process.exit(1);
        }
      }
      
      if (/import\s+(?:[\w{},\s]+from\s+)?['"]react-router-dom['"]/.test(content)) {
        if (/\b(Routes|useNavigate|createBrowserRouter)\b/.test(content)) {
          logError(`react-router-dom v6 APIs (Routes, useNavigate, createBrowserRouter) detected in ${file}`);
          process.exit(1);
        }
      }
    }
  }

  console.log(`[PASS] Handoff validation successful: ${filePath}`);
  process.exit(0);
}

main();
