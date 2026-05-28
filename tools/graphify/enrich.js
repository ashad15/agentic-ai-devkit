#!/usr/bin/env node
"use strict";

/**
 * graphify:enrich — placeholder for cross-platform enrichment.
 *
 * Planned MCP enrichment will wire this script to read-only MCP servers (Atlassian Rovo, Notion, Figma Dev Mode, Google Sheets,
 * Datadog, Bitbucket Cloud) and emit additional external-artifact nodes
 * (`jira_issue`, `notion_page`, `figma_frame`, `sentry_issue`,
 * `datadog_monitor`, `bitbucket_pr`) plus edges like `tracked_by`,
 * `references_design`, `documented_by`, `monitored_by`, `proposed_by`,
 * `links_to`.
 *
 * Until MCP credentials are wired into this repo, this script intentionally
 * does nothing — running it is safe and idempotent. Code-only `yarn graphify`
 * runs are sufficient for the planner / impact / redux-flow / api-callers
 * queries; only `design-of` and `owners-of` rely on enrichment, and both
 * currently return an explanatory empty result with a `note` field.
 *
 * To implement enrichment in future:
 *   1. Add an MCP config to `.cursor/mcp.json` (read-only servers only).
 *   2. Drive it via the Cursor command `/from-jira <ISSUE-KEY>` etc., which
 *      should invoke this script and feed it the resolved Jira/Notion/Figma
 *      payloads through stdin or a JSON file.
 *   3. Purify and redact every payload before writing — the graph body must
 *      never contain raw ticket descriptions, PII, or secrets.
 *   4. Append nodes/edges to docs/graph/nodes.jsonl + edges.jsonl and re-run
 *      `node tools/graphify/validate.js`.
 *
 * For now: prints what it would do and exits 0.
 */

const fs = require("fs");
const path = require("path");

const { GRAPH_DIR } = require("./lib");

function main() {
  const indexPath = path.join(GRAPH_DIR, "index.json");
  if (!fs.existsSync(indexPath)) {
    console.error(
      "graphify:enrich — docs/graph/index.json missing. Run `yarn graphify` first."
    );
    process.exit(2);
  }
  const idx = JSON.parse(fs.readFileSync(indexPath, "utf8"));
  console.log(
    [
      "graphify:enrich — NO-OP (MCP enrichment not yet wired).",
      `  current graph: ${idx.stats.nodes} nodes, ${idx.stats.edges} edges.`,
      "  planned external nodes: jira_issue, notion_page, figma_frame, sentry_issue, datadog_monitor, bitbucket_pr.",
      "  planned external edges: tracked_by, references_design, documented_by, monitored_by, proposed_by, links_to.",
      "  see tools/graphify/enrich.js header comment for the wiring plan.",
    ].join("\n")
  );
}

if (require.main === module) main();

module.exports = { main };
