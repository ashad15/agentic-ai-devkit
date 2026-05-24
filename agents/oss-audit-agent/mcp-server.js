import { readKitVersion } from "../lib/kit-version.js";
import { mcpTextResult, runMinimalMcpServer } from "../lib/minimal-mcp.js";

import { runOssAudit, runOssRemediate } from "./audit.js";

const SERVER_NAME = "oss-audit-agent";
const SERVER_VERSION = readKitVersion();

/** @type {Array<{ name: string, description: string, inputSchema: Record<string, unknown> }>} */
const TOOLS = [
  {
    name: "run_oss_audit",
    description:
      "Runs yarn audit and summarizes vulnerabilities in the current workspace.",
    inputSchema: { type: "object", properties: {} },
  },
  {
    name: "remediate_oss_vulnerabilities",
    description:
      "Scans for vulnerabilities, applies yarn upgrades and resolutions to fix them, then runs a final audit to verify whether all issues are resolved. Set dry_run=true to preview fixes without modifying the project.",
    inputSchema: {
      type: "object",
      properties: {
        dry_run: {
          type: "boolean",
          description: "Preview fixes without modifying the project.",
        },
      },
    },
  },
];

/**
 * @param {string} name
 * @param {Record<string, unknown>} args
 */
async function callTool(name, args = {}) {
  switch (name) {
    case "run_oss_audit":
      return mcpTextResult(runOssAudit());
    case "remediate_oss_vulnerabilities":
      return mcpTextResult(
        runOssRemediate(undefined, { dryRun: Boolean(args.dry_run) }),
      );
    default:
      throw new Error(`Unknown tool: ${name}`);
  }
}

export async function runServer() {
  await runMinimalMcpServer({
    name: SERVER_NAME,
    version: SERVER_VERSION,
    tools: TOOLS,
    callTool,
  });
}
