#!/usr/bin/env node
/**
 * PR Review Agent CLI — diff context, policy scans, and MCP server.
 */

import { main } from "../agents/pr-review-agent/cli.js";

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
