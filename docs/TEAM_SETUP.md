# OSS Audit Agent — Team Setup

Node.js [MCP](https://modelcontextprotocol.io/) server and CLI for Yarn security audits (`yarn audit --json`), upgrades, and `package.json` resolutions.

| Piece | Description |
|-------|-------------|
| **Server name** | `oss-audit-agent` |
| **CLI** | `oss-audit-agent` (after `npm install` in this repo or globally) |
| **Primary MCP tool** | `run_oss_audit` — audit summary for the **open workspace** cwd |
| **Remediation tool** | `remediate_oss_vulnerabilities` — scan → fix → verify (`dry_run` optional) |

---

## Prerequisites

| Tool | Version | Why |
|------|---------|-----|
| **Node.js** | 18+ | Runs the MCP server and CLI |
| **Cursor** | Recent desktop build | MCP client |
| **Yarn** | As your projects use | Required in target repos when auditing |

---

## Step 1 — Clone and install

```bash
git clone <YOUR_ORG_OR_URL>/agentic-kit.git
cd agentic-kit
# optional: npm install -g .   # link oss-audit-agent onto PATH
```

The agent has **no runtime npm dependencies** — MCP is a ~150-line stdio JSON-RPC server in `agents/oss-audit-agent/mcp-server.js`.

Verify the CLI:

```bash
node ./bin/oss-audit-agent.js --help
# or after npm install -g .
oss-audit-agent --help
```

---

## Step 2 — CLI usage

Run from any Yarn project (pass `--path` or run inside the repo):

```bash
# Scan → fix → verify (default)
oss-audit-agent --path /path/to/frontend-app
oss-audit-agent audit --path /path/to/frontend-app

# Preview fixes
oss-audit-agent audit --path /path/to/frontend-app --dry-run

# Scan only
oss-audit-agent scan --path /path/to/frontend-app

# JSON output
oss-audit-agent audit --path /path/to/app --format json

# MCP server (stdio)
oss-audit-agent mcp
```

| Command | Exit `0` | Exit `1` |
|---------|----------|----------|
| `audit` (or no subcommand) | All issues resolved after remediation | Issues remain or remediation failed |
| `scan` | No vulnerabilities | Issues found or audit failed |

From this repo without a global install:

```bash
npm run oss-audit-agent -- scan --path /path/to/your-yarn-app
```

---

## Step 3 — Register MCP in Cursor

Edit **`~/.cursor/mcp.json`** (global, recommended). Replace the path with where you cloned this repo:

```json
{
  "mcpServers": {
    "oss-audit-agent": {
      "command": "node",
      "args": [
        "/Users/YOUR_USERNAME/Documents/Code/ai-devkit/bin/oss-audit-agent.js",
        "mcp"
      ]
    }
  }
}
```

Or use the globally linked binary after `npm install -g .`:

```json
{
  "mcpServers": {
    "oss-audit-agent": {
      "command": "oss-audit-agent",
      "args": ["mcp"]
    }
  }
}
```

1. Save `mcp.json`
2. **Restart Cursor**, or reload MCP in **Settings → MCP**
3. Confirm **`oss-audit-agent`** is enabled and lists tools **`run_oss_audit`** and **`remediate_oss_vulnerabilities`**

---

## Step 4 — Use in other repositories

You do **not** copy agent code into consumer repos. With global MCP config:

1. Open a **Yarn** project in Cursor
2. Ask Agent to use **`run_oss_audit`** or **`remediate_oss_vulnerabilities`**

The audit runs in the **open workspace root** (where `package.json` lives), not inside `agentic-kit`.

Example prompts:

- “Use the `run_oss_audit` tool and summarize critical vulnerabilities.”
- “Run `remediate_oss_vulnerabilities` with dry_run true and show planned upgrades.”

---

## Step 5 — Verify end-to-end

1. Open a Yarn-based repo in Cursor
2. Confirm `yarn audit` works in a terminal at the project root
3. **Settings → MCP** → `oss-audit-agent` → tools listed
4. In Agent, invoke `run_oss_audit` and inspect the JSON summary

---

## Layout

```text
agentic-kit/
├── agents/oss-audit-agent/
│   ├── audit.js        # yarn audit, upgrades, resolutions
│   ├── cli.js          # audit | scan | mcp
│   └── mcp-server.js   # MCP stdio server
├── bin/oss-audit-agent.js
└── docs/TEAM_SETUP.md
```

---

## Troubleshooting

### MCP server does not start

- Check **Cursor → Settings → MCP** logs for `oss-audit-agent`
- Run manually: `node /path/to/agentic-kit/bin/oss-audit-agent.js mcp` (should idle on stdin — that is normal)
- Ensure Node 18+ is available; the MCP server has **no npm dependencies** (minimal stdio JSON-RPC)

### `run_oss_audit` returns “No package.json”

- The server cwd must be the **consumer app root**, not the kit repo. Open the target app as the Cursor workspace.

### `yarn audit` fails

- Install Yarn and dependencies in the target project first (`yarn install`).
