oundations: schemas and shared utilities (steps 1–2)
Step 1 — docs/graph/schema/node.schema.json and docs/graph/schema/edge.schema.json (committed)

These are the contract for everything graphify produces. The node schema requires id, kind, label and accepts an enum of 17 kinds (11 code: file, feature, component, hook, function, reducer, action_type, action_creator, selector, route, api_endpoint; 6 artifact: jira_issue, notion_page, figma_frame, sentry_issue, datadog_monitor, bitbucket_pr). It allows optional feature, file, attrs, fetched_at, and forbids unknown top-level properties (additionalProperties: false). The edge schema requires id, kind, from, to, and locks kind to 17 verbs split into code-only and artifact-only buckets. These two files are committed (small) so any reviewer can read the contract without rebuilding.

Step 2 — tools/graphify/lib.js

Shared utilities so the rest of the pipeline stays small. The interesting pieces:

listSourceFiles(baseDir) — depth-first walker over src/, skipping node_modules and .git, returning every .js/.jsx/.ts/.tsx sorted by path.
parseCode(code) — wraps @babel/parser with errorRecovery: true and every plugin the repo's files use (jsx, typescript, classProperties, decorators-legacy, optionalChaining, nullishCoalescingOperator, dynamicImport, objectRestSpread, exportDefaultFrom, exportNamespaceFrom).
resolveImport(fromRelFile, spec) — turns './Foo' into src/.../Foo.jsx by trying every JS extension and index.* fallback, scoped to relative paths only (bare modules like react return null).
resolveFeatureKey(relFile) — the same bucketing logic the old generate-meta.js used (src/components/X/... -> X, RS variants get rs- prefix, src/actions/** -> _actions, etc.), so the new graph is feature-aligned with what people already understand.
ID factories: fileNodeId, componentNodeId, hookNodeId, functionNodeId, actionTypeNodeId, actionCreatorNodeId, reducerNodeId, selectorNodeId, routeNodeId, endpointNodeId, featureNodeId — all deterministic so reruns produce identical IDs.
edgeId(kind, from, to, disambiguator) — produces stable, sortable IDs like imports|file:src/App.js|file:src/components/Init.js.
NODE_KIND and EDGE_KIND constants — single source of truth for kind strings used both by the extractor and by the query CLI, so a typo can't slip through.
The brain: extraction (step 3)
Step 3 — tools/graphify/extract.js

This is by far the biggest file (~800 lines) and the only place that touches AST. The public surface is one function extractAll() that returns { nodes, edges, stats }. It runs four collectors:

a) extractFile(absFile) — the per-file pass. For every source file it:

Emits a file:<rel> node and a feature:<key> node, plus a contains edge from feature to file (this is how subgraph <feature> works later).
Tracks every ImportDeclaration into a local localImports table (local -> { source, imported, kind, resolved }) so later steps know what <PulseWrapper /> actually refers to. When the import resolves to a real file, it emits an imports edge file -> file.
Recognizes component/hook/function definitions in three places: FunctionDeclaration, VariableDeclarator with arrow/function-expression/lazy() init, and ClassDeclaration. Capitalization rules pick which kind to emit (PascalCase -> component, useX -> hook, otherwise function).
Resolves const X = lazy(() => import('./foo')) by descending into the lazy callback (both arrow-with-block and arrow-with-expression forms) and emits an imports edge with attrs.lazy=true to the dynamically loaded file. This was the bug fix that made impact work on real React.lazy code.
On every JSX <Comp />, if Comp is an imported component, emits a renders edge file -> file with attrs.component.
On every _axios.<method>(<url>) call, emits an api_endpoint:<METHOD> <url> node and a calls_endpoint edge from the file. Dynamic URLs are recorded as <dynamic> rather than dropped, so coverage stats remain honest.
On every useSelector(state => state.x.y) and connect((state) => ...), regex-extracts state.x.y paths, emits selector:state.x.y nodes, reads_from edges from the file, and subscribes_to edges from selector to reducer:x (assuming x is a top-level reducer key).
On every dispatch(creator(...)), if creator is an imported name we resolved earlier, emits a dispatches edge to action_creator:creator@<resolvedFile>. On dispatch({ type: NAME, ... }), emits dispatches to action_type:NAME — but only when NAME is an UPPER_SNAKE_CASE identifier, not a destructured local type. That's the second bug fix.
On connect(mapState, mapDispatch), walks both arguments: the mapState lambda for selector references, the mapDispatch object for action-creator keys.
For files under /actions/, makes one extra top-of-program walk to emit action_creator nodes for every exported function declaration, arrow/function-expression const, and export const X = YRS; re-export (this last form is common in this repo and was missing in v1 of the extractor).
b) extractActionTypes() — parses src/actions/Types.js and src/reusable-snippets/src/actions/Types.js, emitting one action_type:NAME node for every export const NAME = .... This produced 488 action_type nodes.

c) extractReducers() — parses src/reducers/index.js, finds the combineReducers({ ... }) call, walks the object expression keys, and for each key: ReducerImport emits a reducer:key node and a defined_in edge to the file that hosts the imported reducer. Produced 47 reducer nodes.

d) extractRoutes() — parses src/App.js, captures the regular import table and the lazy(() => import('...')) declarations into the same local-imports table, then walks every <Route> / <ProtectedRoute> opening element. From each it pulls path, component, and key props, emits a route:<path> node (feature = the key attribute when present, e.g. pulsev2), and a routes_to edge to the resolved component-file. Produced 50 route nodes and 53 routes_to edges.

Persistence: build + validate (steps 4–5)
Step 4 — tools/graphify/build.js

Three responsibilities:

Dedupe nodes by ID, merging file/feature (non-null wins) and shallow-merging attrs. This collapses cases where two extractors visited the same node (e.g., a reducer node touched by both the per-file walk and extractReducers()).
Dedupe and prune edges. First merge edges with identical IDs (combining attrs), then drop any edge whose from or to references a node not in the final node set. The pruned count is logged by kind so you can spot extractor regressions. On the real repo this catches ~7 inherently dynamic dispatches per build.
Write artifacts. Streams nodes.jsonl and edges.jsonl, then writes index.json with: schema_version, generated_at, stats (sourceFiles, parsedFiles, nodes, edges, droppedDanglingEdges, nodesByKind, edgesByKind), and per-feature subgraph hashes computed by SHA-1 over sorted lists of node/edge IDs in each feature bucket. The hashes let CI cheaply detect "feature X structurally changed" between commits.
Step 5 — tools/graphify/validate.js

A self-contained JSON-Schema validator that implements only the subset we use (type, enum, required, additionalProperties: false, nested properties). It does two things at once:

Schema-validates every node and every edge against the committed schemas.
Enforces referential integrity — every edge's from and to must exist as a node ID. Duplicate node IDs are also flagged.
On error, it caps the report at the first 50 violations and exits 1. On success it prints graphify:validate OK — N nodes, M edges. and exits 0. No ajv dependency, no package.json change beyond a script entry.

The agent surface: query + index (steps 6–7); enrich is a stub until MCP is wired (step 7b)
Step 6 — tools/graphify/query.js

The read-only API for both agents and humans. It loads nodes.jsonl and edges.jsonl once, builds three indices (byId, out, incoming), then dispatches to one of 11 subcommands:

list-kinds — counts of nodes and edges by kind. Sanity check after a build.
find <substring> — case-insensitive scan over id + label. The discovery starting point.
show <node_id> — full node plus every incoming and outgoing edge. The "what touches this?" answer.
impact <node_id> [depth=3] — BFS over reverse edges restricted to a "structural impact" set (imports, renders, calls, subscribes_to, dispatches, calls_endpoint, routes_to). Returns dependents annotated with their distance, sorted by depth. This is the "blast radius before I refactor" answer.
trace-dispatch <ACTION_TYPE | creator> — finds either an action_type node and its incoming dispatches, or every action_creator matching the label across files plus their dispatchers. Solves "who dispatches this?" without grep.
redux-flow <reducerKey> — finds the reducer, walks incoming subscribes_to edges to find selectors, then walks selectors' incoming reads_from edges to find the consuming files. End-to-end "who is downstream of this slice?".
api-callers <METHOD> <path> — looks up the exact endpoint node, falls back to a loose substring match if not found, returns the calling files.
route <pathPrefix> — finds routes whose path starts with the prefix and the resolved component-file each goes to. Solves "what page is this URL?".
subgraph <feature> — every node whose feature matches plus every edge touching such a node. Gives an agent the entire feature surface in one shot.
design-of <component> and owners-of <file> — stubs that return [] plus a note that **enrichment is not yet wired** (no Jira/Figma nodes in the graph until `yarn graphify:enrich` is implemented). Use intake commands + MCP context meanwhile.
The evidence trick. Every query, on success, prints a query_id: q:<name>(<args>)@<sha1[:8]> line to stderr. JSON results go to stdout. That separation lets agents pipe the data into JSON-parsing code while still capturing the stable, replayable query_id from stderr to drop into evidence_refs. The hash makes the ID unique even if two queries share a name and look-alike args.

Step 7 — tools/graphify/enrich.js

**Stub:** prints graph stats and exits 0. Full merge of Jira/Figma/Notion artifacts into `docs/graph/` is **not yet wired**; see `tools/graphify/enrich.js`. `yarn graphify` remains the writer of code-derived graph JSONL.

Step 8 — tools/graphify/index.js

The yarn graphify entrypoint. Tiny: extractAll() -> buildGraph() -> validate.main(). It prints a summary table (nodes by kind, edges by kind, elapsed ms) and supports --no-validate for CI splits and --silent for scripted runs. Any failure surfaces with a full stack trace and exit code 1.

Wiring into the dev workflow (steps 9–10)
Step 9 — package.json scripts

Added four scripts: graphify, graphify:query, graphify:validate, graphify:enrich. All four call node ./tools/graphify/<file>.js with the same module resolution rules as generate-meta.js had, so no new top-level deps are required (@babel/parser and @babel/traverse are already resolvable transitively, as verified by node -e "require('@babel/parser')").

Step 10 — .gitignore

The schemas (docs/graph/schema/) and the small index.json are committed so reviewers can see the contract and the cache-busting metadata without rebuilding. The heavy bodies (nodes.jsonl ~4 MB, edges.jsonl ~5 MB) are gitignored.

Real run + bug fixing (step 11)
Step 11 — Live build with two iteration cycles

The first run produced 14,710 nodes / 15,852 edges but the validator caught 36 referential errors. Three categories:

~10 errors: edges referencing action_type:type — the dispatched object was using { type, payload } shorthand, where type was a destructured local, not an action constant. Fixed by (prop.shorthand === false) && /^[A-Z][A-Z0-9_]+$/.test(typeName).
~20 errors: edges referencing action_creator:getConfigUfFilter@... and friends. Inspection showed export const getConfigUfFilter = getConfigUfFilterRS; — a re-export of an imported identifier, not an arrow. Fixed by accepting init.type === "Identifier" in the action-creator scan, with an attrs.reExportOf tag.
The remaining handful — genuinely dynamic dispatches with non-constant action types. The architectural fix was to prune dangling edges at build time rather than try to make extraction omniscient.
Second run after fixes: validator green, but impact file:src/components/pulsev2/PulseWrapper.jsx returned []. That uncovered the third bug: per-file extraction was recognizing const X = lazy(...) as a definition, but not following the inner () => import('./foo') to emit an imports edge. Patched to walk both arrow-with-block ({ return import('./foo'); }) and arrow-with-expression forms, registering the result in the same localImports table so subsequent JSX usage emits proper renders edges too.

Third run: 16,716 nodes / 15,733 edges in ~5s, 7 pruned (legitimate dynamic dispatches), validator green, impact PulseWrapper.jsx traces correctly to ModuleWrapper.js -> App.js -> 10 routes, redux-flow pulsev2 finds the reducer file plus 5 selectors plus 6 subscriber files.

Agent-facing wiring (steps 12–16)
Step 12 — .cursor/skills/graph-query/SKILL.md

Front-matter description is what Cursor uses to pick when to surface the skill. Body is a full agent-facing reference: when to use, quick-start examples, the 11-subcommand reference table, node/edge kind glossary, the evidence requirement with a concrete JSON example, freshness rules, "when to fall back" list (the three runtime patterns the graph cannot see), four day-to-day recipes (refactor, blast-radius, redux-touch, feature-overview), and a maintenance pointer.

Step 13 — .cursor/rules/graph-first.mdc

Always-on rule (alwaysApply: true) scoped to src/**/*.{js,jsx,ts,tsx}. Tells the agent that for every structural question the first action is yarn graphify:query …, not Grep or Read. Includes the question-to-query mapping table, the freshness gate (24h), the evidence requirement, and the drift policy ("if the graph disagrees with the source, the bug is in tools/graphify/extract.js — fix it, don't paper over with grep").

Step 14 — .cursor/rules/dashboard-conventions.mdc

Replaced the "Meta Reference" paragraph at the top with a "Graphify Reference" paragraph pointing at docs/graph/, the graphify and graphify:query scripts, the graph-query skill, the graph-first rule, and the evidence requirement. Today (after the deletion you just asked for) this paragraph is clean — no historical "legacy meta is deprecated" baggage.

Step 15 — AGENTS.md

The repo-wide GRAPHIFY USAGE section replaces what used to be the META USAGE section. Lists what docs/graph/ contains (index.json + schemas + JSONL bodies), the four yarn graphify* scripts, what to use the graph for (impact, dispatch tracing, redux flow, api callers, route -> component, feature subgraph, find/show), a pointer to the skill and the rule, and the "BUT" caveats (generated source, static-only). Today (after the deletion) it has no legacy meta language.

Step 16 — Verification

Ran yarn graphify end-to-end (extract -> build -> validate), confirmed the directory layout on disk, ran sample queries against real components (impact PulseWrapper.jsx, redux-flow pulsev2, route /dashboard/exit) and confirmed every one returned correct, useful answers in <2s.








_________________________________________________________________________________________________________

Think of graphify as "Google Maps for the codebase". The 16 steps are how I built that map, the search box on top of it, and how I rewired the team to use it.

Step 1 — Wrote the rulebook for what's allowed on the map
Decided what "places" (nodes) and "roads" (edges) can exist.
Places: file, component, hook, function, reducer, action type, action creator, selector, route, API endpoint, feature.
Roads: imports, renders, dispatches, subscribes_to, routes_to, calls_endpoint, etc.
Example: like deciding "a map can have houses, shops, schools — and roads, bridges, tunnels — and nothing else." Anything off-list gets rejected.
Step 2 — Wrote shared helper functions
Tools that everyone else reuses: a file walker, an AST parser wrapper, helpers that turn ./Foo into a real file path, and a feature-bucketer.
Example: like making one shared compass + ruler + magnifying glass that every later step uses instead of bringing its own.
Step 3 — Wrote the "scanner" that reads every JS/JSX file
Opens every file in src/, reads it, and records what it finds: components, hooks, functions, who imports whom, who renders whom, who dispatches what, which _axios.get() calls go where, etc.
Also has special readers for three big files: src/actions/Types.js (the action constants), src/reducers/index.js (the redux slices), and src/App.js (the routes).
Example: like walking through every house in a city and noting "this house is owned by Ali, it's connected to Bob's house by phone, and gets water from pipe #5."
Step 4 — Wrote the part that writes everything to disk
Takes everything the scanner found, removes duplicates, drops bad data (edges pointing to a place that doesn't exist), and saves three files: nodes.jsonl, edges.jsonl, index.json.
Example: like a census-taker who collects all the field notes, removes duplicate entries, and prints one neat city directory.
Step 5 — Wrote the "did we build it correctly?" checker
A small validator that opens those three files and asks: "does every node match the rulebook from Step 1? does every edge point to a real node?"
If anything is wrong, it lists the problems and exits with an error.
Example: like a city inspector who flips through the directory and flags "this road goes to a house that doesn't exist" or "this house is missing its address."
Step 6 — Built the search box (the query tool)
Gave you 11 commands you can run from the terminal to ask the map questions.
Examples:
yarn graphify:query find PulseWrapper -> "show me anything named PulseWrapper"
yarn graphify:query impact file:src/components/.../PulseWrapper.jsx -> "if I change this, what else breaks?"
yarn graphify:query redux-flow pulsev2 -> "what uses the pulsev2 redux slice?"
yarn graphify:query api-callers GET /dashboard/health -> "who calls this API?"
Every command also prints a query_id that you can paste into a PR as proof.
Step 7 — enrich.js is a stub status printer until MCP enrichment is wired
Graph enrichment into `docs/graph/` is planned; `yarn graphify:enrich` currently prints current node/edge counts and the wiring plan in `enrich.js`. Intake uses `tools/intake/intakePurify.js` outside the graph.
Example: like a "map legend slot reserved" — the street map works without it.
Step 8 — Wrote the one-button "build it all" script
This is what yarn graphify actually calls. It runs scanner -> writer -> checker in order.
Example: like a single button that says "rebuild the whole city directory" instead of running each step by hand.
Step 9 — Added shortcuts to package.json
So you don't type long node commands. You just run:
yarn graphify
yarn graphify:query ...
yarn graphify:validate
yarn graphify:enrich
Example: like adding speed-dial buttons on your phone.
Step 10 — Told git to ignore the huge data files
The two big .jsonl files (~9 MB combined) are generated every time, so they don't belong in git. The small summary (index.json) and the rulebook stay tracked.
Example: like saying "don't carry the whole filled-in map every time you commit, just carry the legend and the version number."
Step 11 — Ran it for real and fixed the bugs that showed up
First run found 36 problems. I fixed three real issues:
Code like dispatch({ type, payload }) was being misread as dispatching an action called type. Fixed by only counting UPPER_SNAKE_CASE names.
Re-exports like export const X = YRS; weren't being detected as action creators. Fixed by accepting that pattern.
React.lazy(() => import('./Foo')) wasn't being followed. Fixed by digging into the lazy() body to find the inner file path.
After fixes: 16,716 places + 15,733 roads built in ~5 seconds, validator green.
Example: like driving the new city map and finding "this road doesn't connect properly" — then going back and fixing the road, not just the map.
Step 12 — Wrote a how-to-use guide for the agents
A "skill" file that the AI agents (planner, implementer, reviewer) read when they need to use the map.
It tells them: "for questions like 'what depends on X?', run this command first, then cite the query_id as proof."
Example: like a tourist brochure at the entrance of the city map that says "for restaurants, use the food filter; for parking, use the parking filter."
Step 13 — Wrote a hard rule: "use the map first, then go look outside"
A rule file that's always on. Tells agents: for any structural question (who imports what, who dispatches what), they must ask the map first. Grep/file-read is only allowed after the map points them somewhere.
If they don't cite a query_id, their work gets rejected.
Example: like a workplace rule that says "before walking into the warehouse to find a box, check the inventory system first — and write the SKU on your search slip."
Step 14 — Updated the project's coding-conventions rule
The old "look at docs/meta/ for orientation" line got replaced with "look at docs/graph/ and use yarn graphify:query."
Example: like updating the company handbook so new employees are told about the new map, not the old one.
Step 15 — Updated AGENTS.md, the project-wide guide for AI agents
The "META USAGE" section got fully replaced by "GRAPHIFY USAGE."
Lists the scripts, what the map can answer, and what it can't (runtime/dynamic stuff still needs reading the code).
Example: like updating the lobby poster so everyone walking in sees the new instructions, not the old ones.
Step 16 — Final test drive
Ran yarn graphify from scratch, then ran three real queries to prove it works:
Impact on PulseWrapper.jsx -> correctly traced back through ModuleWrapper.js to App.js and 10 routes.
Redux flow for pulsev2 -> found the reducer file, 5 selectors, 6 subscribers.
Route /dashboard/exit -> correctly resolved to ModuleWrapper.js.
Example: like taking the finished map out for a spin: "show me how to get from the airport to the hospital" — and it gives you the right route.
