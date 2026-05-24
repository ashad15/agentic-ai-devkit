import readline from "node:readline";

/** @type {readonly string[]} */
const PROTOCOL_VERSIONS = [
  "2025-11-25",
  "2025-06-18",
  "2025-03-26",
  "2024-11-05",
  "2024-10-07",
];

/**
 * @param {Record<string, unknown>} data
 */
export function mcpTextResult(data) {
  return {
    content: [{ type: "text", text: JSON.stringify(data, null, 2) }],
  };
}

/**
 * @param {Record<string, unknown>} message
 */
function send(message) {
  process.stdout.write(`${JSON.stringify(message)}\n`);
}

/**
 * @param {string | number} id
 * @param {unknown} result
 */
function rpcResult(id, result) {
  send({ jsonrpc: "2.0", id, result });
}

/**
 * @param {string | number} id
 * @param {number} code
 * @param {string} message
 */
function rpcError(id, code, message) {
  send({ jsonrpc: "2.0", id, error: { code, message } });
}

/**
 * Minimal MCP stdio server: newline-delimited JSON-RPC 2.0 (tools only).
 *
 * @param {{
 *   name: string,
 *   version: string,
 *   tools: Array<{ name: string, description: string, inputSchema: Record<string, unknown> }>,
 *   callTool: (name: string, args: Record<string, unknown>) => Promise<unknown> | unknown,
 * }} options
 */
export async function runMinimalMcpServer({ name, version, tools, callTool }) {
  let ready = false;

  const rl = readline.createInterface({
    input: process.stdin,
    crlfDelay: Infinity,
  });

  for await (const line of rl) {
    if (!line.trim()) continue;

    /** @type {Record<string, unknown>} */
    let msg;
    try {
      msg = JSON.parse(line);
    } catch {
      continue;
    }

    const method = typeof msg.method === "string" ? msg.method : "";
    const hasId = msg.id !== undefined && msg.id !== null;

    if (method === "notifications/initialized") {
      ready = true;
      continue;
    }

    if (!hasId) continue;

    const id = /** @type {string | number} */ (msg.id);

    try {
      if (method === "initialize") {
        const requested =
          typeof msg.params === "object" &&
          msg.params !== null &&
          "protocolVersion" in msg.params &&
          typeof msg.params.protocolVersion === "string"
            ? msg.params.protocolVersion
            : "2024-11-05";
        const protocolVersion = PROTOCOL_VERSIONS.includes(requested)
          ? requested
          : PROTOCOL_VERSIONS[0];

        rpcResult(id, {
          protocolVersion,
          capabilities: { tools: {} },
          serverInfo: { name, version },
        });
        ready = true;
        continue;
      }

      if (!ready) {
        rpcError(id, -32002, "Server not initialized");
        continue;
      }

      if (method === "ping") {
        rpcResult(id, {});
        continue;
      }

      if (method === "tools/list") {
        rpcResult(id, { tools });
        continue;
      }

      if (method === "tools/call") {
        const params =
          typeof msg.params === "object" && msg.params !== null ? msg.params : {};
        const toolName = typeof params.name === "string" ? params.name : "";
        const args =
          typeof params.arguments === "object" && params.arguments !== null
            ? /** @type {Record<string, unknown>} */ (params.arguments)
            : {};

        if (!toolName) {
          rpcError(id, -32602, "Missing tool name");
          continue;
        }

        try {
          rpcResult(id, await callTool(toolName, args));
        } catch (err) {
          rpcResult(id, {
            content: [
              {
                type: "text",
                text: err instanceof Error ? err.message : String(err),
              },
            ],
            isError: true,
          });
        }
        continue;
      }

      rpcError(id, -32601, `Method not found: ${method}`);
    } catch (err) {
      rpcError(id, -32603, err instanceof Error ? err.message : String(err));
    }
  }
}
