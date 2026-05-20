#!/usr/bin/env node
"use strict";

/**
 * Lightweight schema validator for docs/graph/{nodes,edges}.jsonl.
 * Implements only the subset of JSON Schema we use in our schemas:
 *   - type (string|object|array|null), with array forms ([..., "null"])
 *   - required: [...]
 *   - additionalProperties: false
 *   - enum
 *   - properties: { name: subschema }
 * Exits with code 1 on any violation.
 */

const fs = require("fs");
const path = require("path");

const { GRAPH_DIR, SCHEMA_DIR } = require("./lib");

const NODES_FILE = path.join(GRAPH_DIR, "nodes.jsonl");
const EDGES_FILE = path.join(GRAPH_DIR, "edges.jsonl");

function loadSchema(name) {
  return JSON.parse(fs.readFileSync(path.join(SCHEMA_DIR, name), "utf8"));
}

function typeOf(v) {
  if (v === null) return "null";
  if (Array.isArray(v)) return "array";
  return typeof v;
}

function typeAllowed(value, schemaType) {
  if (!schemaType) return true;
  const allowed = Array.isArray(schemaType) ? schemaType : [schemaType];
  return allowed.includes(typeOf(value));
}

function validateAgainst(schema, value, where, errors) {
  if (!typeAllowed(value, schema.type)) {
    errors.push(`${where}: expected ${JSON.stringify(schema.type)}, got ${typeOf(value)}`);
    return;
  }
  if (schema.enum && !schema.enum.includes(value)) {
    errors.push(`${where}: value ${JSON.stringify(value)} not in enum ${JSON.stringify(schema.enum)}`);
  }
  if (schema.type === "object" || (Array.isArray(schema.type) && schema.type.includes("object"))) {
    if (value && typeOf(value) === "object") {
      const props = schema.properties || {};
      const required = schema.required || [];
      for (const r of required) {
        if (!(r in value)) errors.push(`${where}: missing required property "${r}"`);
      }
      for (const [k, v] of Object.entries(value)) {
        if (props[k]) {
          validateAgainst(props[k], v, `${where}.${k}`, errors);
        } else if (schema.additionalProperties === false) {
          errors.push(`${where}: unknown property "${k}"`);
        }
      }
    }
  }
}

function readJsonl(absFile) {
  if (!fs.existsSync(absFile)) return [];
  const text = fs.readFileSync(absFile, "utf8");
  const out = [];
  let lineNo = 0;
  for (const line of text.split("\n")) {
    lineNo++;
    const trimmed = line.trim();
    if (!trimmed) continue;
    try {
      out.push({ lineNo, value: JSON.parse(trimmed) });
    } catch (e) {
      out.push({ lineNo, value: null, parseError: e.message });
    }
  }
  return out;
}

function main() {
  const nodeSchema = loadSchema("node.schema.json");
  const edgeSchema = loadSchema("edge.schema.json");

  const errors = [];
  const nodes = readJsonl(NODES_FILE);
  const edges = readJsonl(EDGES_FILE);

  if (!nodes.length) errors.push(`nodes.jsonl is empty or missing at ${NODES_FILE}`);
  if (!edges.length) errors.push(`edges.jsonl is empty or missing at ${EDGES_FILE}`);

  const nodeIds = new Set();
  for (const { lineNo, value, parseError } of nodes) {
    const where = `nodes.jsonl:${lineNo}`;
    if (parseError) {
      errors.push(`${where}: JSON parse error: ${parseError}`);
      continue;
    }
    validateAgainst(nodeSchema, value, where, errors);
    if (value && value.id) {
      if (nodeIds.has(value.id)) errors.push(`${where}: duplicate node id "${value.id}"`);
      nodeIds.add(value.id);
    }
  }

  for (const { lineNo, value, parseError } of edges) {
    const where = `edges.jsonl:${lineNo}`;
    if (parseError) {
      errors.push(`${where}: JSON parse error: ${parseError}`);
      continue;
    }
    validateAgainst(edgeSchema, value, where, errors);
    if (value && value.from && !nodeIds.has(value.from)) {
      errors.push(`${where}: edge "from" references unknown node "${value.from}"`);
    }
    if (value && value.to && !nodeIds.has(value.to)) {
      errors.push(`${where}: edge "to" references unknown node "${value.to}"`);
    }
  }

  if (errors.length) {
    console.error(`graphify:validate FAILED (${errors.length} errors)`);
    for (const e of errors.slice(0, 50)) console.error(`  ${e}`);
    if (errors.length > 50) console.error(`  ... and ${errors.length - 50} more.`);
    process.exit(1);
  }
  console.log(`graphify:validate OK — ${nodes.length} nodes, ${edges.length} edges.`);
}

if (require.main === module) main();

module.exports = { main };
