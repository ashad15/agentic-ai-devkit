---
description: Living log of AI workflow issues and fixes — read before /t, intake, MCP agents, and kit install
alwaysApply: false
---

# AI workflow learnings

Team-maintained record of problems that showed up while running Cursor agents, MCP tools, intake, and `ai-devkit` install. **Read this file before starting multi-step agent work** so the same mistakes are not repeated.

**Path:** `.cursor/rules/learning.md` (synced with kit via `agentic-kit install`).

---

## How to add an entry

When something goes wrong in a real run (failed handoff, wrong MCP tool, stale kit, intake gap, etc.):

1. Add a new `###` section under **Learnings** (newest first).
2. Use the template below — keep it short and actionable.
3. If the fix belongs in code or docs, link the PR/commit in **Follow-up**.
4. Open a PR or commit with the learning so the whole team gets it on the next `git pull` / `agentic-kit install`.

### Entry template

```markdown
### YYYY-MM-DD — Short title

**Context:** What workflow (e.g. `/t`, `/intake`, pr-review MCP, graphify, install).

**What happened:** One or two sentences — symptom, not a long story.

**Do instead:** Concrete steps agents and humans should take next time.

**Applies to:** planner | implementer | validator | reviewer | intake | MCP | install | all

**Follow-up:** Optional link to rule, skill, doc, or code change.
```

---

## Learnings

<!-- Add new entries below this line (newest first). -->

### 2026-05-28 — Visual parity equals logic parity (planning + implementation)

**Context:** `/t`, planner, implementer, validator, reviewer — any ticket with `figma_authoritative: true` or explicit Figma frames in scope (e.g. PMB-3045).

**What happened:** Work was planned and reviewed in phases that treated **route + payload** as “done” while **layout, header, split preview, and channel UI** were deferred to a later “visual” phase. The shipped screen looked like the old modal on a new URL; users reported complete mismatch with Figma despite passing build and functional checks.

**Do instead:**

- **Planner:** Add a **Definition of done** stating visual/design implementation has **equal importance** to logic. Pair logic and visual acceptance criteria in the **same** phase; do not sequence “Phase B functional, Phase C Figma” without explicit human deferral.
- **Implementer:** When replacing modal → page, rebuild **shell + form layout** from Figma in the **same PR** as routing and APIs—not `CampaignForm` inside a thin wrapper.
- **Validator / reviewer:** Reject handoffs that pass logic-only checks. Require visual AC or Figma frame evidence (`145:33963`, `146:29691`, etc.). `yarn build` ≠ design complete.
- **Test-case writer:** Include UI structure steps (header pattern, column split, control type), not only “navigate to URL” and “save.”

**Applies to:** planner | implementer | reviewer | validator | testCaseWriter | all

**Follow-up:** `docs/workflow/plans/pmb-3045-other-channel-plug-n-play.md` (Definition of done section), `.cursor/rules/learning.md`

---

### 2026-05-28 — Modal-to-page Figma needs form refactor, not only a route

**Context:** `/t`, PMB-3045 plug & play setup (Figma Plug n Play v2).

**What happened:** A new full-screen route and thin page wrapper shipped, but `CampaignForm` stayed the old modal body (STATUS inside form, bordered channel blocks, ~1040px width). Users reported the screen still did not match Figma.

**Do instead:** Treat modal → page as **logic + visual** together (see learning “Visual parity equals logic parity”). Rebuild header, split layout, channel control, and section order per in-scope Figma frames in the same delivery as the route—not as a follow-up phase.

**Applies to:** planner | implementer | reviewer | validator | all

**Follow-up:** `docs/workflow/figma-intake.json` (frames `146:29691`, `145:33963`), `PlugAndPlaySetupPage.jsx`, `CampaignForm.jsx`

---

### 2026-05-28 — Plug & play setup: navigate with campaign id, not table rows

**Context:** Implementer — `PlugAndPlay.jsx`, `ViewCampaignInfo.jsx`, `PlugAndPlaySetupPage.jsx`.

**What happened:** `history.push` passed formatted listing rows (`scheduled_at` display strings, React nodes). Setup skipped API refetch, showed “Campaign not found,” or broke transforms.

**Do instead:** Push `getPlugAndPlaySetupPath(id)` with **no state**, or pass **raw API campaign** only. In transforms, prefer `scheduled_at_raw` over display `scheduled_at`. Never use `transformPlugAndPlayTableData` output as edit payload.

**Applies to:** implementer | reviewer | all

**Follow-up:** `navigateToSetupPage` in `PlugAndPlay.jsx`, `transformCampaignForPlugAndPlaySetup` in `utils/helper.js`

---

### 2026-05-28 — Bound menu handlers: selection may be 2nd argument, not 3rd

**Context:** Plug & play table actions (`Menu` `onApply` with `fn.bind(null, { rawCampaign, formattedRow })`).

**What happened:** Handler read only the 3rd parameter as `selected`; design-system menu often passes selection as the **2nd** arg after bound context. “Edit setup” from the ⋮ menu did nothing.

**Do instead:** Resolve menu selection as: use 3rd arg if it is a non-empty array, else 2nd arg. Mirror working patterns in `CampaignTable.jsx` before shipping table actions.

**Applies to:** implementer | reviewer | all

**Follow-up:** `onTableActionClick` in `PlugAndPlay.jsx`

---

### 2026-05-28 — Full-page dashboard routes need layout hooks like siblings

**Context:** New `ProtectedRoute` for plug & play setup page.

**What happened:** Page navigated but content looked missing or cramped because `toggleHeadRoom(false)` was not called (unlike `ViewCampaignInfo` / `CreateCampaign`).

**Do instead:** On setup page mount: `dispatch(toggleHeadRoom(false))`; restore on unmount. Copy breadcrumb / `active_page_url` behavior from an existing full-page campaign route when breadcrumbs apply.

**Applies to:** implementer | all

**Follow-up:** `PlugAndPlaySetupPage.jsx`, `ViewCampaignInfo.jsx` (`CommonActions.toggleHeadRoom`)

---

### 2026-05-28 — Lazy routes from reusable-snippets: imports and React dedupe

**Context:** `App.js` lazy `PlugAndPlaySetupPage`; dashboard blank / `useState` null errors.

**What happened:** Wrong `ModalHelper` path from `PlugAndPlaySetupContent` (`../../../../helper/` vs `../../helpers/`) broke the chunk; duplicate React worsened runtime errors when the new route loaded.

**Do instead:** Match imports to sibling RS components (e.g. `PlugAndPlay.jsx` → `../../helpers/ModalHelper`). After new lazy routes, run `yarn build`. Keep Vite `resolve.dedupe: ['react', 'react-dom']`; clear `node_modules/.vite` if hooks fail in dev.

**Applies to:** implementer | all

**Follow-up:** `vite.config.js`, `PlugAndPlaySetupContent.jsx`

---

### 2026-05-28 — Stabilizing dashboard: fix root cause before reverting the route

**Context:** PMB-3045 — full-screen setup reverted to modal to unblock dashboard.

**What happened:** Rollback restored `SetupModal` for all entry points; users thought Figma full-page work was missing even after the crash was fixed.

**Do instead:** Prefer narrow fixes (import path, dedupe, smoke test) over removing the route. If route is temporarily disabled, document expected UI in handoff/test plan and re-enable in the same PR when safe.

**Applies to:** implementer | planner | reviewer | all

**Follow-up:** `App.js`, `docs/workflow/test-cases.json`

---

### 2026-05-28 — Reusable-snippets routes must exist in every host app

**Context:** PMB-3045 Dashboard + Admin Panel parity.

**What happened:** Dashboard `App.js` registered `/dashboard/campaign/plug-and-play/setup/:campaign_id`; admin path `/admin-panel/clients/:client_id/plug-and-play/setup/:campaign_id` could 404 if admin router was not updated.

**Do instead:** When ticket spans Dashboard and Admin Panel, grep both apps for `viewCampaignInfo` / plug & play patterns and register the same setup route in each host. Block admin AC until admin route is verified.

**Applies to:** planner | implementer | validator | all

**Follow-up:** `getPlugAndPlaySetupPath` in `utils/helper.js`

---

### 2026-05-28 — Plug & play optional channels are client-gated (not a UI bug)

**Context:** QA — Slack / Microsoft Teams / Google Chat vs Figma mock.

**What happened:** Channels missing in setup because `supported_channels.helpdesk` did not include them; Figma often shows all channels enabled.

**Do instead:** QA with a client that has those channels active. Plan and tests should state env/data preconditions; do not file visual bugs when channels are correctly hidden by `usePlugAndPlayClientChannels`.

**Applies to:** planner | testCaseWriter | reviewer | all

**Follow-up:** `usePlugAndPlayClientChannels.js`, `plugAndPlayChannelHelpers.js`

---

### 2026-05-24 — MCP tools looked outdated after kit update

**Context:** `pr-review-agent` / `oss-audit-agent` after moving to `ai-devkit`.

**What happened:** New MCP tools (e.g. `write_pr_review_task_file`) did not appear in Cursor; `~/.cursor/mcp.json` had empty `mcpServers` or still pointed at an old Python/uv path.

**Do instead:** Configure MCP in `~/.cursor/mcp.json` (global CLI: `"command": "pr-review-agent", "args": ["mcp"]`). After `git pull`, run `npm install -g .` in the kit repo if using global bins, then **restart Cursor** or reload the server in Settings → MCP. Verify with `pr-review-agent --help` and the tool list in MCP settings.

**Applies to:** MCP | install | all

**Follow-up:** [docs/PR_REVIEW_SETUP.md](../../docs/PR_REVIEW_SETUP.md)

---

### 2026-05-24 — Planner handoff rejected without graph evidence

**Context:** `/t` pipeline — planner stage.

**What happened:** Validator rejected handoff with `needs_info` because `evidence_refs` had no `graph_query` / `query_id` after structural planning used only `Grep`/`Read`.

**Do instead:** For impact, routes, redux, API callers, or feature scope, run `yarn graphify:query` first (see `graph-first` rule). Paste the printed `query_id` into `evidence_refs` as `{ "kind": "graph_query", "ref": "q:..." }`. Regenerate graph if `docs/graph/index.json` is older than 24h.

**Applies to:** planner | validator | all

**Follow-up:** [.cursor/rules/graph-first.mdc](graph-first.mdc), [.cursor/skills/graph-query/SKILL.md](../skills/graph-query/SKILL.md)

---

### 2026-05-24 — Shallow Figma fetch for UI work

**Context:** `/t`, `/intake`, Jira tickets with Figma links.

**What happened:** Agent fetched only the root Figma node; layout/spec gaps caused wrong UI implementation.

**Do instead:** Run **figma-design-spec-loader** deep fetch for every in-scope section/frame before planning. Set `figma_deep_fetch_complete: true` in intake output. Reuse `/intake` in the same thread only when the root URL matches and deep fetch already completed.

**Applies to:** intake | planner | implementer | all

**Follow-up:** [.cursor/skills/figma-design-spec-loader/SKILL.md](../skills/figma-design-spec-loader/SKILL.md), [AGENTS.md](../../AGENTS.md) (READ-ONLY INTAKE)

---
