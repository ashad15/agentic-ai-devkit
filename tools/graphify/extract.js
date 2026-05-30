"use strict";

const fs = require("fs");
const path = require("path");

const {
  ROOT,
  SRC,
  toRel,
  fromRel,
  listSourceFiles,
  parseCode,
  getTraverse,
  isComponentLike,
  isHookLike,
  getNodeText,
  resolveFeatureKey,
  resolveImport,
  NODE_KIND,
  EDGE_KIND,
  fileNodeId,
  componentNodeId,
  hookNodeId,
  functionNodeId,
  actionTypeNodeId,
  actionCreatorNodeId,
  reducerNodeId,
  selectorNodeId,
  routeNodeId,
  endpointNodeId,
  featureNodeId,
  nodeId,
  edgeId,
} = require("./lib");
const {
  loadConsumerProfile,
  reusableActionTypesPath,
  isUnderActions,
} = require("../kit/loadConsumerProfile.cjs");

const kit = loadConsumerProfile(ROOT);
const REDUCERS_INDEX = kit.paths.reducersIndex;
const APP_FILE = kit.paths.routesEntry;
const TYPES_FILES = [kit.paths.actionTypes, reusableActionTypesPath(kit)].filter(Boolean);

const HTTP_METHODS = new Set([
  "get",
  "post",
  "put",
  "delete",
  "patch",
  "head",
  "options",
  "request",
]);

function readSafe(absPath) {
  try {
    return fs.readFileSync(absPath, "utf8");
  } catch {
    return null;
  }
}

function memberChain(node) {
  // For node = a.b.c -> ["a","b","c"]. Returns null on non-member chains.
  const out = [];
  let cur = node;
  while (cur && cur.type === "MemberExpression" && !cur.computed) {
    if (!cur.property || cur.property.type !== "Identifier") return null;
    out.unshift(cur.property.name);
    cur = cur.object;
  }
  if (cur && cur.type === "Identifier") {
    out.unshift(cur.name);
    return out;
  }
  return null;
}

/**
 * Extract code nodes + edges from a single source file.
 * Returns { nodes, edges, imports } where imports is a map of {localName -> {source, kind: default|named|namespace}}.
 */
function extractFile(absFile, ctx) {
  const code = readSafe(absFile);
  if (code === null) return null;
  const ast = parseCode(code);
  if (!ast) return null;
  const traverse = getTraverse();
  const relFile = toRel(absFile);
  const feature = resolveFeatureKey(relFile);

  const nodes = [];
  const edges = [];
  const localImports = {}; // localName -> { source, kind, resolvedRelFile }

  const fileNode = {
    id: fileNodeId(relFile),
    kind: NODE_KIND.FILE,
    label: relFile,
    feature,
    file: relFile,
    attrs: {},
  };
  nodes.push(fileNode);

  const featureNode = {
    id: featureNodeId(feature),
    kind: NODE_KIND.FEATURE,
    label: feature,
    feature,
    file: null,
    attrs: {},
  };
  nodes.push(featureNode);
  edges.push({
    id: edgeId(EDGE_KIND.CONTAINS, featureNode.id, fileNode.id),
    kind: EDGE_KIND.CONTAINS,
    from: featureNode.id,
    to: fileNode.id,
  });

  const definedComponents = new Set();
  const definedHooks = new Set();
  const definedFunctions = new Set();

  function recordDef(name) {
    if (!name) return;
    if (isComponentLike(name)) {
      if (definedComponents.has(name)) return;
      definedComponents.add(name);
      nodes.push({
        id: componentNodeId(name, relFile),
        kind: NODE_KIND.COMPONENT,
        label: name,
        feature,
        file: relFile,
        attrs: {},
      });
    } else if (isHookLike(name)) {
      if (definedHooks.has(name)) return;
      definedHooks.add(name);
      nodes.push({
        id: hookNodeId(name, relFile),
        kind: NODE_KIND.HOOK,
        label: name,
        feature,
        file: relFile,
        attrs: {},
      });
    } else {
      if (definedFunctions.has(name)) return;
      definedFunctions.add(name);
      nodes.push({
        id: functionNodeId(name, relFile),
        kind: NODE_KIND.FUNCTION,
        label: name,
        feature,
        file: relFile,
        attrs: {},
      });
    }
  }

  traverse(ast, {
    ImportDeclaration(p) {
      const source = p.node.source.value;
      const resolved = resolveImport(relFile, source);
      for (const spec of p.node.specifiers) {
        const local = spec.local && spec.local.name;
        if (!local) continue;
        let kind = "named";
        let imported = local;
        if (spec.type === "ImportDefaultSpecifier") {
          kind = "default";
          imported = "default";
        } else if (spec.type === "ImportNamespaceSpecifier") {
          kind = "namespace";
          imported = "*";
        } else if (spec.imported && spec.imported.name) {
          imported = spec.imported.name;
        }
        localImports[local] = { source, imported, kind, resolved };
      }
      if (resolved) {
        edges.push({
          id: edgeId(EDGE_KIND.IMPORTS, fileNode.id, fileNodeId(resolved)),
          kind: EDGE_KIND.IMPORTS,
          from: fileNode.id,
          to: fileNodeId(resolved),
          attrs: { spec: source },
        });
      }
    },
    FunctionDeclaration(p) {
      if (p.node.id && p.node.id.name) recordDef(p.node.id.name);
    },
    VariableDeclarator(p) {
      if (!p.node.id || p.node.id.type !== "Identifier") return;
      const init = p.node.init;
      if (!init) return;
      const t = init.type;
      const isLazy =
        t === "CallExpression" &&
        init.callee &&
        init.callee.type === "Identifier" &&
        init.callee.name === "lazy";
      if (t === "ArrowFunctionExpression" || t === "FunctionExpression" || isLazy) {
        recordDef(p.node.id.name);
      }
      if (isLazy) {
        // lazy(() => import('./foo')) -> follow the dynamic import and emit an `imports` edge.
        const lazyArg = init.arguments[0];
        if (lazyArg && (lazyArg.type === "ArrowFunctionExpression" || lazyArg.type === "FunctionExpression")) {
          let body = lazyArg.body;
          if (body && body.type === "BlockStatement") {
            // Look for a `return import('...');` inside the block.
            for (const s of body.body) {
              if (
                s.type === "ReturnStatement" &&
                s.argument &&
                s.argument.type === "CallExpression" &&
                s.argument.callee &&
                s.argument.callee.type === "Import"
              ) {
                body = s.argument;
                break;
              }
            }
          }
          if (
            body &&
            body.type === "CallExpression" &&
            body.callee &&
            body.callee.type === "Import" &&
            body.arguments[0] &&
            body.arguments[0].type === "StringLiteral"
          ) {
            const src = body.arguments[0].value;
            const resolved = resolveImport(relFile, src);
            if (resolved) {
              localImports[p.node.id.name] = { source: src, imported: "default", kind: "default", resolved };
              edges.push({
                id: edgeId(EDGE_KIND.IMPORTS, fileNode.id, fileNodeId(resolved), p.node.id.name),
                kind: EDGE_KIND.IMPORTS,
                from: fileNode.id,
                to: fileNodeId(resolved),
                attrs: { spec: src, lazy: true, asName: p.node.id.name },
              });
            }
          }
        }
      }
    },
    ClassDeclaration(p) {
      if (p.node.id && p.node.id.name) recordDef(p.node.id.name);
    },
    JSXOpeningElement(p) {
      const n = p.node.name;
      if (n.type === "JSXIdentifier" && isComponentLike(n.name)) {
        const local = n.name;
        const imp = localImports[local];
        if (imp && imp.resolved) {
          // Emit a renders edge from this file to the imported component-file node, attributed by name.
          edges.push({
            id: edgeId(
              EDGE_KIND.RENDERS,
              fileNode.id,
              fileNodeId(imp.resolved),
              local
            ),
            kind: EDGE_KIND.RENDERS,
            from: fileNode.id,
            to: fileNodeId(imp.resolved),
            attrs: { component: local },
          });
        }
      }
    },
    CallExpression(p) {
      const callee = p.node.callee;

      // _axios.<method>(url, ...)
      if (callee && callee.type === "MemberExpression") {
        const chain = memberChain(callee);
        if (
          chain &&
          chain.length === 2 &&
          chain[0] === "_axios" &&
          HTTP_METHODS.has(chain[1])
        ) {
          const method = chain[1];
          const arg0 = p.node.arguments[0];
          let url = null;
          if (arg0 && arg0.type === "StringLiteral") {
            url = arg0.value;
          } else if (
            arg0 &&
            arg0.type === "TemplateLiteral" &&
            arg0.quasis.length >= 1
          ) {
            const first = arg0.quasis[0].value.cooked || "";
            url = first ? `${first}<dynamic>` : "<dynamic>";
          } else {
            url = "<dynamic>";
          }
          const epId = endpointNodeId(method, url);
          nodes.push({
            id: epId,
            kind: NODE_KIND.API_ENDPOINT,
            label: `${method.toUpperCase()} ${url}`,
            feature,
            file: null,
            attrs: { method: method.toUpperCase(), path: url },
          });
          edges.push({
            id: edgeId(EDGE_KIND.CALLS_ENDPOINT, fileNode.id, epId),
            kind: EDGE_KIND.CALLS_ENDPOINT,
            from: fileNode.id,
            to: epId,
            attrs: { method: method.toUpperCase(), path: url },
          });
        }
      }

      if (!callee || callee.type !== "Identifier") return;

      // useSelector(state => state.x.y)
      if (callee.name === "useSelector") {
        const arg = p.node.arguments[0];
        if (
          arg &&
          (arg.type === "ArrowFunctionExpression" ||
            arg.type === "FunctionExpression")
        ) {
          const txt = getNodeText(code, arg.body);
          const refs = txt.match(/state\.[A-Za-z0-9_$.]+/g) || [];
          for (const ref of refs) {
            const cleaned = ref.replace(/\.$/, "");
            const selId = selectorNodeId(cleaned);
            nodes.push({
              id: selId,
              kind: NODE_KIND.SELECTOR,
              label: cleaned,
              feature,
              file: relFile,
              attrs: { path: cleaned, defined_in_file: relFile },
            });
            edges.push({
              id: edgeId(EDGE_KIND.READS_FROM, fileNode.id, selId),
              kind: EDGE_KIND.READS_FROM,
              from: fileNode.id,
              to: selId,
            });
            const segs = cleaned.split(".");
            if (segs.length >= 2) {
              const key = segs[1];
              edges.push({
                id: edgeId(
                  EDGE_KIND.SUBSCRIBES_TO,
                  selId,
                  reducerNodeId(key)
                ),
                kind: EDGE_KIND.SUBSCRIBES_TO,
                from: selId,
                to: reducerNodeId(key),
              });
            }
          }
        }
      }

      // dispatch(creator(args)) or dispatch({type: NAME, ...})
      if (callee.name === "dispatch") {
        const arg = p.node.arguments[0];
        if (
          arg &&
          arg.type === "CallExpression" &&
          arg.callee.type === "Identifier"
        ) {
          const creator = arg.callee.name;
          const imp = localImports[creator];
          if (imp && imp.resolved) {
            edges.push({
              id: edgeId(
                EDGE_KIND.DISPATCHES,
                fileNode.id,
                actionCreatorNodeId(creator, imp.resolved)
              ),
              kind: EDGE_KIND.DISPATCHES,
              from: fileNode.id,
              to: actionCreatorNodeId(creator, imp.resolved),
              attrs: { creator },
            });
          }
        } else if (arg && arg.type === "ObjectExpression") {
          for (const prop of arg.properties) {
            if (
              prop.type === "ObjectProperty" &&
              !prop.shorthand &&
              prop.key &&
              prop.key.type === "Identifier" &&
              prop.key.name === "type" &&
              prop.value &&
              prop.value.type === "Identifier"
            ) {
              const typeName = prop.value.name;
              // Only treat as action_type if name looks like an UPPER_SNAKE constant.
              if (!/^[A-Z][A-Z0-9_]+$/.test(typeName)) continue;
              edges.push({
                id: edgeId(
                  EDGE_KIND.DISPATCHES,
                  fileNode.id,
                  actionTypeNodeId(typeName)
                ),
                kind: EDGE_KIND.DISPATCHES,
                from: fileNode.id,
                to: actionTypeNodeId(typeName),
                attrs: { actionType: typeName },
              });
            }
          }
        }
      }

      // connect(mapState, mapDispatch)
      if (callee.name === "connect") {
        const mapState = p.node.arguments[0];
        const mapDispatch = p.node.arguments[1];
        if (
          mapState &&
          (mapState.type === "ArrowFunctionExpression" ||
            mapState.type === "FunctionExpression")
        ) {
          const txt = getNodeText(code, mapState);
          const refs = txt.match(/state\.[A-Za-z0-9_$.]+/g) || [];
          for (const ref of refs) {
            const cleaned = ref.replace(/\.$/, "");
            const selId = selectorNodeId(cleaned);
            nodes.push({
              id: selId,
              kind: NODE_KIND.SELECTOR,
              label: cleaned,
              feature,
              file: relFile,
              attrs: { path: cleaned, defined_in_file: relFile },
            });
            edges.push({
              id: edgeId(EDGE_KIND.READS_FROM, fileNode.id, selId),
              kind: EDGE_KIND.READS_FROM,
              from: fileNode.id,
              to: selId,
            });
            const segs = cleaned.split(".");
            if (segs.length >= 2) {
              const key = segs[1];
              edges.push({
                id: edgeId(
                  EDGE_KIND.SUBSCRIBES_TO,
                  selId,
                  reducerNodeId(key)
                ),
                kind: EDGE_KIND.SUBSCRIBES_TO,
                from: selId,
                to: reducerNodeId(key),
              });
            }
          }
        }
        if (mapDispatch && mapDispatch.type === "ObjectExpression") {
          for (const prop of mapDispatch.properties) {
            if (
              prop.type === "ObjectProperty" &&
              prop.key &&
              prop.key.type === "Identifier"
            ) {
              const creator = prop.key.name;
              const imp = localImports[creator];
              if (imp && imp.resolved) {
                edges.push({
                  id: edgeId(
                    EDGE_KIND.DISPATCHES,
                    fileNode.id,
                    actionCreatorNodeId(creator, imp.resolved)
                  ),
                  kind: EDGE_KIND.DISPATCHES,
                  from: fileNode.id,
                  to: actionCreatorNodeId(creator, imp.resolved),
                  attrs: { creator, via: "connect" },
                });
              }
            }
          }
        }
      }
    },
  });

  // If this file lives under src/actions/**, emit action_creator nodes for top-level exported functions.
  if (isUnderActions(relFile, kit)) {
    // Re-walk top-level for exported functions / variable declarators
    for (const stmt of ast.program.body) {
      if (
        stmt.type === "ExportNamedDeclaration" &&
        stmt.declaration &&
        stmt.declaration.type === "FunctionDeclaration" &&
        stmt.declaration.id
      ) {
        const name = stmt.declaration.id.name;
        nodes.push({
          id: actionCreatorNodeId(name, relFile),
          kind: NODE_KIND.ACTION_CREATOR,
          label: name,
          feature,
          file: relFile,
          attrs: {},
        });
      } else if (
        stmt.type === "ExportNamedDeclaration" &&
        stmt.declaration &&
        stmt.declaration.type === "VariableDeclaration"
      ) {
        for (const d of stmt.declaration.declarations) {
          if (!d.id || d.id.type !== "Identifier" || !d.init) continue;
          const t = d.init.type;
          // Accept function/arrow definitions AND re-exports (`export const X = YRS;`).
          if (
            t === "ArrowFunctionExpression" ||
            t === "FunctionExpression" ||
            t === "Identifier"
          ) {
            nodes.push({
              id: actionCreatorNodeId(d.id.name, relFile),
              kind: NODE_KIND.ACTION_CREATOR,
              label: d.id.name,
              feature,
              file: relFile,
              attrs: t === "Identifier" ? { reExportOf: d.init.name } : {},
            });
          }
        }
      }
    }
  }

  return { nodes, edges, localImports, ast, code };
}

/** Extract action types from src/actions/Types.js + RS Types.js. */
function extractActionTypes() {
  const out = { nodes: [], edges: [] };
  for (const rel of TYPES_FILES) {
    const abs = fromRel(rel);
    const code = readSafe(abs);
    if (!code) continue;
    const ast = parseCode(code);
    if (!ast) continue;
    for (const stmt of ast.program.body) {
      if (
        stmt.type === "ExportNamedDeclaration" &&
        stmt.declaration &&
        stmt.declaration.type === "VariableDeclaration"
      ) {
        for (const d of stmt.declaration.declarations) {
          if (d.id && d.id.type === "Identifier") {
            out.nodes.push({
              id: actionTypeNodeId(d.id.name),
              kind: NODE_KIND.ACTION_TYPE,
              label: d.id.name,
              feature: resolveFeatureKey(rel),
              file: rel,
              attrs: {},
            });
          }
        }
      }
    }
  }
  return out;
}

/** Extract reducers from combineReducers({key: ReducerImport, ...}). */
function extractReducers() {
  const out = { nodes: [], edges: [] };
  const rel = REDUCERS_INDEX;
  const abs = fromRel(rel);
  const code = readSafe(abs);
  if (!code) return out;
  const ast = parseCode(code);
  if (!ast) return out;
  const traverse = getTraverse();
  const imports = {};
  for (const stmt of ast.program.body) {
    if (stmt.type !== "ImportDeclaration") continue;
    const source = stmt.source.value;
    const resolved = resolveImport(rel, source);
    for (const spec of stmt.specifiers) {
      const local = spec.local && spec.local.name;
      if (!local) continue;
      imports[local] = { source, resolved };
    }
  }
  traverse(ast, {
    CallExpression(p) {
      const callee = p.node.callee;
      if (!callee || callee.type !== "Identifier" || callee.name !== "combineReducers") return;
      const arg = p.node.arguments[0];
      if (!arg || arg.type !== "ObjectExpression") return;
      for (const prop of arg.properties) {
        if (prop.type !== "ObjectProperty") continue;
        let key = null;
        if (prop.key.type === "Identifier") key = prop.key.name;
        else if (prop.key.type === "StringLiteral") key = prop.key.value;
        if (!key) continue;
        let reducerName = null;
        let reducerFile = null;
        if (prop.value && prop.value.type === "Identifier") {
          reducerName = prop.value.name;
          const imp = imports[reducerName];
          if (imp && imp.resolved) reducerFile = imp.resolved;
        }
        out.nodes.push({
          id: reducerNodeId(key),
          kind: NODE_KIND.REDUCER,
          label: key,
          feature: reducerFile ? resolveFeatureKey(reducerFile) : "_reducers",
          file: reducerFile,
          attrs: { reducerName, reducerKey: key },
        });
        if (reducerFile) {
          out.edges.push({
            id: edgeId(
              EDGE_KIND.DEFINED_IN,
              reducerNodeId(key),
              fileNodeId(reducerFile)
            ),
            kind: EDGE_KIND.DEFINED_IN,
            from: reducerNodeId(key),
            to: fileNodeId(reducerFile),
          });
        }
      }
    },
  });
  return out;
}

/** Extract route -> component edges from src/App.js. */
function extractRoutes() {
  const out = { nodes: [], edges: [] };
  const rel = APP_FILE;
  const abs = fromRel(rel);
  const code = readSafe(abs);
  if (!code) return out;
  const ast = parseCode(code);
  if (!ast) return out;
  const traverse = getTraverse();
  const imports = {}; // localName -> { resolvedRelFile }
  for (const stmt of ast.program.body) {
    if (stmt.type === "ImportDeclaration") {
      const source = stmt.source.value;
      const resolved = resolveImport(rel, source);
      for (const spec of stmt.specifiers) {
        const local = spec.local && spec.local.name;
        if (!local) continue;
        imports[local] = { source, resolved };
      }
    }
  }
  // Also collect `const X = lazy(() => import('./foo'))` patterns.
  traverse(ast, {
    VariableDeclarator(p) {
      const init = p.node.init;
      if (!init || init.type !== "CallExpression") return;
      if (
        !init.callee ||
        init.callee.type !== "Identifier" ||
        init.callee.name !== "lazy"
      ) {
        return;
      }
      const lazyArg = init.arguments[0];
      if (!lazyArg) return;
      const body =
        lazyArg.body && lazyArg.body.type === "CallExpression" ? lazyArg.body : lazyArg;
      if (
        body &&
        body.type === "CallExpression" &&
        body.callee &&
        body.callee.type === "Import" &&
        body.arguments[0] &&
        body.arguments[0].type === "StringLiteral"
      ) {
        const src = body.arguments[0].value;
        const resolved = resolveImport(rel, src);
        if (p.node.id && p.node.id.type === "Identifier") {
          imports[p.node.id.name] = { source: src, resolved };
        }
      }
    },
    JSXOpeningElement(p) {
      const tag = p.node.name && p.node.name.name;
      if (tag !== "Route" && tag !== "ProtectedRoute") return;
      let routePath = null;
      let componentName = null;
      let routeKey = null;
      for (const attr of p.node.attributes) {
        if (attr.type !== "JSXAttribute") continue;
        const attrName = attr.name && attr.name.name;
        if (attrName === "path" && attr.value) {
          if (attr.value.type === "StringLiteral") routePath = attr.value.value;
          else if (
            attr.value.type === "JSXExpressionContainer" &&
            attr.value.expression.type === "StringLiteral"
          ) {
            routePath = attr.value.expression.value;
          }
        }
        if (attrName === "component" && attr.value) {
          if (
            attr.value.type === "JSXExpressionContainer" &&
            attr.value.expression.type === "Identifier"
          ) {
            componentName = attr.value.expression.name;
          }
        }
        if (attrName === "key" && attr.value) {
          if (attr.value.type === "StringLiteral") routeKey = attr.value.value;
          else if (
            attr.value.type === "JSXExpressionContainer" &&
            attr.value.expression.type === "StringLiteral"
          ) {
            routeKey = attr.value.expression.value;
          }
        }
      }
      if (!routePath) return;
      const node = {
        id: routeNodeId(routePath),
        kind: NODE_KIND.ROUTE,
        label: routePath,
        feature: routeKey || null,
        file: rel,
        attrs: { path: routePath, key: routeKey, tag, component: componentName },
      };
      out.nodes.push(node);
      if (componentName) {
        const imp = imports[componentName];
        if (imp && imp.resolved) {
          out.edges.push({
            id: edgeId(
              EDGE_KIND.ROUTES_TO,
              node.id,
              fileNodeId(imp.resolved),
              componentName
            ),
            kind: EDGE_KIND.ROUTES_TO,
            from: node.id,
            to: fileNodeId(imp.resolved),
            attrs: { component: componentName },
          });
        }
      }
    },
  });
  return out;
}

function extractAll() {
  const sourceFiles = listSourceFiles(SRC);
  const allNodes = [];
  const allEdges = [];
  let parsedCount = 0;

  for (const abs of sourceFiles) {
    const r = extractFile(abs);
    if (!r) continue;
    parsedCount++;
    allNodes.push(...r.nodes);
    allEdges.push(...r.edges);
  }

  const at = extractActionTypes();
  allNodes.push(...at.nodes);
  allEdges.push(...at.edges);

  const rd = extractReducers();
  allNodes.push(...rd.nodes);
  allEdges.push(...rd.edges);

  const rt = extractRoutes();
  allNodes.push(...rt.nodes);
  allEdges.push(...rt.edges);

  return {
    nodes: allNodes,
    edges: allEdges,
    stats: {
      sourceFiles: sourceFiles.length,
      parsedFiles: parsedCount,
    },
  };
}

module.exports = { extractAll };
