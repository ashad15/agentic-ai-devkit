#!/usr/bin/env node
"use strict";

/**
 * graphify:query — read-only structural queries over docs/graph/.
 *
 * Subcommands:
 *   list-kinds                                 List node and edge kind counts.
 *   find <substring>                           Find nodes whose id or label contains substring.
 *   show <node_id>                             Show a single node and its direct edges.
 *   impact <node_id>                           Transitive reverse "imports/renders/calls" dependents.
 *   trace-dispatch <ACTION_TYPE | creator>     Find dispatchers + the type / creator.
 *   redux-flow <reducerKey>                    Selectors + files subscribing to the reducer.
 *   api-callers <method> <path>                Files calling _axios.<method>(path).
 *   subgraph <feature>                         Full feature node/edge dump.
 *   design-of <component>                      Stub — returns figma_frame links when enrichment is wired.
 *   owners-of <file>                           Stub — returns jira_issue/bitbucket_pr links when enrichment is wired.
 *   route <pathPrefix>                         Routes whose path starts with prefix + their target files.
 *
 * Output is JSON unless --pretty is passed (then human-readable).
 *
 * Every successful query prints a "query_id" line on stderr so agents can cite it in evidence.
 */

const fs = require("fs");
const path = require("path");
const crypto = require("crypto");

const { GRAPH_DIR } = require("./lib");

const NODES_FILE = path.join(GRAPH_DIR, "nodes.jsonl");
const EDGES_FILE = path.join(GRAPH_DIR, "edges.jsonl");

function loadGraph() {
  if (!fs.existsSync(NODES_FILE) || !fs.existsSync(EDGES_FILE)) {
    console.error("graphify:query — docs/graph/ missing. Run `yarn graphify` first.");
    process.exit(2);
  }
  const nodes = [];
  for (const line of fs.readFileSync(NODES_FILE, "utf8").split("\n")) {
    const t = line.trim();
    if (!t) continue;
    nodes.push(JSON.parse(t));
  }
  const edges = [];
  for (const line of fs.readFileSync(EDGES_FILE, "utf8").split("\n")) {
    const t = line.trim();
    if (!t) continue;
    edges.push(JSON.parse(t));
  }
  return { nodes, edges };
}

function makeQueryId(name, args) {
  const h = crypto
    .createHash("sha1")
    .update(`${name}|${args.join("|")}`)
    .digest("hex")
    .slice(0, 8);
  return `q:${name}(${args.join(",")})@${h}`;
}

function indexGraph({ nodes, edges }) {
  const byId = new Map();
  for (const n of nodes) byId.set(n.id, n);
  const out = new Map();
  const incoming = new Map();
  for (const e of edges) {
    if (!out.has(e.from)) out.set(e.from, []);
    out.get(e.from).push(e);
    if (!incoming.has(e.to)) incoming.set(e.to, []);
    incoming.get(e.to).push(e);
  }
  return { nodes, edges, byId, out, incoming };
}

function asJSON(value) {
  return JSON.stringify(value, null, 2);
}

function asPretty(value) {
  if (Array.isArray(value)) {
    return value.map((v) => (typeof v === "string" ? v : JSON.stringify(v))).join("\n");
  }
  if (typeof value === "string") return value;
  return JSON.stringify(value, null, 2);
}

function emit(value, opts) {
  const out = opts.pretty ? asPretty(value) : asJSON(value);
  console.log(out);
}

function cmdListKinds(g, _args, opts) {
  const nodeKinds = {};
  for (const n of g.nodes) nodeKinds[n.kind] = (nodeKinds[n.kind] || 0) + 1;
  const edgeKinds = {};
  for (const e of g.edges) edgeKinds[e.kind] = (edgeKinds[e.kind] || 0) + 1;
  emit({ nodes: nodeKinds, edges: edgeKinds }, opts);
}

function cmdFind(g, args, opts) {
  const [needle] = args;
  if (!needle) {
    console.error("usage: graphify:query find <substring>");
    process.exit(2);
  }
  const lower = needle.toLowerCase();
  const matches = g.nodes.filter(
    (n) =>
      n.id.toLowerCase().includes(lower) ||
      (n.label && n.label.toLowerCase().includes(lower))
  );
  emit(matches.map((n) => ({ id: n.id, kind: n.kind, label: n.label, file: n.file })), opts);
}

function cmdShow(g, args, opts) {
  const [id] = args;
  const n = g.byId.get(id);
  if (!n) {
    console.error(`graphify:query show — unknown node "${id}"`);
    process.exit(2);
  }
  const outE = g.out.get(id) || [];
  const inE = g.incoming.get(id) || [];
  emit(
    {
      node: n,
      outgoing: outE.map((e) => ({ kind: e.kind, to: e.to, attrs: e.attrs })),
      incoming: inE.map((e) => ({ kind: e.kind, from: e.from, attrs: e.attrs })),
    },
    opts
  );
}

const IMPACT_INCOMING_KINDS = new Set([
  "imports",
  "renders",
  "calls",
  "subscribes_to",
  "dispatches",
  "calls_endpoint",
  "routes_to",
]);

function cmdImpact(g, args, opts) {
  const [id, depthStr] = args;
  if (!id) {
    console.error("usage: graphify:query impact <node_id> [depth=3]");
    process.exit(2);
  }
  if (!g.byId.has(id)) {
    console.error(`graphify:query impact — unknown node "${id}"`);
    process.exit(2);
  }
  const maxDepth = parseInt(depthStr || "3", 10);
  const visited = new Map(); // id -> depth
  const frontier = [{ id, depth: 0 }];
  while (frontier.length) {
    const { id: cur, depth } = frontier.shift();
    if (visited.has(cur)) continue;
    visited.set(cur, depth);
    if (depth >= maxDepth) continue;
    const inE = g.incoming.get(cur) || [];
    for (const e of inE) {
      if (!IMPACT_INCOMING_KINDS.has(e.kind)) continue;
      if (!visited.has(e.from)) frontier.push({ id: e.from, depth: depth + 1 });
    }
  }
  const result = [...visited.entries()]
    .filter(([k]) => k !== id)
    .map(([k, d]) => ({ id: k, depth: d, kind: (g.byId.get(k) || {}).kind, label: (g.byId.get(k) || {}).label }))
    .sort((a, b) => a.depth - b.depth || a.id.localeCompare(b.id));
  emit({ target: id, depth: maxDepth, dependents: result }, opts);
}

function cmdTraceDispatch(g, args, opts) {
  const [needle] = args;
  if (!needle) {
    console.error("usage: graphify:query trace-dispatch <ACTION_TYPE | creator>");
    process.exit(2);
  }
  // Try action_type first, then action_creator.
  const typeNode = g.byId.get(`action_type:${needle}`);
  if (typeNode) {
    const dispatchers = (g.incoming.get(typeNode.id) || [])
      .filter((e) => e.kind === "dispatches")
      .map((e) => ({ from: e.from, attrs: e.attrs }));
    emit({ actionType: needle, dispatchers }, opts);
    return;
  }
  // Creator: list every action_creator node matching name across files.
  const creators = g.nodes.filter(
    (n) => n.kind === "action_creator" && n.label === needle
  );
  if (!creators.length) {
    console.error(`graphify:query trace-dispatch — no action_type or action_creator "${needle}" found`);
    process.exit(2);
  }
  const result = creators.map((c) => ({
    creator: c.id,
    file: c.file,
    dispatchers: (g.incoming.get(c.id) || [])
      .filter((e) => e.kind === "dispatches")
      .map((e) => ({ from: e.from, attrs: e.attrs })),
  }));
  emit({ creatorMatches: result }, opts);
}

function cmdReduxFlow(g, args, opts) {
  const [reducerKey] = args;
  if (!reducerKey) {
    console.error("usage: graphify:query redux-flow <reducerKey>");
    process.exit(2);
  }
  const rId = `reducer:${reducerKey}`;
  const rNode = g.byId.get(rId);
  if (!rNode) {
    console.error(`graphify:query redux-flow — unknown reducer key "${reducerKey}"`);
    process.exit(2);
  }
  const selectorEdges = (g.incoming.get(rId) || []).filter((e) => e.kind === "subscribes_to");
  const selectors = selectorEdges.map((e) => e.from);
  const subscribers = [];
  for (const selId of selectors) {
    const reads = (g.incoming.get(selId) || []).filter((e) => e.kind === "reads_from");
    for (const r of reads) subscribers.push({ selector: selId, file: r.from });
  }
  emit(
    {
      reducer: rNode,
      selectorCount: selectors.length,
      subscriberCount: subscribers.length,
      selectors,
      subscribers,
    },
    opts
  );
}

function cmdApiCallers(g, args, opts) {
  const [method, urlPath] = args;
  if (!method || !urlPath) {
    console.error("usage: graphify:query api-callers <GET|POST|...> <path>");
    process.exit(2);
  }
  const id = `api_endpoint:${method.toUpperCase()} ${urlPath}`;
  const node = g.byId.get(id);
  if (!node) {
    // Maybe loose-match
    const candidates = g.nodes.filter(
      (n) => n.kind === "api_endpoint" && n.label.includes(urlPath)
    );
    if (!candidates.length) {
      console.error(`graphify:query api-callers — no api_endpoint matching ${method} ${urlPath}`);
      process.exit(2);
    }
    const flat = [];
    for (const c of candidates) {
      const callers = (g.incoming.get(c.id) || []).filter((e) => e.kind === "calls_endpoint");
      flat.push({ endpoint: c.label, callers: callers.map((e) => e.from) });
    }
    emit({ looseMatches: flat }, opts);
    return;
  }
  const callers = (g.incoming.get(id) || [])
    .filter((e) => e.kind === "calls_endpoint")
    .map((e) => e.from);
  emit({ endpoint: node.label, callers }, opts);
}

function cmdSubgraph(g, args, opts) {
  const [feature] = args;
  if (!feature) {
    console.error("usage: graphify:query subgraph <feature>");
    process.exit(2);
  }
  const nodes = g.nodes.filter((n) => n.feature === feature);
  const ids = new Set(nodes.map((n) => n.id));
  const edges = g.edges.filter((e) => ids.has(e.from) || ids.has(e.to));
  emit({ feature, nodeCount: nodes.length, edgeCount: edges.length, nodes, edges }, opts);
}

function cmdDesignOf(_g, args, opts) {
  const [component] = args;
  if (!component) {
    console.error("usage: graphify:query design-of <component>");
    process.exit(2);
  }
  emit(
    {
      component,
      figma: [],
      note:
        "enrichment not yet wired — run `yarn graphify:enrich` once Figma/Notion MCP read-only access is configured. Until then this returns []",
    },
    opts
  );
}

function cmdOwnersOf(_g, args, opts) {
  const [file] = args;
  if (!file) {
    console.error("usage: graphify:query owners-of <relativeFilePath>");
    process.exit(2);
  }
  emit(
    {
      file,
      jira: [],
      bitbucket: [],
      note:
        "enrichment not yet wired — run `yarn graphify:enrich` once Jira/Bitbucket MCP read-only access is configured. Until then this returns []",
    },
    opts
  );
}

function cmdRoute(g, args, opts) {
  const [prefix] = args;
  if (!prefix) {
    console.error("usage: graphify:query route <pathPrefix>");
    process.exit(2);
  }
  const matches = g.nodes.filter((n) => n.kind === "route" && n.label.startsWith(prefix));
  const result = matches.map((r) => ({
    route: r.label,
    feature: r.feature,
    component: (r.attrs && r.attrs.component) || null,
    routesTo: (g.out.get(r.id) || [])
      .filter((e) => e.kind === "routes_to")
      .map((e) => e.to),
  }));
  emit(result, opts);
}

const COMMANDS = {
  "list-kinds": cmdListKinds,
  find: cmdFind,
  show: cmdShow,
  impact: cmdImpact,
  "trace-dispatch": cmdTraceDispatch,
  "redux-flow": cmdReduxFlow,
  "api-callers": cmdApiCallers,
  subgraph: cmdSubgraph,
  "design-of": cmdDesignOf,
  "owners-of": cmdOwnersOf,
  route: cmdRoute,
};

function main(argv) {
  const args = argv.slice(2);
  const pretty = args.includes("--pretty");
  const positional = args.filter((a) => !a.startsWith("--"));
  const [name, ...rest] = positional;
  if (!name || !COMMANDS[name]) {
    console.error(
      `graphify:query — usage:\n  ${Object.keys(COMMANDS)
        .map((k) => `yarn graphify:query ${k} ...`)
        .join("\n  ")}\n  add --pretty for newline-separated output`
    );
    process.exit(2);
  }
  const g = indexGraph(loadGraph());
  COMMANDS[name](g, rest, { pretty });
  console.error(`query_id: ${makeQueryId(name, rest)}`);
}

if (require.main === module) main(process.argv);

module.exports = { main };
