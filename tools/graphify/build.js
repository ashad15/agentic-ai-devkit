"use strict";

const fs = require("fs");
const path = require("path");
const crypto = require("crypto");

const { GRAPH_DIR, ensureDir, NODE_KIND } = require("./lib");

const SCHEMA_VERSION = "1.0.0";

function dedupeNodes(nodes) {
  const byId = new Map();
  for (const n of nodes) {
    if (!n || !n.id) continue;
    const existing = byId.get(n.id);
    if (!existing) {
      byId.set(n.id, n);
      continue;
    }
    // Merge: prefer non-null `file`/`feature`; merge attrs shallow.
    const merged = { ...existing };
    if (!merged.file && n.file) merged.file = n.file;
    if (!merged.feature && n.feature) merged.feature = n.feature;
    merged.attrs = { ...(existing.attrs || {}), ...(n.attrs || {}) };
    byId.set(n.id, merged);
  }
  return [...byId.values()].sort((a, b) => a.id.localeCompare(b.id));
}

function dedupeEdges(edges) {
  const byId = new Map();
  for (const e of edges) {
    if (!e || !e.id) continue;
    const existing = byId.get(e.id);
    if (!existing) {
      byId.set(e.id, e);
      continue;
    }
    existing.attrs = { ...(existing.attrs || {}), ...(e.attrs || {}) };
  }
  return [...byId.values()].sort((a, b) => a.id.localeCompare(b.id));
}

function writeJsonl(absFile, items) {
  const stream = fs.createWriteStream(absFile);
  for (const item of items) {
    stream.write(JSON.stringify(item));
    stream.write("\n");
  }
  return new Promise((resolve, reject) => {
    stream.end((err) => (err ? reject(err) : resolve()));
  });
}

function featureSubgraphHashes(nodes, edges) {
  const byFeature = new Map();
  for (const n of nodes) {
    if (!n.feature) continue;
    if (!byFeature.has(n.feature)) byFeature.set(n.feature, { nodes: [], edges: [] });
    byFeature.get(n.feature).nodes.push(n.id);
  }
  // Edges that touch a feature node go to its bucket (best-effort).
  const nodeFeature = new Map(nodes.map((n) => [n.id, n.feature]));
  for (const e of edges) {
    const fFrom = nodeFeature.get(e.from);
    const fTo = nodeFeature.get(e.to);
    for (const f of new Set([fFrom, fTo].filter(Boolean))) {
      if (!byFeature.has(f)) byFeature.set(f, { nodes: [], edges: [] });
      byFeature.get(f).edges.push(e.id);
    }
  }
  const out = {};
  for (const [feature, payload] of byFeature.entries()) {
    payload.nodes.sort();
    payload.edges.sort();
    const h = crypto.createHash("sha1");
    h.update(JSON.stringify(payload));
    out[feature] = {
      nodeCount: payload.nodes.length,
      edgeCount: payload.edges.length,
      hash: h.digest("hex").slice(0, 12),
    };
  }
  return out;
}

function nodeCountsByKind(nodes) {
  const out = {};
  for (const n of nodes) out[n.kind] = (out[n.kind] || 0) + 1;
  return out;
}

function edgeCountsByKind(edges) {
  const out = {};
  for (const e of edges) out[e.kind] = (out[e.kind] || 0) + 1;
  return out;
}

function pruneDanglingEdges(nodes, edges) {
  const nodeIds = new Set(nodes.map((n) => n.id));
  const kept = [];
  const droppedByKind = {};
  for (const e of edges) {
    if (nodeIds.has(e.from) && nodeIds.has(e.to)) {
      kept.push(e);
    } else {
      droppedByKind[e.kind] = (droppedByKind[e.kind] || 0) + 1;
    }
  }
  return { kept, dropped: droppedByKind };
}

async function buildGraph({ nodes, edges, stats }) {
  ensureDir(GRAPH_DIR);
  const finalNodes = dedupeNodes(nodes);
  const dedupedEdges = dedupeEdges(edges);
  const { kept: finalEdges, dropped } = pruneDanglingEdges(finalNodes, dedupedEdges);
  const droppedTotal = Object.values(dropped).reduce((s, n) => s + n, 0);
  if (droppedTotal > 0) {
    console.log(
      `graphify: pruned ${droppedTotal} dangling edges (dynamic dispatches / unresolved re-exports): ${JSON.stringify(dropped)}`
    );
  }

  await writeJsonl(path.join(GRAPH_DIR, "nodes.jsonl"), finalNodes);
  await writeJsonl(path.join(GRAPH_DIR, "edges.jsonl"), finalEdges);

  const index = {
    schema_version: SCHEMA_VERSION,
    generated_at: new Date().toISOString(),
    stats: {
      sourceFiles: stats.sourceFiles,
      parsedFiles: stats.parsedFiles,
      nodes: finalNodes.length,
      edges: finalEdges.length,
      droppedDanglingEdges: droppedTotal,
      nodesByKind: nodeCountsByKind(finalNodes),
      edgesByKind: edgeCountsByKind(finalEdges),
    },
    features: featureSubgraphHashes(finalNodes, finalEdges),
  };

  fs.writeFileSync(
    path.join(GRAPH_DIR, "index.json"),
    JSON.stringify(index, null, 2) + "\n"
  );

  return { nodes: finalNodes, edges: finalEdges, index };
}

module.exports = { buildGraph, SCHEMA_VERSION };
