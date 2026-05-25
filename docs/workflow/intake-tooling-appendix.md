# Intake tooling appendix

**Graph enrichment:** merging purified Jira/Figma/Notion (and related) nodes into `docs/graph/` is **planned** via `yarn graphify:enrich` (`tools/graphify/enrich.js`); it is a **stub** until read-only MCP + merge logic are wired. Day-to-day graphs from **`yarn graphify` alone** stay code-only.

**Active:** `tools/intake/intakePurify.js` — baseline redaction for MCP / pasted intake text (`purifyText`, `purifyDeep`). Loader skills under `.cursor/skills/*-loader/` reference these patterns.

**Active:** `tools/intake/sheetIntake.js` — tier-capped Google Sheet extraction:

| Tier | Content | Caps (orchestrated / full) |
|------|---------|------------------------------|
| P1 | Test cases | 25 / 80 |
| P2 | Scope, points | 20 / 40 |
| P3 | Concepts, reasons | 15 / 30 |
| P4 | Bug status | 15 / 30 |

In **`orchestrated`** mode (`/t`), **all tiers (P1–P4)** are filtered to TASK keyword relevance before caps apply; unrelated rows are excluded. Output → `docs/workflow/sheet-intake.json` (schema: `docs/workflow/schemas/sheet-intake.schema.json`).

## `tools/intake/intakePurify.js` (canonical copy in repo)

Reference implementation (also inline for offline copy):

```javascript
"use strict";

const DEFAULT_MAX_CHARS = 8000;

const EMAIL_RE = /\b[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}\b/gi;
const BEARER_RE = /\bBearer\s+[A-Za-z0-9._-]{10,}\b/gi;
const STRIPE_RE = /\bsk_live_[0-9a-zA-Z]{10,}\b/g;
const AWS_RE = /\bAKIA[0-9A-Z]{16}\b/g;
const GH_PAT_RE = /\bghp_[0-9a-zA-Z]{20,}\b/g;

function clampString(s, maxChars) {
  if (s.length <= maxChars) return s;
  return `${s.slice(0, maxChars)}\n\n… [truncated at ${maxChars} chars]`;
}

function purifyText(text, opts = {}) {
  const maxChars = opts.maxChars ?? DEFAULT_MAX_CHARS;
  if (typeof text !== "string") return "";
  let out = text;
  out = out.replace(EMAIL_RE, "[redacted-email]");
  out = out.replace(BEARER_RE, "[redacted-bearer]");
  out = out.replace(STRIPE_RE, "[redacted-stripe]");
  out = out.replace(AWS_RE, "[redacted-aws]");
  out = out.replace(GH_PAT_RE, "[redacted-ghp]");
  out = out.replace(/\s+/g, " ").trim();
  return clampString(out, maxChars);
}

function purifyDeep(value, opts = {}) {
  const maxChars = opts.maxChars ?? DEFAULT_MAX_CHARS;
  if (value === null || value === undefined) return value;
  if (typeof value === "string") return purifyText(value, { maxChars });
  if (typeof value !== "object") return value;
  if (Array.isArray(value)) return value.map((v) => purifyDeep(v, opts));
  const out = {};
  for (const [k, v] of Object.entries(value)) {
    out[k] = purifyDeep(v, opts);
  }
  return out;
}

module.exports = { purifyText, purifyDeep, DEFAULT_MAX_CHARS };
// ESM: export { purifyText, purifyDeep, DEFAULT_MAX_CHARS };
```

## Related

- [intake-readonly-contract.md](intake-readonly-contract.md)
- [mcp-allowlist.md](mcp-allowlist.md)
