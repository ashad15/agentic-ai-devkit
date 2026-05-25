"use strict";

/**
 * Priority-based Google Sheet intake extraction.
 * See docs/workflow/schemas/sheet-intake.schema.json and google-sheet-context-loader skill.
 */

import { purifyText, purifyDeep } from "./intakePurify.js";

const SCHEMA_VERSION = "1.0.0";

const CAPS = {
  orchestrated: {
    p1_test_cases: 25,
    p2_scope_points: 20,
    p3_concepts_reasons: 15,
    p4_bug_status: 15,
  },
  full: {
    p1_test_cases: 80,
    p2_scope_points: 40,
    p3_concepts_reasons: 30,
    p4_bug_status: 30,
  },
};

const STOP_WORDS = new Set([
  "the",
  "and",
  "for",
  "with",
  "from",
  "that",
  "this",
  "into",
  "when",
  "should",
  "will",
  "have",
  "has",
  "are",
  "was",
  "were",
  "been",
  "being",
  "about",
  "after",
  "before",
  "then",
  "than",
  "also",
  "only",
  "not",
  "but",
  "can",
  "could",
  "would",
  "must",
  "need",
  "task",
  "fix",
  "add",
  "update",
]);

const TIER_PATTERNS = {
  p1_test_cases: [
    /\btest\s*case\b/i,
    /\btest\s*id\b/i,
    /\btc[\s_-]?\d+/i,
    /\btest\s*step/i,
    /\bexpected\s*result/i,
    /\bscenario\b/i,
    /\bpre[\s-]?condition/i,
    /\bverification\b/i,
    /\bac[\s_-]?\d+/i,
  ],
  p2_scope_points: [
    /\bscope\b/i,
    /\bacceptance\b/i,
    /\brequirement/i,
    /\buser\s*story\b/i,
    /\bdeliverable/i,
    /\bin\s*scope\b/i,
    /\bout\s*of\s*scope\b/i,
    /\bpoint[s]?\b/i,
    /\bmilestone\b/i,
    /\bfeature\b/i,
  ],
  p3_concepts_reasons: [
    /\breason\b/i,
    /\brationale\b/i,
    /\bconcept\b/i,
    /\bdefinition\b/i,
    /\bglossary\b/i,
    /\bimportant\b/i,
    /\bcontext\b/i,
    /\bwhy\b/i,
    /\bnote[s]?\b/i,
    /\bexplanation\b/i,
  ],
  p4_bug_status: [
    /\bbug\b/i,
    /\bdefect\b/i,
    /\bstatus\b/i,
    /\bseverity\b/i,
    /\bpriority\b/i,
    /\bblocker\b/i,
    /\bregression\b/i,
    /\bopen\b/i,
    /\bclosed\b/i,
    /\bwon'?t\s*fix\b/i,
    /\b[A-Z]{2,10}-\d+\b/,
  ],
};

const TIER_ORDER = [
  "p1_test_cases",
  "p2_scope_points",
  "p3_concepts_reasons",
  "p4_bug_status",
];

function parseSpreadsheetUrl(url) {
  if (!url || typeof url !== "string") return null;
  const trimmed = url.trim();
  const idMatch = trimmed.match(
    /\/spreadsheets\/d\/([a-zA-Z0-9-_]+)/
  );
  if (!idMatch) return null;
  const gidMatch = trimmed.match(/[?#&]gid=(\d+)/);
  return {
    spreadsheetId: idMatch[1],
    gid: gidMatch ? gidMatch[1] : null,
    url: trimmed,
  };
}

function csvExportUrl(spreadsheetId, gid) {
  const base = `https://docs.google.com/spreadsheets/d/${spreadsheetId}/export?format=csv`;
  return gid ? `${base}&gid=${gid}` : base;
}

function parseCsvLine(line) {
  const out = [];
  let cur = "";
  let inQuotes = false;
  for (let i = 0; i < line.length; i += 1) {
    const ch = line[i];
    if (ch === '"') {
      if (inQuotes && line[i + 1] === '"') {
        cur += '"';
        i += 1;
      } else {
        inQuotes = !inQuotes;
      }
    } else if (ch === "," && !inQuotes) {
      out.push(cur);
      cur = "";
    } else {
      cur += ch;
    }
  }
  out.push(cur);
  return out.map((c) => c.trim());
}

function parseCsvToRows(csvText) {
  if (!csvText || typeof csvText !== "string") return [];
  const lines = csvText.replace(/\r\n/g, "\n").replace(/\r/g, "\n").split("\n");
  const rows = [];
  for (const line of lines) {
    if (!line.trim()) continue;
    rows.push(parseCsvLine(line));
  }
  return rows;
}

function rowsToObjects(rows) {
  if (!rows.length) return { headers: [], records: [] };
  const headers = rows[0].map((h, i) => (h ? h : `col_${i + 1}`));
  const records = rows.slice(1).map((cells, rowIndex) => {
    const fields = {};
    headers.forEach((header, i) => {
      const val = cells[i] ?? "";
      if (val) fields[header] = val;
    });
    return {
      row_index: rowIndex + 2,
      fields,
      text: Object.values(fields).join(" "),
    };
  });
  return { headers, records };
}

function tokenizeContext(text) {
  if (!text || typeof text !== "string") return [];
  return [
    ...new Set(
      text
        .toLowerCase()
        .replace(/[^a-z0-9\s_-]/g, " ")
        .split(/\s+/)
        .filter((t) => t.length >= 3 && !STOP_WORDS.has(t))
    ),
  ];
}

function scoreTier(text, tier) {
  const patterns = TIER_PATTERNS[tier] || [];
  let score = 0;
  for (const re of patterns) {
    if (re.test(text)) score += 1;
  }
  return score;
}

function fieldTierHints(fields) {
  const hints = {
    p1_test_cases: 0,
    p2_scope_points: 0,
    p3_concepts_reasons: 0,
    p4_bug_status: 0,
  };
  for (const [key, val] of Object.entries(fields)) {
    const blob = `${key} ${val}`;
    for (const tier of TIER_ORDER) {
      hints[tier] += scoreTier(blob, tier);
    }
    if (/^tc$/i.test(String(val).trim())) hints.p1_test_cases += 3;
  }

  const hasTestCaseCol = Object.entries(fields).some(
    ([k, v]) =>
      v &&
      /\b(test\s*case|test\s*step|expected|scenario|verification)\b/i.test(k)
  );
  const hasStepsAndExpected =
    Object.keys(fields).some((k) => /step/i.test(k)) &&
    Object.keys(fields).some((k) => /expected/i.test(k));
  if (hasTestCaseCol || hasStepsAndExpected) {
    hints.p1_test_cases += 8;
    hints.p4_bug_status = Math.max(0, hints.p4_bug_status - 3);
  }

  const scopeOnly =
    Object.keys(fields).length === 1 &&
    Object.keys(fields).some((k) => /scope|point|requirement/i.test(k));
  if (scopeOnly) hints.p2_scope_points += 6;

  const reasonOnly = Object.values(fields).some((v) =>
    /^reason:/i.test(String(v).trim())
  );
  if (reasonOnly) hints.p3_concepts_reasons += 6;

  return hints;
}

function classifyRecordTier(record, headersText) {
  const combined = `${headersText} ${record.text}`;
  const scores = {};
  for (const tier of TIER_ORDER) {
    scores[tier] = scoreTier(combined, tier);
  }
  const headerScores = {};
  for (const tier of TIER_ORDER) {
    headerScores[tier] = scoreTier(headersText, tier);
  }
  if (headerScores.p4_bug_status > 0 && headerScores.p1_test_cases > 0) {
    headerScores.p4_bug_status = Math.max(0, headerScores.p4_bug_status - 2);
  }
  const fieldHints = fieldTierHints(record.fields);

  let bestTier = "p3_concepts_reasons";
  let bestScore = 0;
  for (const tier of TIER_ORDER) {
    const total =
      scores[tier] * 2 + headerScores[tier] + fieldHints[tier] * 4;
    if (total > bestScore) {
      bestScore = total;
      bestTier = tier;
    }
  }
  if (bestScore === 0) bestTier = "p3_concepts_reasons";
  return { tier: bestTier, score: bestScore };
}

function relevanceScore(record, contextTokens) {
  if (!contextTokens.length) return 1;
  const hay = record.text.toLowerCase();
  let hits = 0;
  const matched = [];
  for (const token of contextTokens) {
    if (hay.includes(token)) {
      hits += 1;
      matched.push(token);
    }
  }
  if (hits === 0) return 0;
  return Math.min(1, hits / Math.max(3, contextTokens.length * 0.35));
}

function summarizeRecord(record, maxFieldLen = 240) {
  const parts = Object.entries(record.fields).map(
    ([k, v]) => `${k}: ${purifyText(String(v), { maxChars: maxFieldLen })}`
  );
  return purifyText(parts.join(" | "), { maxChars: 600 });
}

function buildTierItem(record, tier, contextTokens, orchestrated) {
  const rel = relevanceScore(record, contextTokens);
  const matched = contextTokens.filter((t) =>
    record.text.toLowerCase().includes(t)
  );
  return {
    row_index: record.row_index,
    tier,
    summary: summarizeRecord(record),
    fields: purifyDeep(record.fields, { maxChars: 400 }),
    relevance_score: orchestrated ? rel : 1,
    matched_context_tokens: matched.slice(0, 12),
  };
}

function filterBucketByContext(items, opts = {}) {
  const { fallbackCount = 3, strict = false } = opts;
  if (!items.length) return items;
  const sorted = [...items].sort(
    (a, b) => b.relevance_score - a.relevance_score
  );
  const filtered = sorted.filter((item) => item.relevance_score > 0);
  if (filtered.length > 0) return filtered;
  if (strict) return [];
  return sorted.slice(0, fallbackCount);
}

function extractPrioritizedIntake(rows, opts = {}) {
  const mode = opts.intakeMode === "full" ? "full" : "orchestrated";
  const caps = CAPS[mode];
  const contextTokens = tokenizeContext(opts.orchestrationContext || "");
  const orchestrated = mode === "orchestrated";
  const { headers, records } = rowsToObjects(rows);
  const headersText = headers.join(" ");

  const buckets = {
    p1_test_cases: [],
    p2_scope_points: [],
    p3_concepts_reasons: [],
    p4_bug_status: [],
  };

  for (const record of records) {
    if (!record.text.trim()) continue;
    const { tier } = classifyRecordTier(record, headersText);
    buckets[tier].push(buildTierItem(record, tier, contextTokens, orchestrated));
  }

  const rowsSkipped = {
    p1_test_cases: 0,
    p2_scope_points: 0,
    p3_concepts_reasons: 0,
    p4_bug_status: 0,
  };

  const contextFiltered = {
    p1_test_cases: 0,
    p2_scope_points: 0,
    p3_concepts_reasons: 0,
    p4_bug_status: 0,
  };

  if (orchestrated && contextTokens.length) {
    for (const tier of TIER_ORDER) {
      const before = buckets[tier].length;
      buckets[tier] = filterBucketByContext(buckets[tier], { strict: true });
      contextFiltered[tier] = Math.max(0, before - buckets[tier].length);
    }
  }

  for (const tier of TIER_ORDER) {
    const cap = caps[tier];
    if (buckets[tier].length > cap) {
      rowsSkipped[tier] = buckets[tier].length - cap;
      buckets[tier] = buckets[tier].slice(0, cap);
    }
  }

  return {
    intake_mode: mode,
    context_tokens_used: contextTokens.slice(0, 30),
    priority_extracted: buckets,
    rows_skipped: rowsSkipped,
    context_filtered: contextFiltered,
    headers: headers.map((h) => purifyText(h, { maxChars: 120 })),
    total_rows_scanned: records.length,
  };
}

function buildSheetIntakeArtifact(input) {
  const parsed = parseSpreadsheetUrl(input.intakeSubject || input.url || "");
  const extracted = extractPrioritizedIntake(input.rows || [], {
    intakeMode: input.intakeMode,
    orchestrationContext: input.orchestrationContext,
  });

  return {
    schema_version: SCHEMA_VERSION,
    intake_command: input.intakeCommand || "from-sheet",
    intake_subject: input.intakeSubject || parsed?.url || "",
    intake_mode: extracted.intake_mode,
    orchestration_context_present: Boolean(
      (input.orchestrationContext || "").trim()
    ),
    spreadsheet_id: parsed?.spreadsheetId || input.spreadsheetId || "",
    gid: parsed?.gid || input.gid || null,
    sheet_name: input.sheetName || null,
    sources_read: [
      input.intakeSubject
        ? `sheet:${input.intakeSubject}`
        : parsed
          ? `sheet:${parsed.spreadsheetId}`
          : "sheet:unknown",
    ],
    fetched_at: input.fetchedAt || new Date().toISOString(),
    purification_applied: true,
    sheet_fetch_complete: Boolean(input.rows && input.rows.length),
    headers: extracted.headers,
    total_rows_scanned: extracted.total_rows_scanned,
    context_tokens_used: extracted.context_tokens_used,
    priority_extracted: extracted.priority_extracted,
    rows_skipped: extracted.rows_skipped,
    context_filtered: extracted.context_filtered || {
      p1_test_cases: 0,
      p2_scope_points: 0,
      p3_concepts_reasons: 0,
      p4_bug_status: 0,
    },
    suggested_graph_queries: input.suggestedGraphQueries || [],
    fetch_notes: input.fetchNotes || [],
  };
}

async function fetchSheetRowsFromCsvExport(spreadsheetId, gid) {
  const url = csvExportUrl(spreadsheetId, gid);
  const res = await fetch(url, { redirect: "follow" });
  if (!res.ok) {
    throw new Error(
      `CSV export failed (${res.status}). Sheet may be private — configure Google Sheets MCP read access.`
    );
  }
  const text = await res.text();
  if (text.includes("<!DOCTYPE html") || text.includes("<html")) {
    throw new Error(
      "CSV export returned HTML (likely private sheet). Use Google Sheets MCP with read credentials."
    );
  }
  return parseCsvToRows(text);
}

function buildYamlSummary(artifact) {
  const p = artifact.priority_extracted;
  return [
    "intake_command: from-sheet",
    `intake_subject: "${artifact.intake_subject}"`,
    `intake_mode: ${artifact.intake_mode}`,
    `sheet_fetch_complete: ${artifact.sheet_fetch_complete}`,
    `sources_read: ${JSON.stringify(artifact.sources_read)}`,
    `fetched_at: "${artifact.fetched_at}"`,
    "purification_applied: true",
    "priority_counts:",
    `  p1_test_cases: ${p.p1_test_cases.length}`,
    `  p2_scope_points: ${p.p2_scope_points.length}`,
    `  p3_concepts_reasons: ${p.p3_concepts_reasons.length}`,
    `  p4_bug_status: ${p.p4_bug_status.length}`,
    "rows_skipped:",
    ...TIER_ORDER.map((t) => `  ${t}: ${artifact.rows_skipped[t] || 0}`),
    "forbidden_actions:",
    '  - "No Google Sheet writes."',
  ].join("\n");
}

function runSelfTest() {
  const rows = [
    ["Type", "Test Case", "Steps", "Expected", "Scope", "Bug Status"],
    [
      "TC",
      "Campaign edit within 30 min",
      "Open campaign; click edit",
      "Edit modal opens",
      "Campaigns RAP",
      "Open",
    ],
    [
      "TC",
      "Lens AI neutral summary",
      "Run report with neutral responses",
      "Separate summary shown",
      "Listening Lens",
      "Closed",
    ],
    ["Scope", "", "", "", "Only plug-and-play for Simpilearn", ""],
    ["Concept", "", "", "", "", "Reason: reduce Mailchimp parity gap"],
  ];

  const orchestrated = buildSheetIntakeArtifact({
    intakeSubject:
      "https://docs.google.com/spreadsheets/d/abc123/edit#gid=0",
    rows,
    intakeMode: "orchestrated",
    orchestrationContext: "Campaign edit 30 min window RAP",
  });
  if (orchestrated.priority_extracted.p1_test_cases.length < 1) {
    throw new Error("self-test: expected P1 test cases");
  }
  const p1Summaries = orchestrated.priority_extracted.p1_test_cases.map(
    (i) => i.summary
  );
  if (p1Summaries.some((s) => /Lens AI/i.test(s))) {
    throw new Error("self-test: orchestrated P1 should exclude unrelated rows");
  }
  if ((orchestrated.context_filtered.p2_scope_points || 0) < 1) {
    throw new Error("self-test: orchestrated should filter unrelated P2 rows");
  }

  const full = buildSheetIntakeArtifact({
    intakeSubject:
      "https://docs.google.com/spreadsheets/d/abc123/edit#gid=0",
    rows,
    intakeMode: "full",
  });
  if (full.priority_extracted.p2_scope_points.length < 1) {
    throw new Error("self-test: full mode expected P2 scope");
  }
  return orchestrated;
}

async function main(argv) {
  const args = argv.slice(2);
  if (args.includes("--self-test")) {
    runSelfTest();
    console.log("sheetIntake self-test OK");
    return;
  }

  const urlIdx = args.indexOf("--url");
  const url = urlIdx >= 0 ? args[urlIdx + 1] : null;
  const mode =
    args.includes("--full") || args.includes("--mode=full")
      ? "full"
      : "orchestrated";
  const ctxIdx = args.indexOf("--context");
  const context = ctxIdx >= 0 ? args[ctxIdx + 1] : "";

  if (url) {
    const parsed = parseSpreadsheetUrl(url);
    if (!parsed) {
      console.error("Invalid Google Sheet URL");
      process.exit(1);
    }
    const rows = await fetchSheetRowsFromCsvExport(
      parsed.spreadsheetId,
      parsed.gid
    );
    const artifact = buildSheetIntakeArtifact({
      intakeSubject: url,
      rows,
      intakeMode: mode,
      orchestrationContext: context,
    });
    console.log(JSON.stringify(artifact, null, 2));
    return;
  }

  console.error(
    "Usage: node sheetIntake.js --url <sheet-url> [--context <task>] [--full] | --self-test"
  );
  process.exit(1);
}

export {
  SCHEMA_VERSION,
  CAPS,
  TIER_ORDER,
  parseSpreadsheetUrl,
  csvExportUrl,
  parseCsvToRows,
  rowsToObjects,
  tokenizeContext,
  classifyRecordTier,
  extractPrioritizedIntake,
  buildSheetIntakeArtifact,
  buildYamlSummary,
  fetchSheetRowsFromCsvExport,
  runSelfTest,
};

import { fileURLToPath } from "url";

const isMain = process.argv[1] === fileURLToPath(import.meta.url);

if (isMain) {
  main(process.argv).catch((err) => {
    console.error(err.message || err);
    process.exit(1);
  });
}
