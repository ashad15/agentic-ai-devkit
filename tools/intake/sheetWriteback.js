"use strict";

/**
 * Human-gated Google Sheet write-back PLANNER.
 *
 * Reads docs/workflow/test-cases/<task_id>-test-case.json (validator output) plus
 * docs/workflow/intake/<task_id>-sheet-intake.json and emits
 * docs/workflow/writeback/<task_id>-sheet-writeback.plan.json.
 *
 * The actual mutation is performed only AFTER a human approves the plan's
 * `approval_token` in chat, at which point the Google-Sheets MCP write tools
 * (gs_write_values / write_range / append_rows) are invoked against the listed
 * ranges. Policy: docs/workflow/intake/mcp-allowlist.md, skill: google-sheet-writeback.
 *
 * No network access, no credentials required to build a plan.
 */

import fs from "fs";
import path from "path";
import crypto from "crypto";
import { fileURLToPath } from "url";
import {
  STATUS_VALUES,
  RETRY_TRIGGER_STATUS,
  columnIndexToLetter,
  detectStatusColumns,
  detectTestCaseColumns,
  matchDropdownValue,
  isSheetWritebackEligible,
} from "./sheetIntake.js";
import {
  normalizeTaskId,
  testCasePath,
  sheetIntakePath,
  writebackPlanPath,
} from "./workflowPaths.js";

const __filename = fileURLToPath(import.meta.url);
const REPO_ROOT = path.resolve(path.dirname(__filename), "..", "..");

const PLAN_SCHEMA_VERSION = "1.0.0";

function resolvePaths(argv) {
  const args = argv.slice(2);
  const tidIdx = args.indexOf("--task-id");
  const taskId = tidIdx >= 0 ? normalizeTaskId(args[tidIdx + 1]) : null;
  if (!taskId) {
    return {
      taskId: null,
      testCases: null,
      sheetIntake: null,
      plan: null,
    };
  }
  return {
    taskId,
    testCases: testCasePath(taskId),
    sheetIntake: sheetIntakePath(taskId),
    plan: writebackPlanPath(taskId),
  };
}

function readJson(p) {
  if (!fs.existsSync(p)) return null;
  return JSON.parse(fs.readFileSync(p, "utf8"));
}

function a1Range(sheetName, colLetter, row) {
  const cell = `${colLetter}${row}`;
  return sheetName ? `${sheetName}!${cell}` : cell;
}

// Statuses that are meaningful to push back to the sheet FE column.
// "To Do" / "In Progress" stay local until validation reaches a verdict.
const TERMINAL_STATUSES = [
  "Passed",
  "Failed",
  "Partially Passed",
  "Unable To Test",
  "NA",
];

const norm = (s) => String(s || "").trim().toLowerCase();

/**
 * Build the human-gated write-back plan.
 *
 * - Sheet-seeded cases (have `src.row`) → FE-status cell update on the SOURCE tab.
 *   Only the FE status column is touched (never BE / UAT).
 * - Agent-generated engineering cases (no `src`, `kind: "engineering"`) → appends
 *   to the Engineering TCs tab (created if missing), under a section divider,
 *   de-duplicated against scenarios already present on that tab.
 */
function buildWritebackPlan(testCasesDoc, sheetIntake, opts = {}) {
  const cases = (testCasesDoc && testCasesDoc.cases) || [];
  const sheetOriginEligible =
    testCasesDoc?.sheet_origin?.writeback_eligible === true;
  const intakeEligible = isSheetWritebackEligible(sheetIntake);
  const writeback_eligible = sheetOriginEligible || intakeEligible;
  const writeback_eligible_reason =
    testCasesDoc?.sheet_origin?.writeback_eligible_reason ||
    sheetIntake?.writeback_eligible_reason ||
    (writeback_eligible
      ? "Acceptance test-case matrix detected"
      : "Sheet is context-only or not a test-case matrix — no write-back");

  if (!writeback_eligible) {
    return {
      schema_version: PLAN_SCHEMA_VERSION,
      generated_at: new Date().toISOString(),
      status: "SKIPPED_NOT_ELIGIBLE",
      approval_token: null,
      writeback_eligible: false,
      writeback_eligible_reason,
      spreadsheet_id:
        (sheetIntake && sheetIntake.spreadsheet_id) ||
        testCasesDoc?.sheet_origin?.spreadsheet_id ||
        "",
      counts: { updates: 0, appends: 0, skipped: cases.length, unmapped: 0 },
      updates: [],
      appends: [],
      skipped: cases.map((c) => ({
        case_id: c.id,
        reason: "sheet not a test-case matrix (context-only intake)",
      })),
      unmapped: [],
      notes: [
        "Write-back skipped: sheet lacks acceptance test-case matrix (P1 + test headers + FE status column).",
        "Do not show STEP 5 Update Google Sheet AskQuestion for this build.",
      ],
    };
  }

  const headers = (sheetIntake && sheetIntake.headers) || [];
  const cols = detectTestCaseColumns(headers);
  const statusCols = detectStatusColumns(headers);
  const feHeaderIdx = statusCols.fe
    ? headers.indexOf(statusCols.fe)
    : statusCols.generic
      ? headers.indexOf(statusCols.generic)
      : -1;
  const remarkHeaderIdx =
    cols.remark && headers.indexOf(cols.remark) >= 0
      ? headers.indexOf(cols.remark)
      : -1;

  const sheetName = (sheetIntake && sheetIntake.sheet_name) || opts.sheetName || null;
  const spreadsheetId =
    (sheetIntake && sheetIntake.spreadsheet_id) || opts.spreadsheetId || "";
  const gid = (sheetIntake && sheetIntake.gid) || opts.gid || null;

  // FE status column: per-case hint wins, else detected FE/generic column.
  const detectedFeLetter =
    opts.feStatusColumnLetter ||
    (feHeaderIdx >= 0 ? columnIndexToLetter(feHeaderIdx) : null);
  const detectedRemarkLetter =
    opts.remarkColumnLetter ||
    (remarkHeaderIdx >= 0 ? columnIndexToLetter(remarkHeaderIdx) : null);

  // Live dropdown values (read off the sheet by the agent) take precedence so the
  // written value matches the cell's data validation; else the canonical set.
  const dropdownValues =
    (opts.dropdownValues && opts.dropdownValues.length
      ? opts.dropdownValues
      : sheetIntake && sheetIntake.fe_status_dropdown) || STATUS_VALUES;

  const engineeringSheet = opts.engineeringSheet || "Engineering TCs";
  const existingEng = (opts.existingEngineeringScenarios || []).map(norm);

  const updates = [];
  const appends = [];
  const skipped = [];
  const unmapped = [];
  const partial_remark_cases = [];
  let retryTriggered = false;

  /** Remark column text for every terminal status — `remark` wins, else `ev`. */
  const resolveRemark = (c, status) => {
    if (!TERMINAL_STATUSES.includes(status)) return null;
    const text = String(c.remark || c.ev || "").trim();
    if (status === "Partially Passed" && !text) {
      partial_remark_cases.push({
        case_id: c.id,
        reason: "Partially Passed requires remark (set remark or ev in test-case JSON)",
      });
    }
    return text || null;
  };

  for (const c of cases) {
    const status = c.st || "To Do";
    if (status === RETRY_TRIGGER_STATUS) retryTriggered = true;
    const row = c.src && c.src.row;
    const feLetter = (c.src && c.src.fe_status_column) || detectedFeLetter;
    const remarkText = resolveRemark(c, status);

    if (row && feLetter) {
      if (!TERMINAL_STATUSES.includes(status)) {
        skipped.push({ case_id: c.id, reason: `non-terminal status (${status})` });
        continue;
      }
      const updateOp = {
        case_id: c.id,
        sheet_tc_id: (c.src && c.src.sheet_tc_id) || null,
        target_sheet: sheetName,
        row,
        range: a1Range(sheetName, feLetter, row),
        column: feLetter,
        new_status: status,
        sheet_value: matchDropdownValue(status, dropdownValues),
        evidence: c.ev || "",
        remark: remarkText,
        area: c.area || null,
      };
      if (detectedRemarkLetter && remarkText) {
        updateOp.remark_range = a1Range(sheetName, detectedRemarkLetter, row);
        updateOp.remark_column = detectedRemarkLetter;
        updateOp.remark_value = remarkText;
      }
      updates.push(updateOp);
    } else if (!row) {
      const isDup = existingEng.includes(norm(c.sc));
      const op = {
        case_id: c.id,
        kind: c.kind || "engineering",
        target_sheet: engineeringSheet,
        section: c.section || opts.divider || null,
        scenario: c.sc || "",
        preconditions: c.pre || "",
        steps: c.act || "",
        expected: c.exp || "",
        status,
        sheet_value: matchDropdownValue(status, dropdownValues),
        remark: remarkText,
        area: c.area || null,
      };
      if (remarkText) {
        op.remark_value = remarkText;
      }
      if (isDup) {
        skipped.push({ case_id: c.id, reason: "duplicate of existing engineering case" });
      } else {
        appends.push(op);
      }
    } else {
      unmapped.push({
        case_id: c.id,
        reason: "no FE status column detected in sheet-intake headers",
      });
    }
  }

  const engineeringDivider =
    opts.divider ||
    appends.find((a) => a.section)?.section ||
    (testCasesDoc && testCasesDoc.task_id) ||
    "Engineering edge cases";

  const approvalToken = `wb-${crypto.randomBytes(4).toString("hex")}`;

  return {
    schema_version: PLAN_SCHEMA_VERSION,
    generated_at: new Date().toISOString(),
    status: "PENDING_HUMAN_APPROVAL",
    approval_token: approvalToken,
    writeback_eligible: true,
    writeback_eligible_reason,
    spreadsheet_id: spreadsheetId,
    gid,
    source_sheet: sheetName,
    fe_status_column: detectedFeLetter,
    remark_column: detectedRemarkLetter,
    remark_header: cols.remark || null,
    partial_remark_cases,
    partial_remark_required:
      partial_remark_cases.length > 0 ||
      (cases.some((c) => c.st === "Partially Passed") &&
        !detectedRemarkLetter),
    other_status_columns_never_touched: {
      be: statusCols.be || null,
      uat: statusCols.uat || null,
    },
    recommended_dropdown_values: STATUS_VALUES,
    resolved_dropdown_values: dropdownValues,
    detected_columns: cols,
    engineering_tab: {
      name: engineeringSheet,
      create_if_missing: true,
      divider: engineeringDivider,
      dedupe: "skip appends whose scenario already exists on the tab",
    },
    retry_required: retryTriggered,
    counts: {
      updates: updates.length,
      appends: appends.length,
      skipped: skipped.length,
      unmapped: unmapped.length,
    },
    updates,
    appends,
    skipped,
    unmapped,
    notes: [
      "This plan is NOT applied. No sheet was modified.",
      "Orchestrator STEP 5 AskQuestion (Update Google Sheet / Skip) applies only when writeback_eligible is true.",
      "Only the FE status and remark columns are updated; BE/UAT columns are never written.",
      "All terminal-status rows write remark_column when detected; value from case remark or ev.",
      "partial_remark_required=true blocks apply until remarks are filled or user edits test-case JSON.",
      "retry_required=true means at least one FE case is Failed -> re-implement loop.",
      "Engineering appends: ensure a section divider row, set the FE-status dropdown, dedupe against existing rows.",
    ],
  };
}

function printSummary(plan) {
  const lines = [
    "sheet_writeback_plan:",
    `  writeback_eligible: ${plan.writeback_eligible === true}`,
    `  writeback_eligible_reason: ${plan.writeback_eligible_reason || "(none)"}`,
    `  status: ${plan.status}`,
    `  approval_token: ${plan.approval_token}`,
    `  spreadsheet_id: ${plan.spreadsheet_id || "(unknown — set sheet intake artifact)"}`,
    `  source_sheet: ${plan.source_sheet || "(default first sheet)"}`,
    `  fe_status_column: ${plan.fe_status_column || "(not detected)"}`,
    `  engineering_tab: ${plan.engineering_tab.name} (create_if_missing=${plan.engineering_tab.create_if_missing})`,
    `  engineering_divider: ${plan.engineering_tab.divider}`,
    `  retry_required: ${plan.retry_required}`,
    `  updates(FE only): ${plan.counts.updates}`,
    `  appends(engineering): ${plan.counts.appends}`,
    `  skipped: ${plan.counts.skipped}`,
    `  unmapped: ${plan.counts.unmapped}`,
    "  human_gate: writes require explicit approval of approval_token in chat",
  ];
  if (!plan.fe_status_column && plan.counts.updates === 0 && plan.counts.appends) {
    lines.push(
      "  warning: no FE status column detected; only engineering appends are planned"
    );
  }
  console.log(lines.join("\n"));
}

function runSelfTest() {
  const sheetIntake = {
    spreadsheet_id: "abc123",
    gid: "0",
    sheet_name: "Acceptance Test Cases",
    writeback_eligible: true,
    writeback_eligible_reason: "2 acceptance test case(s); test-case headers and FE status column detected",
    headers: [
      "Test Case ID",
      "Scenario to Test",
      "Expected Result",
      "BE Test Status",
      "FE Test Status",
      "UAT Status",
      "Remark",
    ],
    priority_extracted: { p1_test_cases: [{ row_index: 5 }, { row_index: 6 }] },
  };
  const testCasesDoc = {
    task_id: "demo-task",
    sheet_origin: { writeback_eligible: true },
    cases: [
      {
        id: "SC-01",
        kind: "acceptance",
        st: "Passed",
        ev: "Verified statically",
        area: "FE",
        src: {
          sheet_id: "abc123",
          gid: "0",
          row: 5,
          sheet_tc_id: "TC_01",
          fe_status_column: "E",
        },
      },
      {
        id: "SC-02",
        kind: "acceptance",
        st: "To Do",
        src: { sheet_id: "abc123", gid: "0", row: 6, fe_status_column: "E" },
      },
      {
        id: "SC-03",
        kind: "acceptance",
        st: "Failed",
        area: "FE",
        src: { sheet_id: "abc123", gid: "0", row: 7, fe_status_column: "E" },
      },
      {
        id: "EC-01",
        kind: "engineering",
        st: "Passed",
        sc: "New edge case",
        act: "do x",
        exp: "y",
        area: "FE",
        section: "Section A",
      },
      {
        id: "EC-02",
        kind: "engineering",
        st: "Passed",
        sc: "Duplicate scenario",
        area: "FE",
        section: "Section A",
      },
    ],
  };
  const plan = buildWritebackPlan(testCasesDoc, sheetIntake, {
    existingEngineeringScenarios: ["Duplicate scenario"],
  });
  if (plan.fe_status_column !== "E") {
    throw new Error(`self-test: FE column should be E, got ${plan.fe_status_column}`);
  }
  if (plan.counts.updates !== 2) {
    throw new Error(
      `self-test: expected 2 FE updates (Passed+Failed), got ${plan.counts.updates}`
    );
  }
  const u = plan.updates.find((x) => x.case_id === "SC-01");
  if (!u || u.range !== "Acceptance Test Cases!E5") {
    throw new Error("self-test: FE update should target E5 on source sheet");
  }
  if (!u.remark_range || u.remark_value !== "Verified statically") {
    throw new Error(
      "self-test: Passed FE case must write remark column from ev/remark"
    );
  }
  if (!plan.retry_required) {
    throw new Error("self-test: a Failed FE case must set retry_required");
  }
  if (plan.counts.appends !== 1) {
    throw new Error(
      `self-test: expected 1 engineering append after dedupe, got ${plan.counts.appends}`
    );
  }
  if (plan.appends[0].target_sheet !== "Engineering TCs") {
    throw new Error("self-test: engineering append must target the Engineering tab");
  }
  if (plan.status !== "PENDING_HUMAN_APPROVAL" || !plan.approval_token) {
    throw new Error("self-test: plan must be gated with an approval token");
  }

  const contextOnlyIntake = {
    spreadsheet_id: "ctx-only",
    writeback_eligible: false,
    writeback_eligible_reason: "No acceptance test-case matrix",
    headers: ["Client", "Notes"],
    priority_extracted: { p1_test_cases: [] },
  };
  const skippedPlan = buildWritebackPlan(
    { ...testCasesDoc, sheet_origin: { writeback_eligible: false } },
    contextOnlyIntake
  );
  if (skippedPlan.status !== "SKIPPED_NOT_ELIGIBLE") {
    throw new Error("self-test: context-only sheet must skip write-back plan");
  }
  if (skippedPlan.writeback_eligible !== false) {
    throw new Error("self-test: skipped plan must set writeback_eligible false");
  }

  return plan;
}

function main(argv) {
  const args = argv.slice(2);
  const paths = resolvePaths(argv);

  if (args.includes("--self-test")) {
    runSelfTest();
    console.log("sheetWriteback self-test OK");
    return;
  }

  if (args.includes("--check")) {
    const planPath =
      paths.plan ||
      (args.includes("--plan-path") ? args[args.indexOf("--plan-path") + 1] : null);
    if (!planPath) {
      console.error("Usage: --check --task-id <task_id>");
      process.exit(1);
    }
    const plan = readJson(planPath);
    if (!plan) {
      console.error(`No plan at ${planPath}. Run with --plan --task-id <task_id> first.`);
      process.exit(1);
    }
    if (plan.status !== "PENDING_HUMAN_APPROVAL" && plan.status !== "APPROVED") {
      console.error(`Unexpected plan status: ${plan.status}`);
      process.exit(1);
    }
    printSummary(plan);
    return;
  }

  // Default: --plan (requires --task-id)
  if (!paths.taskId || !paths.testCases) {
    console.error(
      "Usage: node sheetWriteback.js --plan --task-id <task_id> | --check --task-id <task_id> | --self-test"
    );
    process.exit(1);
  }

  const testCasesDoc = readJson(paths.testCases);
  if (!testCasesDoc) {
    console.error(
      `Missing ${paths.testCases}. Run testCaseWriter/validator first.`
    );
    process.exit(1);
  }
  const sheetIntake = readJson(paths.sheetIntake);
  if (!sheetIntake) {
    console.error(
      `Warning: ${paths.sheetIntake} not found — row/column mapping for updates will be empty (appends only).`
    );
  }
  const plan = buildWritebackPlan(testCasesDoc, sheetIntake);
  fs.mkdirSync(path.dirname(paths.plan), { recursive: true });
  fs.writeFileSync(paths.plan, `${JSON.stringify(plan, null, 2)}\n`, "utf8");
  printSummary(plan);
  console.log(`\nplan_written: ${path.relative(REPO_ROOT, paths.plan)}`);
  console.log(
    "next: orchestrator STEP 5 AskQuestion (Update Google Sheet / Skip) — only when plan.writeback_eligible is true."
  );
}

export { buildWritebackPlan, a1Range, runSelfTest, resolvePaths, writebackPlanPath };

const isMain = process.argv[1] === fileURLToPath(import.meta.url);
if (isMain) {
  try {
    main(process.argv);
  } catch (err) {
    console.error(err.message || err);
    process.exit(1);
  }
}
