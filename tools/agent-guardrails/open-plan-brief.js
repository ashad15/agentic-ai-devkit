#!/usr/bin/env node
"use strict";

import { spawnSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, "../..");

const briefArg = process.argv[2];
if (!briefArg) {
  console.error("Usage: node tools/agent-guardrails/open-plan-brief.js <path-to-plan-brief.md>");
  process.exit(1);
}

const abs = path.isAbsolute(briefArg) ? briefArg : path.resolve(ROOT, briefArg);
if (!fs.existsSync(abs)) {
  console.error(`[open-plan-brief] File not found: ${abs}`);
  process.exit(1);
}

const attempts = [
  { cmd: "cursor", args: ["-g", "-r", abs] },
  { cmd: "/Applications/Cursor.app/Contents/Resources/app/bin/cursor", args: ["-g", "-r", abs] },
  { cmd: "code", args: ["-r", "-g", abs] },
  { cmd: "open", args: ["-a", "Cursor", abs] },
  { cmd: "open", args: [abs] },
];

for (const { cmd, args } of attempts) {
  const result = spawnSync(cmd, args, { stdio: "ignore" });
  if (result.status === 0) {
    console.log(`[open-plan-brief] Opened via ${cmd}: ${abs}`);
    process.exit(0);
  }
}

console.error(`[open-plan-brief] Could not open ${abs} — open it manually in the editor.`);
process.exit(1);
