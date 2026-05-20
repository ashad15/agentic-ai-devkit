#!/usr/bin/env node
"use strict";

/**
 * `yarn graphify` entrypoint.
 *
 * Pipeline: extract -> build (dedupe + write JSONL + index.json) -> validate.
 * Code-only extraction. `yarn graphify:enrich` is a stub until read-only MCP enrichment is wired (see `tools/graphify/enrich.js`).
 *
 * Flags:
 *   --no-validate   Skip schema validation at the end (CI may run it separately).
 *   --silent        Suppress the summary table.
 */

const path = require("path");
const { performance } = require("perf_hooks");

const { extractAll } = require("./extract");
const { buildGraph } = require("./build");

async function run() {
  const argv = process.argv.slice(2);
  const skipValidate = argv.includes("--no-validate");
  const silent = argv.includes("--silent");

  const t0 = performance.now();
  if (!silent) console.log("graphify: extracting ...");
  const extracted = extractAll();

  if (!silent) console.log("graphify: building ...");
  const { nodes, edges, index } = await buildGraph(extracted);

  const t1 = performance.now();
  if (!silent) {
    const ms = Math.round(t1 - t0);
    console.log(`graphify: wrote docs/graph/ — ${nodes.length} nodes, ${edges.length} edges in ${ms}ms`);
    console.log("graphify: nodes by kind");
    for (const [k, v] of Object.entries(index.stats.nodesByKind).sort()) {
      console.log(`  ${k.padEnd(18)} ${v}`);
    }
    console.log("graphify: edges by kind");
    for (const [k, v] of Object.entries(index.stats.edgesByKind).sort()) {
      console.log(`  ${k.padEnd(18)} ${v}`);
    }
  }

  if (!skipValidate) {
    if (!silent) console.log("graphify: validating ...");
    require(path.join(__dirname, "validate.js")).main();
  }
}

run().catch((err) => {
  console.error("graphify: FAILED", err && err.stack ? err.stack : err);
  process.exit(1);
});
