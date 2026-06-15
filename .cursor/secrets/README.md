# Local secrets (not in repo)

Credentials for MCP intake live on your machine only. Never commit JSON keys or paste them into chat.

## Google Sheets service account

Used by `@xmqywxkris/google-sheets-mcp` for read + human-gated write-back.

| Item | Value |
|------|-------|
| Key file | `~/.cursor/secrets/google-sheets-sa.json` |
| MCP env | `GOOGLE_SERVICE_ACCOUNT_KEY` → absolute path to that file |
| MCP config | `~/.cursor/mcp.json` under the Google Sheets server entry |

### Setup

1. Create a Google Cloud service account with Sheets API access; download the JSON key.
2. Save it as `~/.cursor/secrets/google-sheets-sa.json` (create the directory if needed).
3. In `~/.cursor/mcp.json`, set `GOOGLE_SERVICE_ACCOUNT_KEY` to the file's absolute path.
4. Share each target spreadsheet with the service account `client_email` (**Editor** if write-back will update FE status cells).

### Public-sheet fallback (read-only)

When MCP is unavailable, orchestrated intake may use:

```bash
node tools/intake/sheetIntake.js --url "<sheet-url>" [--context "<task text>"]
```

This does not replace MCP for private sheets or write-back.
