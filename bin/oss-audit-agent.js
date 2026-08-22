#!/usr/bin/env node
/**
 * OSS Audit Agent CLI — yarn audit scan, remediate, and MCP server.
 */

import { main } from "../agents/oss-audit-agent/cli.js";

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
