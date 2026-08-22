# ai-devkit

> **A deterministic, production-grade Agentic AI Harness & Multi-Agent Orchestration Framework for Cursor.**

`ai-devkit` transforms Cursor from a simple conversational assistant into a rigorous, multi-agent software engineering system. It introduces **deterministic JSON Schema guardrails**, **AST code knowledge graphs (`graphify`)**, **multi-surface MCP integrations** (Figma, Jira, Notion, Sheets), **zero-dependency stdio MCP servers** for PR reviews and security audits, and **parallel agent execution pipelines**.

---

## 🏗️ Architecture Overview

```mermaid
flowchart TD
    subgraph Intake ["1. Multi-Surface Context Intake"]
        Figma["Figma Spec Loader (Deep Frames)"]
        Jira["Jira Loader (Purified Issues)"]
        Notion["Notion Contract Loader"]
        Sheets["Google Sheets (Section-First Parser)"]
    end

    subgraph ContextEngine ["2. Graph-First Context & Bundles"]
        Graphify["tools/graphify (AST -> 17 Node Kinds)"]
        BlastRadius["Static Blast Radius & Impact Query"]
        ContextBundle["tools/context (Context Bundles & Manifests)"]
    end

    subgraph Pipeline ["3. Staged Multi-Agent Pipeline (/t)"]
        Planner["Stage 1: Planner (.plan.md)"] --> Gate1{"Stage 1.5: Human Review"}
        Gate1 -->|Approved| Parallel["Stage 2: Parallel Execution"]
        Parallel --> Implementer["Implementer (Code Generation)"]
        Parallel --> TestCaseWriter["TestCaseWriter (Test Matrix)"]
        Implementer --> Validator["Stage 3: Static Code Validator"]
        TestCaseWriter --> Validator
        Validator --> Reviewer["Stage 4: Reviewer"]
        Reviewer --> SheetWB{"Stage 5: Human-Gated Sheet Writeback"}
    end

    subgraph Guardrails ["4. Runtime Guardrails & Memory"]
        HandoffCheck["JSON Schema Handoff Validator"]
        ConsistencyLog["Consistency & Drift Telemetry"]
        Learnings["Continuous Learnings Memory Store"]
    end

    Intake --> ContextEngine
    ContextEngine --> Pipeline
    Pipeline --- Guardrails
```

---

## ⚡ Key Capabilities

- **Deterministic Agent Guardrails**: Enforces formal JSON Schema contracts on all inter-agent handoffs. Halts execution immediately if an agent hallucinates, skips steps, or acts without graph evidence.
- **AST Code Knowledge Graph (`graphify`)**: Extracts and indexes codebases into 17 node types and 17 edge types. Agents query static blast radius (`yarn graphify:query impact <node>`) and trace Redux/API flows before planning.
- **Parallel Agent Execution & Unbiased Validation**: In Stage 2 of `/t`, the `Implementer` and `TestCaseWriter` execute concurrently against the plan contract. The `Validator` verifies code statically against generated test matrices to eliminate confirmation bias.
- **Zero-Dependency Stdio MCP Servers**: Includes lightweight, pure Node.js stdio JSON-RPC MCP servers for automated PR reviews (`pr-review-agent`) and dependency vulnerability remediation (`oss-audit-agent`).
- **Section-First Multi-Surface Intake**: Purifies raw product specifications from Figma, Jira, Notion, and Google Sheets into minimal structured artifacts, drastically reducing token consumption.
- **Resumable Context Bundles**: Tracks session manifests under `docs/context/<id>/`, enabling seamless multi-stage handoffs and session resumption via `/from-context <id>`.

---

## 🧠 Agentic AI & LLM Architecture Matrix

| AI / Agentic Concept | Role & Purpose | How It Is Implemented in `ai-devkit` | Core Files & Subsystems |
| :--- | :--- | :--- | :--- |
| **Multi-Agent Orchestration** | Coordinates specialized agents with distinct responsibilities rather than relying on a single monolithic prompt. | Staged pipeline (`CONTEXT` $\rightarrow$ `PLANNER` $\rightarrow$ `IMPLEMENTER` + `TESTCASEWRITER` $\rightarrow$ `VALIDATOR` $\rightarrow$ `REVIEWER`). | [`.cursor/commands/t.md`](.cursor/commands/t.md)<br>[`.cursor/agents/`](.cursor/agents/) |
| **Parallel Agent Execution** | Prevents developer confirmation bias by running code implementation and test specification concurrently. | Stage 2 of `/t` runs `implementer` and `testCaseWriter` independently against the approved `.plan.md`. | [`.cursor/agents/implementer.md`](.cursor/agents/implementer.md)<br>[`.cursor/agents/testCaseWriter.md`](.cursor/agents/testCaseWriter.md) |
| **Deterministic Guardrails** | Prevents agent drift, unauthorized file touching, and invalid stage transitions. | CLI script validates stage JSON handoffs against a formal JSON Schema; exits with non-zero status on violation. | [`tools/agent-guardrails/validate-handoff.js`](tools/agent-guardrails/validate-handoff.js)<br>[`docs/workflow/schemas/stage-handoff.schema.json`](docs/workflow/schemas/stage-handoff.schema.json) |
| **Model Context Protocol (MCP)** | Connects the LLM runtime to external SaaS databases and engineering tools. | Read/write MCP tool surfaces for Figma, Jira, Notion, and Google Sheets; allowlist security policies. | [`docs/workflow/intake/mcp-allowlist.md`](docs/workflow/intake/mcp-allowlist.md)<br>[`.cursor/skills/`](.cursor/skills/) |
| **Custom Stdio MCP Servers** | Custom JSON-RPC tool servers for security audits and automated pull request reviews. | Native Node.js stdio MCP servers (0 external npm runtime dependencies) registered in `~/.cursor/mcp.json`. | [`agents/oss-audit-agent/mcp-server.js`](agents/oss-audit-agent/mcp-server.js)<br>[`agents/pr-review-agent/mcp-server.js`](agents/pr-review-agent/mcp-server.js) |
| **AST & Code Knowledge Graph** | Indexes the codebase into typed symbols to calculate blast radius before coding. | AST extractor maps 17 node types and 17 edge types into `nodes.jsonl` / `edges.jsonl`; query CLI for subgraphs. | [`tools/graphify/extract.js`](tools/graphify/extract.js)<br>[`tools/graphify/query.js`](tools/graphify/query.js)<br>[`.cursor/rules/graph-first.mdc`](.cursor/rules/graph-first.mdc) |
| **Context Engineering & Bundles** | Prevents context window explosion and enables session resumption across turns. | Bundles intake JSON + `importantFiles.json` index per build under `docs/context/<id>/`. Resumable via `/from-context`. | [`tools/context/contextBundle.js`](tools/context/contextBundle.js)<br>[`.cursor/commands/from-context.md`](.cursor/commands/from-context.md) |
| **Human-in-the-Loop (HITL) Gating** | Enforces human verification before destructive or high-risk actions (coding, live sheet updates). | Stage 1.5 Gate (`plan-brief.md` signoff) and Stage 5 Sheet Writeback (`AskQuestion` verification). | [`.cursor/commands/t.md`](.cursor/commands/t.md) (STEP 1.5, STEP 5)<br>[`tools/agent-guardrails/open-plan-brief.js`](tools/agent-guardrails/open-plan-brief.js) |
| **LLM-as-a-Validator (Static QA)** | Verifies code correctness statically against generated test matrices without blind execution. | `Validator` inspects AST, routes, Redux reducers, and error handlers against `<task_id>-test-case.json`. | [`.cursor/agents/validator.md`](.cursor/agents/validator.md)<br>[`docs/workflow/test-cases/`](docs/workflow/test-cases/) |
| **Agent Memory & Continuous Learning** | Persists traps, antipatterns, and architectural rules discovered during agent runs. | Automated script appends dated learnings to kit-wide and repo-specific markdown memory stores. | [`scripts/update-learnings.mjs`](scripts/update-learnings.mjs)<br>[`.cursor/learnings/`](.cursor/learnings/) |
| **Section-First Intake Purification** | Purifies raw documentation into structured schema fixtures to reduce token cost. | Algorithms extract only task-relevant headings and acceptance matrices from Google Sheets and Jira. | [`tools/intake/sheetIntake.js`](tools/intake/sheetIntake.js)<br>[`tools/intake/intakePurify.js`](tools/intake/intakePurify.js) |
| **Dynamic Domain Adapters** | Decouples kit logic from specific app structures, allowing dynamic path resolution. | `kit-profile.json` dynamic mapping (`kit-profile/paths/*`) enables the kit to operate across different repos. | [`const/loadKitProfile.mjs`](const/loadKitProfile.mjs)<br>[`const/kit-const.json`](const/kit-const.json) |

---

## 🚀 Installation & Setup

### Prerequisites
- **Node.js**: >= 18.0.0
- **Cursor IDE**: Latest version

### 1. Install Globally (Recommended)

From a local clone:

```bash
cd ai-devkit
npm install -g .
```

Or directly via git:

```bash
npm install -g git+ssh://git@github.com:YOUR_USERNAME/ai-devkit.git#main
```

Verify installation:

```bash
ai-devkit --version
ai-devkit --help
```

---

### 2. Integrate into Any Consumer Repository

Run `ai-devkit install` from the root of any target application repository:

```bash
cd /path/to/your-app
ai-devkit install
```

**What `ai-devkit install` does:**
1. Syncs kit trees (`.cursor`, `docs/workflow`, `docs/graph`, `tools/intake`, `tools/agent-guardrails`, `tools/graphify`, `tools/kit`, `const`) into the consumer repo.
2. Merges scripts from `scripts/package-merge.json` into the consumer's `package.json`.
3. Prompts for or selects a repo profile and writes `.cursor/kit-profile.json`.
4. Executes initial code graph extraction (`yarn graphify`) to index `src/`.

#### Submodule Alternative

```bash
cd /path/to/your-app
git submodule add git@github.com:YOUR_USERNAME/ai-devkit.git ai-devkit
node ./ai-devkit/scripts/install.mjs .
```

---

### 3. Register Stdio MCP Servers in Cursor

Add the built-in MCP servers to your global **`~/.cursor/mcp.json`**:

```json
{
  "mcpServers": {
    "oss-audit-agent": {
      "command": "oss-audit-agent",
      "args": ["mcp"]
    },
    "pr-review-agent": {
      "command": "node",
      "args": [
        "/path/to/ai-devkit/bin/pr-review-agent.js",
        "mcp"
      ]
    }
  }
}
```

*See [docs/TEAM_SETUP.md](docs/TEAM_SETUP.md) and [docs/PR_REVIEW_SETUP.md](docs/PR_REVIEW_SETUP.md) for detailed tool options.*

---

## 🛠️ Usage & Commands

### End-to-End Task Execution (`/t`)

In Cursor Chat, run `/t` with your task requirements or URL links:

```text
/t Implement user profile settings modal https://www.figma.com/design/... https://your-org.atlassian.net/browse/PROJ-123
```

The orchestrated pipeline executes:
1. **Context Loading**: Fetches Figma design frames, Jira tickets, and queries the code graph (`graphify`).
2. **Planning**: Generates `docs/workflow/plans/<task_id>.plan.md` and opens `.plan-brief.md`.
3. **Human Gate**: Halts and prompts with interactive `AskQuestion` (**Implement** / **Update Plan** / **Cancel**).
4. **Parallel Execution**: Concurrently implements code changes and generates the test matrix.
5. **Static Validation**: Statically inspects code against test cases.
6. **Code Review**: Performs final sanity checks and diff inspection.

### Dedicated Intake Commands

| Command | Purpose |
| :--- | :--- |
| `/from-jira <url-or-key>` | Deep fetch and purify Jira issue context into planner artifacts |
| `/from-figma <url>` | Deep extract Figma design specs, components, and layout tokens |
| `/from-sheet <url>` | Section-first Google Sheets acceptance matrix extractor |
| `/from-notion <url>` | Contract and product requirements doc extractor |
| `/from-context <id>` | Resume an existing session from `docs/context/<id>` |
| `/refine-ticket` | Interactive prompt refiner for incoming engineering tasks |

### CLI Tools

```bash
# Security audit and automated package resolution
oss-audit-agent scan --path /path/to/app
oss-audit-agent audit --path /path/to/app

# Pull request review and diff policy scan
node ./bin/pr-review-agent.js scan -p /path/to/app -f markdown

# Query the AST code graph
node ./tools/graphify/query.js impact src/components/UserProfile.js
node ./tools/graphify/query.js subgraph userProfile
node ./tools/graphify/query.js redux-flow
```

---

## 📁 Repository Structure

```text
ai-devkit/
├── .cursor/
│   ├── agents/          # Specialized agent prompts (planner, implementer, validator, reviewer)
│   ├── commands/        # Slash command orchestrators (/t, /from-jira, /from-figma, etc.)
│   ├── rules/           # Strict development rules (graph-first, conventions, context-bundle)
│   └── skills/          # MCP loader skills (figma, jira, notion, google sheets)
├── agents/
│   ├── oss-audit-agent/ # Yarn security audit CLI and stdio MCP server
│   └── pr-review-agent/ # Pull request reviewer CLI and stdio MCP server
├── bin/                 # Executable binaries (ai-devkit, oss-audit-agent, pr-review-agent)
├── const/               # Kit profiles, learnings configs, and path mappings
├── docs/
│   ├── graph/           # Code graph schemas and index contracts
│   └── workflow/        # Schemas, handoff templates, and plan specifications
├── scripts/             # Installers, package mergers, and learning sync scripts
└── tools/
    ├── agent-guardrails/# Schema validation and consistency reporting tools
    ├── context/         # Context bundle managers and handoff sync utilities
    ├── graphify/        # AST extraction, graph indexing, and query engine
    └── intake/          # Deep intake purifiers and Google Sheets bidirectional sync
```

---

## 📄 License

This project is licensed under the [MIT License](LICENSE).
