#!/usr/bin/env node
"use strict";

import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, "../..");
const LOG_PATH = path.join(ROOT, "docs", "workflow", "handoffs", "consistency-log.jsonl");

function main() {
  if (!fs.existsSync(LOG_PATH)) {
    console.log("[INFO] No consistency log found yet.");
    process.exit(0);
  }

  const lines = fs
    .readFileSync(LOG_PATH, "utf8")
    .split("\n")
    .map((s) => s.trim())
    .filter(Boolean);

  const rows = [];
  for (const line of lines) {
    try {
      rows.push(JSON.parse(line));
    } catch {
      // ignore bad lines
    }
  }

  if (!rows.length) {
    console.log("[INFO] Consistency log is empty.");
    process.exit(0);
  }

  const totals = {
    runs: rows.length,
    pass: rows.filter((r) => r.status === "pass").length,
    fail: rows.filter((r) => r.status === "fail").length,
  };
  totals.pass_rate = totals.runs ? `${((totals.pass / totals.runs) * 100).toFixed(1)}%` : "0.0%";

  const byStage = {};
  const topErrors = {};
  for (const r of rows) {
    const st = r.stage_id || "unknown";
    byStage[st] = byStage[st] || { pass: 0, fail: 0 };
    if (r.status === "pass") byStage[st].pass += 1;
    else byStage[st].fail += 1;
    for (const e of r.errors || []) {
      topErrors[e] = (topErrors[e] || 0) + 1;
    }
  }

  const recent = rows.slice(-10);
  console.log("== Agent Guardrails Consistency Report ==");
  console.log(`runs=${totals.runs} pass=${totals.pass} fail=${totals.fail} pass_rate=${totals.pass_rate}`);
  console.log("");
  console.log("By stage:");
  for (const [st, c] of Object.entries(byStage)) {
    const total = c.pass + c.fail;
    const rate = total ? ((c.pass / total) * 100).toFixed(1) : "0.0";
    console.log(`- ${st}: pass=${c.pass} fail=${c.fail} pass_rate=${rate}%`);
  }
  console.log("");
  console.log("Top errors:");
  Object.entries(topErrors)
    .sort((a, b) => b[1] - a[1])
    .slice(0, 8)
    .forEach(([msg, count]) => {
      console.log(`- (${count}) ${msg}`);
    });
  console.log("");
  console.log("Recent runs:");
  recent.forEach((r) => {
    console.log(`- ${r.ts} task=${r.task_id} stage=${r.stage_id} status=${r.status} errors=${r.error_count}`);
  });
}

main();
