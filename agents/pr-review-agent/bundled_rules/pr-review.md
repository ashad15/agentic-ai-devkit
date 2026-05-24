---
description: Team PR checklist — stability, performance, risk, code quality, bugs & breaking changes (region-aware APIs)
alwaysApply: false
---

# PR review — stability, performance, risk, code quality

Use with **`pr-review-diff-only`**: review **only** `git diff master...HEAD`. Think like a **production owner**.

---

## Stability (will this break prod?)

- **Null/undefined:** new optional chaining on API payloads; guard empty arrays/objects before `.map` / destructuring.
- **Async:** loading/error states for new fetches; no unhandled promise rejections; cancel in-flight requests if the file already uses cancel tokens.
- **State:** Redux updates immutable; no mutating `state` or props; `useEffect` deps correct — flag missing deps that cause stale closures or infinite loops.
- **Routes:** new/changed `ProtectedRoute` / `ModuleWrapper` paths; `Switch` order (specific before broad prefixes).
- **Permissions:** `hasModulePermission`, `checkPermissions`, `pagewiseAccessAvailable`, `PERMISSION_KEYS` — no UI exposed without matching checks.
- **Regressions:** removed exports, renamed action types — reducers and `case` branches updated; check `_RS` re-exports in `Types.js`.

## Performance (will this hurt users?)

- **Re-renders:** new context/store subscriptions; `connect` or `useSelector` without narrow selectors; inline objects/functions passed to memoized children.
- **Lists/tables:** large lists without pagination/virtualization when the file pattern expects it; expensive work inside render instead of `useMemo`/`useCallback` where peers do.
- **Effects:** `useEffect` firing on every render due to unstable deps; duplicate API calls on mount (strict mode double-mount in dev).
- **Bundles:** heavy new imports in hot paths; prefer lazy `import()` if `App.js` / module wrappers already lazy-load peers.

## Risk (blast radius & rollout)

- **Shared files:** `src/actions/`, `src/reducers/`, `PermissionHelper.js`, `App.js`, `ModuleWrapper.js`, `src/constants/permissionKeys` — treat as **high risk**.
- **GitNexus** (if available): `gitnexus detect-changes`; `gitnexus impact "File:…"` upstream on edited shared files; flag **CRITICAL** without test plan.
- **Feature flags / client_params:** new behavior gated consistently with `client_params` / `requiredFlags` patterns.
- **API contracts:** changed request/response shapes; coordinate with backend or version the call.
- **Migrations:** data shape or session/localStorage keys — backward compatibility or migration noted in PR.
- **Design system:** new/changed/removed props on `design-system` components (or wrappers that forward to them) — blast radius is **all parent call sites** in this repo (and `reusable-snippets` if the submodule/design-system version changes).

## Code quality & maintainability

- **Naming:** unclear intent (variables, handlers, components); prefer names that match domain language in the file.
- **DRY:** duplicate logic in the diff — suggest extract to shared helper/hook if the same file or module already has a pattern.
- **Dead code:** unused imports, unreachable branches, commented-out blocks, exports nothing imports — remove in the PR or justify.
- **Size:** functions or components growing past **~40 lines** in new/changed code — flag for split unless the file’s existing style is already monolithic.
- **Coupling:** tight coupling to unrelated modules; logic that belongs in a hook, util, or reducer but is inlined in UI — poor modularization.
- **Clean code:** deep nesting, magic numbers/strings, mixed concerns (fetch + transform + render in one block) without matching local conventions.

## Bugs & breaking changes

### Region must be set before any API call

Multi-region users rely on `localStorage` region URLs (`current_region_url`, `current_region_re_url`, `current_region_ce_url`, `current_region_qab_url`) set **before** authenticated dashboard calls. `_axios` / `cachedAxios` resolve `baseURL` from these keys in `src/helper/Axios.js` (`getBaseURL`).

**Established flow (do not bypass in new code):**

1. **Login / SecureLogin:** `SetRegion` → `getRegionForApi` → `updateCurrentRegionURLSInLocalStorage` **before** token-based dashboard APIs.
2. **Init (`src/components/initialisation/Init.js`):** `setInitialVariables` → if `decoded_profile.region !== config.default_region`, `getURLForRegionForApi` + `updateCurrentRegionURLSInLocalStorage` **before** downstream init fetches.
3. **Onboarding / similar:** same `getURLForRegionForApi` + `updateCurrentRegionURLSInLocalStorage` pattern when profile region ≠ default.

### No static API base URL (region-aware calls only)

**Policy:** Do **not** pin a global or static dashboard API host in application code. Region-specific hosts come from `localStorage` (`current_region_url`, `current_region_re_url`, `current_region_ce_url`, `current_region_qab_url`) and are applied by `_axios` / `cachedAxios` interceptors via `getBaseURL()` in `src/helper/Axios.js`.

**Do (correct pattern):**

- Use `_axios` / `cachedAxios` with a **path only** (e.g. ` _axios.get('/v3/foo')`) so the interceptor sets `baseURL` from the correct regional key.
- Ensure region URLs are written (login / Init flow above) **before** those calls for non-default regions.

**Do not (flag in diff):**

| Anti-pattern | Verdict |
|--------------|---------|
| `axios.create({ baseURL: config.url })` or `baseURL: 'https://api…'` for dashboard APIs | **Blocker** |
| `fetch(\`${config.url}/v3/...\`)` or any full absolute URL to the dashboard API | **Blocker** |
| Per-request `baseURL: config.url` / `config.re_url` / hard-coded host to bypass interceptors | **Blocker** |
| New helper that builds API URLs from `config.url` instead of `_axios` | **Blocker** |
| Default export / constant used as API host across modules | **Important** — consolidate on `_axios` |

**Allowed exceptions (must be explicit in PR):**

- Region **bootstrap** before `localStorage` is set (`getRegionForApi`, `service_region`, paths in `Axios.js` allowlists).
- Non-dashboard hosts (CDN, Zendesk, analytics, design-system assets, third-party SDKs).

**Reviewer checks:** grep the diff for `config.url`, `config.re_url`, `config.ce_url`, `config.aia_url`, `baseURL:`, and `https://api`. If it is a dashboard call, it should go through `_axios` / `cachedAxios` after region setup — not a static base.

### Region timing & race conditions

**Flag as blocker in the diff when:**

- New `useEffect`, `componentDidMount`, hooks, or action dispatches call `_axios` / `cachedAxios` **without** waiting for region resolution (e.g. fires on first render while `current_region_url` is still unset for non-default regions).
- API runs in a child route/module **before** `Init` (or login flow) has finished region setup for the session.
- Region setup is skipped, duplicated incorrectly, or `localStorage.removeItem('current_region_url')` races with concurrent requests.
- Static base URL or `config.url` used for a dashboard API instead of region-aware `_axios` (see **No static API base URL** above).

**Reviewer checks:** trace call order in changed files — region URL write → then API read. Cross-region smoke test should be in PR test plan when auth/init paths change.

### Dashboard APIs: `/v1/`, `/v2/`, and `/v3/` (region-first)

**Policy:** New or changed dashboard HTTP calls may use **`/v1/`**, **`/v2/`**, or **`/v3/`** — pick the version that matches the backend contract. Version choice is **not** a blocker.

**Non-negotiable (same for every version):**

1. **Region before API** — Do **not** call `/v1/`, `/v2/`, or `/v3/` dashboard endpoints until region URLs are set (`updateCurrentRegionURLSInLocalStorage` via login / `Init` / onboarding flow). This is especially critical for **v1 and v2** calls, which often run early in auth/onboarding.
2. **No static base URL** — Use `_axios` / `cachedAxios` with a **path only**; `baseURL` must come from region `localStorage` via interceptors (`getBaseURL` in `Axios.js`). Never `config.url`, `fetch(\`${config.url}/v1/...\`)`, or `axios.create({ baseURL: ... })` for dashboard APIs.

| In diff | Verdict |
|---------|---------|
| New `/v1/`, `/v2/`, or `/v3/` via `_axios` after region setup | OK (verify contract with backend) |
| New dashboard call (any version) before region URLs are set | **Blocker** |
| Static host / `config.url` / per-request `baseURL` for dashboard API | **Blocker** |
| Changed existing URL (same path, behavior change) | **Important** — breaking change; note migration and consumers |
| Unchanged legacy URL in file but not in diff hunk | Out of scope (diff-only rule) |

**Where to look:** `src/actions/**`, direct `_axios.get/post/...` in components, hooks, and `useEffect` on mount. Trace order: region write → then API read.

**Allowed exceptions (explicit in PR):** region bootstrap before `localStorage` is set (`getRegionForApi`, `service_region`, allowlists in `Axios.js`); non-dashboard hosts (CDN, Zendesk, analytics).

### General breaking-change checks

- Removed or renamed Redux action types / exports without reducer + dispatcher updates.
- Changed API request/response shape without backward compatibility or coordinated backend deploy.
- Session/localStorage key renames without migration.
- Permission or route changes that expose UI without matching `hasModulePermission` / `checkPermissions`.
- Design system API changes without updating **every** existing parent usage (see below).

### Design system — new or changed props must update all parents

**Policy:** Adding, changing, or removing a prop on a **`design-system`** component (or a shared wrapper that passes props through to design-system) is a **contract change**. Every parent that already renders that component must be updated in the **same PR** (or a coordinated design-system + dashboard release), unless the component ships a backward-safe default and the PR documents why omitting the prop is correct everywhere.

**Author must:**

1. Identify the component and prop change (in `design-system`, `reusable-snippets`, or a local re-export/wrapper).
2. Find **all** call sites: e.g. `rg "<ComponentName" src/` and, if applicable, `src/reusable-snippets/`.
3. For each parent: pass the new prop (data, handlers, flags) from the correct parent state/context, **or** rely on an explicit default in design-system and note it in the PR.
4. List updated files (or call-site count) in the PR description so reviewers can verify completeness.

| Change | Verdict if parents incomplete |
|--------|--------------------------------|
| New **required** prop (no default) | **Blocker** — runtime errors or TypeScript/build failures |
| New **optional** prop that changes behavior when omitted | **Important** — silent wrong UI/UX |
| Renamed / removed / type-changed prop | **Blocker** — broken or stale call sites |
| PR updates design-system version but only one parent in diff | **Blocker** — incomplete dependency rollout |

**Flag as blocker when:**

- Diff changes a design-system component API but leaves known parents unchanged without a documented safe default.
- New prop depends on dashboard data (permissions, region, feature flags) and only some parents pass it — inconsistent behavior across screens.
- Wrapper spreads `...rest` but a parent must wire a new callback (e.g. `onX`) and does not.

**Reviewer checks:**

- Grep component name across `src/` (and submodule if in diff).
- Compare grep hit count vs files touched in PR — ask if missing sites are intentional.
- Smoke-test **each major surface** that uses the component (not only the file in the diff).

**Exceptions (explicit in PR):**

- Prop is internal to design-system only (not part of public props) — no dashboard changes.
- New prop is dev-only / Storybook — out of scope for dashboard.
- Follow-up ticket only for **nit**-level optional props with zero behavior change when omitted — say why deferral is safe.

---


## Correctness (only in changed hunks)

- Matches existing patterns in the **same file** (hooks vs class, action creators, `_axios`, `handleException`).
- No secrets, tokens, or `.env` values in the diff.
- i18n/copy: user-facing strings consistent with nearby components.

---

## Build & deploy migrations (Vite, env, scripts)

Use when the diff touches `vite.config.js`, `package.json` scripts, `deploy/`, `index.html`, or env usage (`REACT_APP_*`, `import.meta.env`, `config.js`).

- **Env parity:** every runtime/build path sets the new var (e.g. `VITE_STAGE`); grep repo for old names (`REACT_APP_*`, `process.env.REACT_APP_*`) and update or delete legacy `deploy/*.sh`.
- **Config safety:** `config.js` (or equivalent) must not resolve to `undefined` when stage is unset — flag missing fallback or build-time failure.
- **Deploy consistency:** if `package.json` `deploy_*` scripts change, all scripts teams might run (`deploy/`, CI) must use the same bundler and env vars.
- **Caching / PWA:** removing `serviceWorker.js` or changing asset paths — require hard-refresh / stale-tab QA in test plan.
- **Submodule bumps:** `src/reusable-snippets` pointer changes are **high risk** — review the submodule diff separately, not only the pointer line.
- **Auth perf:** parallelizing login APIs is OK only **after** region URLs are set (see Region section); do not start region-aware `_axios` calls early for “optimization”.

---

## Output format for developers

When issues are found, always deliver **three outputs**:

1. **Chat** — same markdown as the file (summary + issue blocks).
2. **Review artifact file** (required) — see **Write review artifact** below.
3. Copy-paste ready for GitHub / Bitbucket (content in the file).

Post **two parts** in the artifact and chat: (1) PR summary at the top, (2) one block per issue.

### Write review artifact (required)

After every review, write the **full** output (summary + all issue blocks + test plan if applicable) to disk:

**Path:** `.cursor/reviews/<slug>-review.md`

**`<slug>` resolution (first match):**

| Context | Slug |
|---------|------|
| User gives PR number `N` | `PR-N` |
| Branch merged into `master` (empty `master...HEAD`) | branch name with `/` → `-` (e.g. `release-migration`) |
| Active branch vs `master` | current branch name with `/` → `-` |
| User names a merge commit | `merge-<short-sha>` |

Create `.cursor/reviews/` if it does not exist. The file body must match the chat review (not a stub). If the review is **Approve** with zero issues, still write the file with summary, verdict, and empty issue sections.

**Also post in chat:** the file path, e.g. `Review written to .cursor/reviews/release-migration-review.md`.

### 1) PR summary (required if any issue exists)

```markdown
## PR review summary

**Verdict:** Request changes | Comment | Approve  
**Base:** `master`  
**Scope:** X files changed — [one-line what the PR does]

| Severity   | Count |
|------------|-------|
| Blocker    | 0     |
| Important  | 0     |
| Nit        | 0     |

### Must fix before merge
- [ ] … (blockers only — short bullets)

### Should fix (non-blocking but recommended)
- …

### Notes / questions for author
- …
```

If **Approve** with only nits, still list nits under a `### Nits (optional)` section.

### 2) Per-issue block (one issue = one comment or one numbered item)

Use this exact structure so the author knows what to do:

```markdown
### Issue #N — [blocker | important | nit] · [Stability | Performance | Risk | Code quality | Bugs & breaking changes | Correctness]

**File:** `src/path/to/File.jsx`  
**Lines:** 42–48 (changed hunk only)

**What’s wrong:**  
One clear sentence — what breaks or why this is a problem in production.

**Why it matters:**  
Stability | Performance | Risk | Maintainability — pick one primary lens.

**Suggested fix:**  
Concrete change (code snippet or steps). Not vague (“clean this up”).

**Author action:**  
- [ ] Fix in this PR  
- [ ] Follow-up ticket (only if nit + agreed)  
```

### Severity definitions (use consistently)

| Level | Meaning | Merge? |
|-------|---------|--------|
| **blocker** | Will break prod, security, auth, data, or core flow; must fix | No |
| **important** | Real bug risk or high maintenance cost; fix unless strong reason | Discuss; usually fix |
| **nit** | Style, naming, minor refactor; optional | Yes, if blockers clear |

### Category tags (pick one primary)

| Tag | Use when |
|-----|----------|
| **Stability** | Crashes, null access, state bugs, routes, permissions |
| **Performance** | Re-renders, duplicate API calls, heavy render work |
| **Risk** | Shared modules, blast radius, API/storage contract |
| **Code quality** | Naming, DRY, dead code, size, coupling, clean code |
| **Bugs & breaking changes** | API before region set, static base URL, contract/route/permission breaks, design-system prop contract |
| **Correctness** | Wrong logic, pattern mismatch, missing error handling |

### Example (single issue)

```markdown
### Issue #1 — blocker · Stability

**File:** `src/components/foo/Bar.jsx`  
**Lines:** 88–92

**What’s wrong:**  
`response.data.items` is mapped without checking `items` exists — empty or error responses will throw.

**Why it matters:**  
Stability — uncaught exception white-screens the dashboard for some users.

**Suggested fix:**  
```jsx
const items = response?.data?.items ?? [];
if (!items.length) return <EmptyState />;
```

**Author action:**  
- [x] Fix in this PR
```

### Example (API before region set — v1/v2/v3)

```markdown
### Issue #2 — blocker · Bugs & breaking changes

**File:** `src/components/login/AutoLogin.js`  
**Lines:** 71–89

**What’s wrong:**  
`getWhitelistDetails()` runs before `updateCurrentRegionURLSInLocalStorage` — `_axios.get('/v1/onboarding/prerequisites/launch_metadata')` fires while region `baseURL` is unset for non-default regions.

**Why it matters:**  
Bugs & breaking changes — v1/v2/v3 all require region-aware base URL; early calls hit the wrong host.

**Suggested fix:**  
Complete region setup (login / Init flow), then call whitelist (or other dashboard APIs). Only parallelize calls that do not use region-aware `_axios`.

**Author action:**  
- [ ] Fix in this PR
```

### Example (static base URL)

```markdown
### Issue #3 — blocker · Bugs & breaking changes

**File:** `src/actions/MyFeatureActions.js`  
**Lines:** 8–11

**What’s wrong:**  
`fetch(\`${config.url}/v3/my_feature/list\`)` uses a static host — bypasses region `localStorage` and `_axios` interceptors.

**Why it matters:**  
Bugs & breaking changes — multi-region users hit the wrong API host; same class of bug as calling APIs before region setup.

**Suggested fix:**  
Use `_axios.get('/v3/my_feature/list')` after Init/login has set `current_region_url` (or the correct key for RE/CE/QAB APIs per `getBaseURL` in `Axios.js`).

**Author action:**  
- [ ] Fix in this PR
```

### Example (design system — missing parent updates)

```markdown
### Issue #4 — blocker · Bugs & breaking changes

**File:** `package.json` / design-system `Button` (example)  
**Lines:** N/A — 12 call sites in `src/`, PR only updates 2

**What’s wrong:**  
`Button` gained required prop `loadingStrategy`; only `Foo.jsx` and `Bar.jsx` were updated — 10 other parents still use `<Button />` without it.

**Why it matters:**  
Bugs & breaking changes — inconsistent loading UX or build/runtime failure; design-system contract must be satisfied at every call site.

**Suggested fix:**  
Grep `rg "<Button" src/` and pass `loadingStrategy={...}` (or add a safe default in design-system and document). Include all touched parents in this PR.

**Author action:**  
- [ ] Fix in this PR
```

### Rules for reviewers writing output

- Only reference **lines in the diff** (changed hunks), unless using **merged-branch** diff (below).
- Every **blocker** must appear in **Must fix before merge**.
- Do not mix multiple unrelated issues in one block — split them.
- If suggesting a follow-up ticket, say why it is safe to defer.
- Always write `.cursor/reviews/<slug>-review.md` before finishing (see **Write review artifact**).

---

## Verdict

| Result | When |
|--------|------|
| **Approve** | No blockers; important items acknowledged or fixed |
| **Comment** | Nits only, or questions for author |
| **Request changes** | Any blocker or unmitigated high-risk change |

