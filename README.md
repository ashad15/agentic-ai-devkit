# agentic-kit

Portable **Cursor agent workflow** for infeedo-style apps: `.cursor` (agents, commands, skills, rules), `docs/workflow`, **`tools/graphify`** + committed **`docs/graph/`** (schemas, `index.json`, `graphInfo.md`), `tools/intake`, `tools/agent-guardrails`.

Install copies `tools/graphify` and `docs/graph/` into the **consumer repo root** (same layout as a first-party app), so `lib.js` resolves `ROOT` to that app. After install, run **`yarn graphify`** once to regenerate `docs/graph/` for that repo’s `src/` (JSONL bodies stay gitignored per your consumer `.gitignore`).

## Const + AGENTS (A3)

- **`const/kit-const.json`** — canonical **paths** and **stackSummary** lines.
- **`AGENTS.md`** in the **kit** is the template: install **copies** it into the consumer root, then replaces the block between `<!-- AGENTIC_KIT_PATHS_BEGIN -->` / `<!-- AGENTIC_KIT_PATHS_END -->` using `kit-const.json` (so every consumer matches the kit’s guidelines + refreshed Kit section).
- Other `.md` files defer to **`AGENTS.md`** for stack/paths; do not duplicate stack lists.

## Install into a consumer repo

From the consumer repository root (after `git submodule add … ./agentic-kit` or with a sibling checkout):

```bash
# Default: kit at ./agentic-kit
node ./agentic-kit/scripts/install.mjs .

# Or sibling folder before submodule exists:
AGENTIC_KIT_ROOT=/path/to/agentic-kit node /path/to/agentic-kit/scripts/install.mjs /path/to/consumer
```

This copies kit trees into the consumer (`.cursor`, `docs/workflow`, `docs/graph`, `tools/intake`, `tools/agent-guardrails`, `tools/graphify`), merges **`scripts/package-merge.json`** into `package.json` (graphify + guardrails scripts only — **not** `agentic-kit:install`), removes a legacy **`agentic-kit:install`** script if present, **overwrites `AGENTS.md`** from the kit then refreshes the Kit block, ensures `docs/workflow/handoffs/.gitkeep`, and runs **`yarn graphify`** (or `node tools/graphify/index.js`) so `docs/graph/` matches that consumer’s `src/`.

## Global CLI (`agentic-kit`)

Version is **`package.json` → `version`** (semver). Bump it when you cut a release; tag the same commit in git if you install via `git+ssh` with a tag.

### Install globally

From a clone of this repo:

```bash
cd /path/to/agentic-kit
npm install -g .
```

Or from Bitbucket (replace workspace and tag/branch):

```bash
npm install -g git+ssh://git@bitbucket.org:YOUR_WORKSPACE/agentic-kit.git#master
```

Update after pulling new kit commits:

```bash
cd /path/to/agentic-kit && git pull && npm install -g .
```

### Integrate into any consumer repo

```bash
cd /path/to/your-consumer-app
agentic-kit install
```

Optional explicit root:

```bash
agentic-kit install /path/to/your-consumer-app
```

This sets **`AGENTIC_KIT_ROOT`** to the globally installed package directory and runs **`scripts/install.mjs`** (same behavior as the submodule flow).

```bash
agentic-kit --version
agentic-kit --help
```

## Publish (Bitbucket)

```bash
cd /path/to/agentic-kit
git init
git add -A
git commit -m "Initial agentic-kit"
git remote add origin git@bitbucket.org:YOUR_ORG/agentic-kit.git
git push -u origin master
```

Then in **your consumer app** (e.g. admin-panel-v2):

```bash
git submodule add git@bitbucket.org:YOUR_ORG/agentic-kit.git agentic-kit
node ./agentic-kit/scripts/install.mjs .
```

`install.mjs` copies kit assets (including **`AGENTS.md`**) into the consumer repo and runs a **graph build** at the end (`yarn graphify`), so `docs/graph/` matches that app’s `src/` (schemas ship with the kit; JSONL bodies stay gitignored per consumer `.gitignore`). Use the **`agentic-kit`** global CLI instead if you are not using a submodule.
