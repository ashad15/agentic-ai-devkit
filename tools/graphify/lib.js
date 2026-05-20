"use strict";

const fs = require("fs");
const path = require("path");

const ROOT = path.resolve(__dirname, "..", "..");
const SRC = path.join(ROOT, "src");
const GRAPH_DIR = path.join(ROOT, "docs", "graph");
const SCHEMA_DIR = path.join(GRAPH_DIR, "schema");
const JS_EXTS = [".js", ".jsx", ".ts", ".tsx"];
const JS_EXTS_SET = new Set(JS_EXTS);
const INDEX_BASENAMES = ["index.js", "index.jsx", "index.ts", "index.tsx"];

function toRel(absPath) {
  return path.relative(ROOT, absPath).split(path.sep).join("/");
}

function fromRel(relPath) {
  return path.join(ROOT, ...relPath.split("/"));
}

function ensureDir(dir) {
  if (!fs.existsSync(dir)) fs.mkdirSync(dir, { recursive: true });
}

function listSourceFiles(baseDir) {
  const out = [];
  if (!fs.existsSync(baseDir)) return out;
  const stack = [baseDir];
  while (stack.length) {
    const current = stack.pop();
    let entries;
    try {
      entries = fs.readdirSync(current, { withFileTypes: true });
    } catch {
      continue;
    }
    for (const entry of entries) {
      const full = path.join(current, entry.name);
      if (entry.isDirectory()) {
        if (entry.name === "node_modules" || entry.name === ".git") continue;
        stack.push(full);
      } else if (JS_EXTS_SET.has(path.extname(entry.name))) {
        out.push(full);
      }
    }
  }
  return out.sort();
}

function parseCode(code) {
  const parser = require("@babel/parser");
  try {
    return parser.parse(code, {
      sourceType: "unambiguous",
      allowReturnOutsideFunction: true,
      errorRecovery: true,
      plugins: [
        "jsx",
        "typescript",
        "classProperties",
        "decorators-legacy",
        "optionalChaining",
        "nullishCoalescingOperator",
        "dynamicImport",
        "objectRestSpread",
        "exportDefaultFrom",
        "exportNamespaceFrom",
      ],
    });
  } catch {
    return null;
  }
}

function getTraverse() {
  return require("@babel/traverse").default;
}

function isComponentLike(name) {
  return typeof name === "string" && /^[A-Z]/.test(name);
}

function isHookLike(name) {
  return typeof name === "string" && /^use[A-Z0-9]/.test(name);
}

function getNodeText(code, node) {
  if (!node || typeof node.start !== "number" || typeof node.end !== "number") return "";
  return code.slice(node.start, node.end);
}

function resolveFeatureKey(relFile) {
  const parts = relFile.split("/");
  if (parts[0] === "src" && parts[1] === "components" && parts.length > 2) return parts[2];
  if (
    parts[0] === "src" &&
    parts[1] === "reusable-snippets" &&
    parts[2] === "src" &&
    parts[3] === "components" &&
    parts.length > 4
  ) {
    return `rs-${parts[4]}`;
  }
  if (parts[0] === "src" && parts[1] === "actions") return "_actions";
  if (parts[0] === "src" && parts[1] === "reducers") return "_reducers";
  if (parts[0] === "src" && parts[1] === "helper") return "_helpers";
  if (parts[0] === "src" && parts[1] === "hooks") return "_hooks";
  if (parts[0] === "src" && parts[1] === "constants") return "_constants";
  if (parts[0] === "src" && parts[1] === "reusable-snippets" && parts[2] === "src") {
    if (parts[3] === "helpers") return "_rs-helpers";
    if (parts[3] === "actions") return "_rs-actions";
    if (parts[3] === "reducers") return "_rs-reducers";
  }
  return "_other";
}

/**
 * Resolve a relative import specifier from `fromRelFile` to a repo-relative file path.
 * Returns null when the spec is a bare module ("react", "design-system", ...) or unresolvable.
 */
function resolveImport(fromRelFile, spec) {
  if (!spec || typeof spec !== "string") return null;
  if (!spec.startsWith(".") && !spec.startsWith("/")) return null;
  const fromAbsDir = path.dirname(fromRel(fromRelFile));
  const baseAbs = path.resolve(fromAbsDir, spec);
  const candidates = [];
  const ext = path.extname(baseAbs);
  if (ext && JS_EXTS_SET.has(ext)) {
    candidates.push(baseAbs);
  } else {
    for (const e of JS_EXTS) candidates.push(baseAbs + e);
    for (const idx of INDEX_BASENAMES) candidates.push(path.join(baseAbs, idx));
  }
  for (const c of candidates) {
    if (fs.existsSync(c) && fs.statSync(c).isFile()) {
      return toRel(c);
    }
  }
  return null;
}

const NODE_KIND = {
  FILE: "file",
  FEATURE: "feature",
  COMPONENT: "component",
  HOOK: "hook",
  FUNCTION: "function",
  REDUCER: "reducer",
  ACTION_TYPE: "action_type",
  ACTION_CREATOR: "action_creator",
  SELECTOR: "selector",
  ROUTE: "route",
  API_ENDPOINT: "api_endpoint",
};

const EDGE_KIND = {
  IMPORTS: "imports",
  CALLS: "calls",
  RENDERS: "renders",
  DISPATCHES: "dispatches",
  SUBSCRIBES_TO: "subscribes_to",
  READS_FROM: "reads_from",
  WRITES_TO: "writes_to",
  DEFINED_IN: "defined_in",
  ROUTES_TO: "routes_to",
  CALLS_ENDPOINT: "calls_endpoint",
  CONTAINS: "contains",
};

function nodeId(kind, identifier) {
  return `${kind}:${identifier}`;
}

function edgeId(kind, from, to, disambiguator) {
  const base = `${kind}|${from}|${to}`;
  return disambiguator ? `${base}#${disambiguator}` : base;
}

function fileNodeId(relFile) {
  return nodeId(NODE_KIND.FILE, relFile);
}

function componentNodeId(name, relFile) {
  return nodeId(NODE_KIND.COMPONENT, `${name}@${relFile}`);
}

function hookNodeId(name, relFile) {
  return nodeId(NODE_KIND.HOOK, `${name}@${relFile}`);
}

function functionNodeId(name, relFile) {
  return nodeId(NODE_KIND.FUNCTION, `${name}@${relFile}`);
}

function actionTypeNodeId(name) {
  return nodeId(NODE_KIND.ACTION_TYPE, name);
}

function actionCreatorNodeId(name, relFile) {
  return nodeId(NODE_KIND.ACTION_CREATOR, `${name}@${relFile}`);
}

function reducerNodeId(reducerKey) {
  return nodeId(NODE_KIND.REDUCER, reducerKey);
}

function selectorNodeId(statePath) {
  return nodeId(NODE_KIND.SELECTOR, statePath);
}

function routeNodeId(routePath) {
  return nodeId(NODE_KIND.ROUTE, routePath);
}

function endpointNodeId(method, urlPath) {
  return nodeId(NODE_KIND.API_ENDPOINT, `${method.toUpperCase()} ${urlPath}`);
}

function featureNodeId(featureKey) {
  return nodeId(NODE_KIND.FEATURE, featureKey);
}

module.exports = {
  ROOT,
  SRC,
  GRAPH_DIR,
  SCHEMA_DIR,
  JS_EXTS,
  toRel,
  fromRel,
  ensureDir,
  listSourceFiles,
  parseCode,
  getTraverse,
  isComponentLike,
  isHookLike,
  getNodeText,
  resolveFeatureKey,
  resolveImport,
  NODE_KIND,
  EDGE_KIND,
  nodeId,
  edgeId,
  fileNodeId,
  componentNodeId,
  hookNodeId,
  functionNodeId,
  actionTypeNodeId,
  actionCreatorNodeId,
  reducerNodeId,
  selectorNodeId,
  routeNodeId,
  endpointNodeId,
  featureNodeId,
};
