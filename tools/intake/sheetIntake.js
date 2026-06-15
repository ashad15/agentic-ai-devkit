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

/** Pick the row that looks like test-case column headers (not PRD/Figma metadata). */
function findHeaderRowIndex(rows) {
  const patterns = [
    /\btc\s*[\s_-]?id\b/i,
    /\btest\s*case\s*id\b/i,
    /\bscenario\b/i,
    /\bexpected\b/i,
    /\bfe\s*test\s*status\b/i,
  ];
  for (let i = 0; i < Math.min(rows.length, 6); i++) {
    const line = (rows[i] || []).join(" ");
    const hits = patterns.filter((re) => re.test(line)).length;
    if (hits >= 2) return i;
  }
  return 0;
}

function rowsToObjects(rows) {
  if (!rows.length) return { headers: [], records: [] };
  const headerIdx = findHeaderRowIndex(rows);
  const headers = rows[headerIdx].map((h, i) => (h ? h : `col_${i + 1}`));
  const records = rows.slice(headerIdx + 1).map((cells, rowIndex) => {
    const fields = {};
    headers.forEach((header, i) => {
      const val = cells[i] ?? "";
      if (val) fields[header] = val;
    });
    return {
      row_index: rowIndex + headerIdx + 2,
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
    section: record.section || null,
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
  const cols = detectTestCaseColumns(headers);
  attachSections(records, cols);

  const sectionsDiscovered = discoverSectionDividers(records);
  let sectionSelection = {
    selected: [],
    scored: [],
    ambiguous: false,
    reason: orchestrated ? "pending" : "full_mode",
  };
  const sectionFiltered = {
    p1_test_cases: 0,
    p2_scope_points: 0,
    p3_concepts_reasons: 0,
    p4_bug_status: 0,
  };

  if (orchestrated && contextTokens.length && sectionsDiscovered.length) {
    sectionSelection = selectSectionsForContext(sectionsDiscovered, contextTokens);
  }

  const buckets = {
    p1_test_cases: [],
    p2_scope_points: [],
    p3_concepts_reasons: [],
    p4_bug_status: [],
  };

  for (const record of records) {
    if (!record.text.trim()) continue;
    // Section dividers label the cases beneath them; they are not test cases.
    if (record.is_divider) continue;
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

  if (
    orchestrated &&
    contextTokens.length &&
    sectionSelection.selected.length &&
    !sectionSelection.ambiguous
  ) {
    for (const tier of TIER_ORDER) {
      const before = buckets[tier].length;
      buckets[tier] = filterBucketBySection(buckets[tier], sectionSelection.selected, true);
      sectionFiltered[tier] = Math.max(0, before - buckets[tier].length);
    }
  } else if (orchestrated && contextTokens.length) {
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
    sections_discovered: sectionSelection.scored.length
      ? sectionSelection.scored
      : sectionsDiscovered.map((s) => ({
          ...s,
          relevance_score: orchestrated ? 0 : 1,
          matched_context_tokens: [],
        })),
    selected_sections: sectionSelection.selected,
    section_selection_ambiguous: sectionSelection.ambiguous,
    section_selection_reason: sectionSelection.reason,
    priority_extracted: buckets,
    rows_skipped: rowsSkipped,
    context_filtered: contextFiltered,
    section_filtered: sectionFiltered,
    headers: headers.map((h) => purifyText(h, { maxChars: 120 })),
    total_rows_scanned: records.length,
  };
}

/**
 * Whether this sheet is a test-case matrix we may write results back to.
 * Context-only sheets (client info, scope notes, P2/P3 without P1 acceptance rows)
 * must NOT trigger STEP 5 AskQuestion or MCP writes.
 */
function classifySheetWritebackEligibility(extracted) {
  const headers = extracted?.headers || [];
  const p1 = extracted?.priority_extracted?.p1_test_cases || [];
  const p2 = extracted?.priority_extracted?.p2_scope_points || [];
  const p3 = extracted?.priority_extracted?.p3_concepts_reasons || [];

  const cols = detectTestCaseColumns(headers);
  const statusCols = detectStatusColumns(headers);
  const hasFeStatusColumn = !!(statusCols.fe || statusCols.generic);
  const hasTestCaseHeaders = !!(
    (cols.id || cols.scenario) && (cols.expected || cols.steps || cols.status)
  );

  const acceptanceTestCaseCount = p1.length;
  const acceptanceMatrix =
    acceptanceTestCaseCount > 0 && hasTestCaseHeaders && hasFeStatusColumn;

  let sheet_content_profile = "context_only";
  if (acceptanceMatrix) {
    sheet_content_profile =
      p2.length > 0 || p3.length > 0 ? "mixed" : "acceptance_test_matrix";
  } else if (acceptanceTestCaseCount > 0) {
    sheet_content_profile = "incomplete_test_matrix";
  }

  const writeback_eligible = acceptanceMatrix;
  let writeback_eligible_reason;
  if (writeback_eligible) {
    writeback_eligible_reason = `${acceptanceTestCaseCount} acceptance test case(s); test-case headers and FE status column detected — write-back eligible`;
  } else if (acceptanceTestCaseCount > 0 && !hasTestCaseHeaders) {
    writeback_eligible_reason =
      "P1 rows present but sheet lacks test-case header fingerprint (TC ID / scenario / expected / status) — context only";
  } else if (acceptanceTestCaseCount > 0 && !hasFeStatusColumn) {
    writeback_eligible_reason =
      "P1 rows present but no FE status column — sheet is read-only context for this build";
  } else {
    writeback_eligible_reason =
      "No acceptance test-case matrix (sheet used for scope/context/reference only) — skip write-back AskQuestion";
  }

  return {
    sheet_content_profile,
    writeback_eligible,
    writeback_eligible_reason,
    acceptance_test_case_count: acceptanceTestCaseCount,
    has_fe_status_column: hasFeStatusColumn,
    has_test_case_headers: hasTestCaseHeaders,
  };
}

/** True when intake artifact represents an acceptance test matrix (not context-only). */
function isSheetWritebackEligible(artifact) {
  if (!artifact) return false;
  if (artifact.writeback_eligible === true) return true;
  if (artifact.writeback_eligible === false) return false;
  if (artifact.headers && artifact.priority_extracted) {
    return classifySheetWritebackEligibility({
      headers: artifact.headers,
      priority_extracted: artifact.priority_extracted,
    }).writeback_eligible;
  }
  return false;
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
    sections_discovered: extracted.sections_discovered || [],
    selected_sections: extracted.selected_sections || [],
    section_selection_ambiguous:
      extracted.section_selection_ambiguous === true,
    section_selection_reason: extracted.section_selection_reason || null,
    section_filtered: extracted.section_filtered || {
      p1_test_cases: 0,
      p2_scope_points: 0,
      p3_concepts_reasons: 0,
      p4_bug_status: 0,
    },
    suggested_graph_queries: input.suggestedGraphQueries || [],
    fetch_notes: input.fetchNotes || [],
    ...classifySheetWritebackEligibility(extracted),
  };
}

// Canonical FE-status vocabulary (clean spelling). The live sheet dropdown may
// differ in casing/spelling (e.g. "partilly passed"); matchDropdownValue() maps
// canonical -> the sheet's exact dropdown string at write-back so nothing is hardcoded.
const STATUS_VALUES = [
  "To Do",
  "In Progress",
  "Passed",
  "Failed",
  "Partially Passed",
  "Unable To Test",
  "NA",
];

// The ONLY verdict that triggers the implement -> validate retry loop.
// NA / Unable To Test / Partially Passed / BE-only never auto-retry.
const RETRY_TRIGGER_STATUS = "Failed";

function columnIndexToLetter(index0) {
  // 0-based column index -> A1 letter (0 -> A, 26 -> AA)
  let n = Number(index0);
  if (!Number.isInteger(n) || n < 0) return null;
  let letter = "";
  n += 1;
  while (n > 0) {
    const rem = (n - 1) % 26;
    letter = String.fromCharCode(65 + rem) + letter;
    n = Math.floor((n - 1) / 26);
  }
  return letter;
}

function headerIsStatus(h) {
  return /\bstatus\b|\bresult\b|\bp\s*\/\s*f\b|\bpass\s*\/?\s*fail\b|\bverdict\b/i.test(
    h
  );
}

/**
 * Split status columns by platform. Real sheets carry separate BE / FE / UAT
 * status columns; write-back must only ever touch the FE column. `generic` is the
 * fallback single status column for sheets without an FE/BE/UAT split.
 */
function detectStatusColumns(headers) {
  const list = Array.isArray(headers) ? headers : [];
  const statusish = list.filter((h) => h && headerIsStatus(h));
  const fe =
    statusish.find((h) => /\bfe\b|front[\s-]?end/i.test(h)) || null;
  const be =
    statusish.find((h) => /\bbe\b|back[\s-]?end/i.test(h)) || null;
  const uat = statusish.find((h) => /\buat\b/i.test(h)) || null;
  const generic =
    statusish.find((h) => h !== fe && h !== be && h !== uat) ||
    (statusish.length === 1 ? statusish[0] : null);
  return { fe, be, uat, generic };
}

/**
 * Map sheet headers to test-case fields. Each header is claimed by at most one
 * role, in priority order, so "Expected Result" and "Status"/"Result" do not collide.
 * `status` is the FE status column when an FE/BE/UAT split exists, else the single
 * status column — this is the only column write-back updates.
 */
function detectTestCaseColumns(headers) {
  const list = Array.isArray(headers) ? headers : [];
  const taken = new Set();
  const pick = (patterns) => {
    for (const re of patterns) {
      const h = list.find((x) => x && !taken.has(x) && re.test(x));
      if (h) {
        taken.add(h);
        return h;
      }
    }
    return null;
  };
  const id = pick([
    /\btest\s*case\s*id\b/i,
    /\btc\s*[\s_-]?id\b/i,
    /\bcase\s*(no|id|#)\b/i,
    /^\s*id\s*$/i,
  ]);
  const scenario = pick([
    /\bscenario\b/i,
    /\btest\s*case\b/i,
    /\btest\s*title\b/i,
    /\btitle\b/i,
    /\bdescription\b/i,
  ]);
  const pre = pick([/\bpre[\s-]?condition/i, /\bprerequisite/i, /\bsetup\b/i]);
  const steps = pick([
    /\bstep/i,
    /\baction/i,
    /\bhow\s*to\s*test\b/i,
    /\bprocedure\b/i,
  ]);
  const expected = pick([
    /\bexpected\b/i,
    /\boutcome\b/i,
    /\bacceptance\s*criteria\b/i,
  ]);
  const area = pick([
    /\barea\b/i,
    /\bplatform\b/i,
    /\bfe\s*\/?\s*be\b/i,
    /\bmodule\b/i,
    /\bcategory\b/i,
  ]);
  const remark = pick([
    /\bremark/i,
    /\bcomment/i,
    /\bnotes?\b/i,
    /\bpartial\s*reason/i,
    /\bwhy\s*partial/i,
    /\bfailure\s*reason/i,
    /\bdev\s*comment/i,
  ]);
  const statusCols = detectStatusColumns(list);
  const status = statusCols.fe || statusCols.generic;
  return { id, scenario, pre, steps, expected, area, remark, status, statusCols };
}

function normalizeStatus(raw) {
  const s = String(raw ?? "")
    .trim()
    .toLowerCase();
  if (!s) return "To Do";
  if (/^to\s*do|^todo|^pending|^not\s*started|^open$/.test(s)) return "To Do";
  if (/^in\s*progress|^wip|^doing/.test(s)) return "In Progress";
  if (/parti/.test(s)) return "Partially Passed";
  if (/unable|can'?t\s*test|cannot\s*test|^block/.test(s)) return "Unable To Test";
  if (/^(pass|passed|ok|p)\b|^p$|✓|✅/.test(s)) return "Passed";
  if (/^(fail|failed|f)\b|^f$|✗|✘|❌/.test(s)) return "Failed";
  if (/^n\/?a$|not\s*applicable|^skip/.test(s)) return "NA";
  return "To Do";
}

/**
 * Resolve a canonical status to the sheet's EXACT dropdown string (preserving the
 * sheet's own casing/spelling) so the written value satisfies the cell's data
 * validation. Falls back to the canonical value if no dropdown list is supplied.
 */
function matchDropdownValue(canonical, dropdownValues) {
  const list = Array.isArray(dropdownValues) ? dropdownValues : [];
  if (!list.length) return canonical;
  const clean = (v) =>
    String(v)
      .toLowerCase()
      .replace(/[^a-z\s]/g, "")
      .trim()
      .replace(/\s+/g, " ");
  const target = clean(canonical);
  const exact = list.find((v) => clean(v) === target);
  if (exact) return exact;
  // first-token prefix match: "Partially Passed" -> "partilly passed",
  // without "Passed" stealing it via a mid-word substring.
  const firstTok = (v) => clean(v).split(" ")[0] || "";
  const tf = firstTok(canonical);
  const fuzzy = list.find((v) => {
    const vf = firstTok(v);
    const n = Math.min(4, tf.length, vf.length);
    return n >= 3 && tf.slice(0, n) === vf.slice(0, n);
  });
  return fuzzy || canonical;
}

function looksLikeTestCaseId(value) {
  const v = String(value || "").trim();
  if (!v) return false;
  return /^TC[_\s-]?\d+/i.test(v) || /^SC[_\s-]?\d+/i.test(v) || /^\d+$/.test(v);
}

/**
 * A divider/section row labels the block of test cases beneath it (see the
 * "Filter + manual audience selection…" rows in the reference sheet). Heuristic:
 * has section label text but no expected/outcome cell and no real test-case id.
 */
function isDividerRow(record, cols) {
  const f = (record && record.fields) || {};
  const filled = Object.values(f)
    .map((v) => String(v).trim())
    .filter(Boolean);
  if (!filled.length) return false;
  const hasExpected = cols && cols.expected && f[cols.expected];
  if (hasExpected) return false;
  const idVal = cols && cols.id && f[cols.id] ? String(f[cols.id]).trim() : "";
  if (idVal && looksLikeTestCaseId(idVal)) return false;
  // Headings are often pasted into the TC ID column (common on acceptance tabs).
  if (idVal && !looksLikeTestCaseId(idVal) && !hasExpected) {
    const scenarioVal =
      cols && cols.scenario && f[cols.scenario]
        ? String(f[cols.scenario]).trim()
        : "";
    if (!scenarioVal || scenarioVal === idVal) return true;
  }
  // Section headings are usually a single label spanning the row (one meaningful
  // cell, or label in scenario column without TC id / expected).
  const nonIdFilled = Object.entries(f).filter(([k, v]) => {
    if (!String(v).trim()) return false;
    if (cols && cols.id && k === cols.id) return false;
    return true;
  });
  if (nonIdFilled.length === 1) return true;
  if (!idVal && filled.length === 1) return true;
  if (!idVal && nonIdFilled.length === 1) return true;
  return false;
}

/** Attach the nearest preceding divider label as `section` to every record. */
function attachSections(records, cols) {
  let current = null;
  for (const r of records) {
    if (isDividerRow(r, cols)) {
      const filled = Object.values(r.fields || {})
        .map((v) => String(v).trim())
        .filter(Boolean);
      current = filled[0] || current;
      r.is_divider = true;
    }
    r.section = current;
  }
  return records;
}

/** Collect divider rows as section headings (order preserved). */
function discoverSectionDividers(records) {
  const out = [];
  for (const r of records) {
    if (!r.is_divider) continue;
    const filled = Object.values(r.fields || {})
      .map((v) => String(v).trim())
      .filter(Boolean);
    if (filled[0]) {
      out.push({ label: filled[0], row_index: r.row_index });
    }
  }
  return out;
}

/** Score a section heading against orchestration context tokens. */
function scoreSectionLabel(label, contextTokens) {
  if (!label || !contextTokens.length) return 0;
  const hay = label.toLowerCase();
  let hits = 0;
  const matched = [];
  for (const token of contextTokens) {
    if (token.length >= 3 && hay.includes(token)) {
      hits += 1;
      matched.push(token);
    }
  }
  if (hits === 0) return 0;
  return Math.min(1, hits / Math.max(2, Math.ceil(contextTokens.length * 0.2)));
}

/**
 * Pick the section heading(s) that best match the current task/build.
 * Orchestrated intake uses this before row-level relevance filtering.
 */
function selectSectionsForContext(sections, contextTokens, opts = {}) {
  const minScore = opts.minScore ?? 0.15;
  const ambiguousGap = opts.ambiguousGap ?? 0.08;
  if (!sections.length) {
    return {
      selected: [],
      scored: [],
      ambiguous: false,
      reason: "no_sections",
    };
  }
  if (!contextTokens.length) {
    return {
      selected: sections.map((s) => s.label),
      scored: sections.map((s) => ({ ...s, relevance_score: 1, matched_context_tokens: [] })),
      ambiguous: false,
      reason: "no_context_all_sections",
    };
  }
  const scored = sections
    .map((s) => ({
      ...s,
      relevance_score: scoreSectionLabel(s.label, contextTokens),
      matched_context_tokens: contextTokens.filter(
        (t) => t.length >= 3 && s.label.toLowerCase().includes(t)
      ),
    }))
    .sort((a, b) => b.relevance_score - a.relevance_score);

  const top = scored[0];
  if (!top || top.relevance_score < minScore) {
    return {
      selected: [],
      scored,
      ambiguous: scored.filter((s) => s.relevance_score >= minScore).length > 1,
      reason: "no_section_match",
    };
  }

  let ambiguous = false;
  if (scored.length > 1) {
    const second = scored[1];
    if (
      second.relevance_score >= minScore &&
      top.relevance_score - second.relevance_score <= ambiguousGap
    ) {
      ambiguous = true;
    }
  }

  return {
    selected: [top.label],
    scored,
    ambiguous,
    reason: ambiguous ? "ambiguous_top_two" : "top_section",
  };
}

function filterBucketBySection(items, selectedSections, strict = true) {
  if (!selectedSections || !selectedSections.length) return items;
  const allow = new Set(selectedSections);
  const filtered = items.filter((item) => item.section && allow.has(item.section));
  if (filtered.length > 0 || strict) return filtered;
  return items;
}

function inferArea(fields, cols) {
  const areaVal =
    cols && cols.area && fields[cols.area] ? String(fields[cols.area]) : "";
  const blob = `${areaVal} ${Object.values(fields).join(" ")}`.toLowerCase();
  const isFe = /\bfront[\s-]?end\b|\bfe\b|\bui\b|\bux\b|\bcomponent\b|\bmodal\b|\bbutton\b|\bscreen\b|\bpage\b|\brender\b/.test(
    blob
  );
  const isBe = /\bback[\s-]?end\b|\bapi\b|\bendpoint\b|\bdatabase\b|\bdb\b|\bserver\b|\bquery\b|\bbe\b/.test(
    blob
  );
  if (/\bmanual\b|\bvisual\b|\bexploratory\b/.test(blob)) return "manual";
  if (isBe && !isFe) return "BE";
  if (isFe) return "FE";
  return "FE";
}

/**
 * Convert the artifact's p1_test_cases bucket into test-cases/<task_id>-test-case.json `cases`,
 * carrying a `src` back-pointer (sheet/gid/row) and an `area` hint so the
 * validator can decide FE-testable vs NA. Read-only — no mutation of the sheet.
 */
function mapSheetCasesToTestCases(artifact, opts = {}) {
  const headers = (artifact && artifact.headers) || [];
  const cols = detectTestCaseColumns(headers);
  // Write-back targets the FE status column only.
  const feColIndex = cols.status ? headers.indexOf(cols.status) : -1;
  const items =
    (artifact &&
      artifact.priority_extracted &&
      artifact.priority_extracted.p1_test_cases) ||
    [];
  const prefix = opts.idPrefix || "SC";
  const kind = opts.kind || "acceptance";
  const cases = items.map((item, i) => {
    const f = item.fields || {};
    const sheetTcId = cols.id && f[cols.id] ? String(f[cols.id]).trim() : "";
    return {
      id: `${prefix}-${String(i + 1).padStart(2, "0")}`,
      kind,
      ps: [],
      sc:
        (cols.scenario && f[cols.scenario]) ||
        item.summary ||
        `Sheet test case ${i + 1}`,
      pre: (cols.pre && f[cols.pre]) || "",
      act: (cols.steps && f[cols.steps]) || "",
      exp: (cols.expected && f[cols.expected]) || "",
      st: normalizeStatus(cols.status ? f[cols.status] : ""),
      area: inferArea(f, cols),
      section: item.section || null,
      src: {
        sheet_id: (artifact && artifact.spreadsheet_id) || "",
        gid: (artifact && artifact.gid) || null,
        row: item.row_index,
        sheet_tc_id: sheetTcId || null,
        fe_status_column: feColIndex >= 0 ? columnIndexToLetter(feColIndex) : null,
      },
      ev: "",
    };
  });
  return {
    cases,
    detected_columns: cols,
    fe_status_column_index: feColIndex,
    fe_status_column_letter:
      feColIndex >= 0 ? columnIndexToLetter(feColIndex) : null,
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
  const sectionLines = (artifact.sections_discovered || [])
    .slice(0, 8)
    .map(
      (s) =>
        `  - "${String(s.label).replace(/"/g, '\\"')}" (score: ${s.relevance_score ?? 0})`
    );
  return [
    "intake_command: from-sheet",
    `intake_subject: "${artifact.intake_subject}"`,
    `intake_mode: ${artifact.intake_mode}`,
    `sheet_fetch_complete: ${artifact.sheet_fetch_complete}`,
    `sources_read: ${JSON.stringify(artifact.sources_read)}`,
    `fetched_at: "${artifact.fetched_at}"`,
    "purification_applied: true",
    `selected_sections: ${JSON.stringify(artifact.selected_sections || [])}`,
    `section_selection_ambiguous: ${artifact.section_selection_ambiguous === true}`,
    `section_selection_reason: ${artifact.section_selection_reason || "n/a"}`,
    "sections_discovered:",
    ...(sectionLines.length ? sectionLines : ["  - (none)"]),
    "priority_counts:",
    `  p1_test_cases: ${p.p1_test_cases.length}`,
    `  p2_scope_points: ${p.p2_scope_points.length}`,
    `  p3_concepts_reasons: ${p.p3_concepts_reasons.length}`,
    `  p4_bug_status: ${p.p4_bug_status.length}`,
    "rows_skipped:",
    ...TIER_ORDER.map((t) => `  ${t}: ${artifact.rows_skipped[t] || 0}`),
    "section_filtered:",
    ...TIER_ORDER.map((t) => `  ${t}: ${(artifact.section_filtered || {})[t] || 0}`),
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

  // Column detection must not collide "Expected" with "Bug Status".
  const cols = detectTestCaseColumns(full.headers);
  if (cols.expected !== "Expected") {
    throw new Error("self-test: expected-column detection failed");
  }
  if (cols.status !== "Bug Status") {
    throw new Error("self-test: status-column detection failed");
  }
  if (columnIndexToLetter(0) !== "A" || columnIndexToLetter(27) !== "AB") {
    throw new Error("self-test: columnIndexToLetter failed");
  }
  if (
    normalizeStatus("PASS") !== "Passed" ||
    normalizeStatus("partilly passed") !== "Partially Passed" ||
    normalizeStatus("unable to test") !== "Unable To Test" ||
    normalizeStatus("n/a") !== "NA" ||
    normalizeStatus("") !== "To Do"
  ) {
    throw new Error("self-test: normalizeStatus failed");
  }
  if (
    matchDropdownValue("Partially Passed", [
      "To Do",
      "Passed",
      "partilly passed",
    ]) !== "partilly passed"
  ) {
    throw new Error("self-test: matchDropdownValue should match sheet spelling");
  }

  // FE/BE/UAT status split + divider/section detection.
  const splitRows = [
    [
      "Test Case ID",
      "Scenario to Test",
      "Expected Result",
      "BE Test Status",
      "FE Test Status",
      "UAT Status",
    ],
    ["", "Section A: campaign edit window", "", "", "", ""],
    ["TC_01", "Verify edit modal opens", "Modal opens", "", "Passed", ""],
  ];
  const splitArtifact = buildSheetIntakeArtifact({
    intakeSubject: "https://docs.google.com/spreadsheets/d/x/edit#gid=0",
    rows: splitRows,
    intakeMode: "full",
  });
  const splitCols = detectStatusColumns(splitArtifact.headers);
  if (splitCols.fe !== "FE Test Status" || splitCols.be !== "BE Test Status") {
    throw new Error("self-test: FE/BE status column split failed");
  }
  const mappedSplit = mapSheetCasesToTestCases(splitArtifact, {
    idPrefix: "SC",
  });
  const feCase = mappedSplit.cases.find((c) => c.src && c.src.row);
  if (!feCase || feCase.st !== "Passed") {
    throw new Error("self-test: FE status not mapped from FE column");
  }
  if (feCase.section !== "Section A: campaign edit window") {
    throw new Error("self-test: divider section not attached to case");
  }
  if (mappedSplit.fe_status_column_letter !== "E") {
    throw new Error("self-test: FE status column letter should be E");
  }

  const multiSectionRows = [
    [
      "TC ID",
      "Scenario to Test",
      "Expected Result",
      "Acceptance ",
      "BE Test Status",
      "FE Test Status",
    ],
    ["", "SMTP, spoofing and multiple options for email sender in campaigns"],
    [
      "TC_01",
      "Verify default sender email",
      "Default value is amber@amber.infeedo.com",
      "Yes",
      "Passed",
      "Passed",
    ],
    ["", "Filter + manual audience selection option only for One time campaigns"],
    [
      "TC_01",
      "Apply dynamic filter (e.g., country = India)",
      "Filtered audience list is displayed",
      "Yes",
      "",
      "To Do",
    ],
    [
      "TC_02",
      "Add specific individuals via search",
      "Selected individuals appear in Additional Audience",
      "Yes",
      "",
      "To Do",
    ],
  ];
  const multiSectionArtifact = buildSheetIntakeArtifact({
    intakeSubject: "https://docs.google.com/spreadsheets/d/demo/edit#gid=0",
    rows: multiSectionRows,
    intakeMode: "orchestrated",
    orchestrationContext:
      "acme-101 filter manual audience selection one time campaigns dynamic additional",
  });
  if (
    !multiSectionArtifact.selected_sections.includes(
      "Filter + manual audience selection option only for One time campaigns"
    )
  ) {
    throw new Error("self-test: section-first pick failed for matched heading");
  }
  if (multiSectionArtifact.priority_extracted.p1_test_cases.length !== 2) {
    throw new Error(
      `self-test: expected 2 P1 cases in matched section, got ${multiSectionArtifact.priority_extracted.p1_test_cases.length}`
    );
  }
  if (
    multiSectionArtifact.priority_extracted.p1_test_cases.some(
      (c) => c.summary.includes("default sender email")
    )
  ) {
    throw new Error("self-test: unrelated section cases leaked into matched section");
  }

  const contextOnlyRows = [
    ["Client", "Acme Corp"],
    ["Scope", "Dashboard refresh"],
    ["Notes", "Use staging env"],
  ];
  const contextOnlyArtifact = buildSheetIntakeArtifact({
    intakeSubject: "https://docs.google.com/spreadsheets/d/context-only/edit",
    rows: contextOnlyRows,
    intakeMode: "orchestrated",
    orchestrationContext: "Some task",
  });
  if (contextOnlyArtifact.priority_extracted.p1_test_cases.length !== 0) {
    throw new Error("self-test: context-only rows should not produce P1 cases");
  }
  if (contextOnlyArtifact.writeback_eligible !== false) {
    throw new Error("self-test: context-only sheet must not be writeback eligible");
  }
  if (contextOnlyArtifact.sheet_content_profile !== "context_only") {
    throw new Error("self-test: expected sheet_content_profile context_only");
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
  STATUS_VALUES,
  RETRY_TRIGGER_STATUS,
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
  columnIndexToLetter,
  detectStatusColumns,
  detectTestCaseColumns,
  normalizeStatus,
  matchDropdownValue,
  isDividerRow,
  attachSections,
  discoverSectionDividers,
  scoreSectionLabel,
  selectSectionsForContext,
  filterBucketBySection,
  inferArea,
  mapSheetCasesToTestCases,
  classifySheetWritebackEligibility,
  isSheetWritebackEligible,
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
