# Defensive Security Audit (`85f66e2`)

- **Target:** `main` @ `85f66e25fe4dd0e2395fa60418b578082d8f618e` ("docs(qa): record post-change cross-audit for b5f17bf")
- **Scope:** Five-stage defensive white-box audit of the OpenGrid workbench: static SAST pattern sweep, dependency and supply-chain check, white-box review of the attack surface the app actually has, review of the defensive negative tests, and issue reconciliation. Static analysis and review only, plus defensive negative probes run against the app's own import/export code in the unit-test harness. No offensive tooling, no scan of any foreign host. One `HEAD` request was sent to the app's own published address to read its response headers.
- **Outcome:** No critical or high finding. Four new confirmed findings filed (`#106`–`#109`). Diagnosis only; no production code was changed. The temporary probe files were removed after the run and are not part of this commit.

## What the App Exposes

OpenGrid is a static single-page app without a server, account or network call after load (threat model in `SECURITY.md`). Several items of a standard web audit therefore have no surface here. They were checked to be absent, not skipped:

| Standard item | Applies here | How it was checked |
| :--- | :--- | :--- |
| Auth, RBAC, tenant isolation, CSRF, session cookies, JWT | No — there is no server and no account | Confirmed: no request leaves the page after load; `connect-src 'self'` on the live target |
| Rate limiting | No server endpoint; the equivalent is the size budget | `src/engine/limits.ts` (10,000 rows, 256 columns, 100,000 cells, 100 sheets, 16 MiB file), `inflateBudget.ts` counts inflated bytes (32 MiB per part, 64 MiB per archive) and refuses ZIP64 spreads, passwords and unreadable directories |
| SQL injection | No — no database, no query language | Searched for raw query construction: none |
| SSRF | No — the app never fetches an address | Only same-origin module worker and `blob:` object URLs |
| XSS | Yes — the real surface: file content, pasted text, stored session | No `innerHTML`, `insertAdjacentHTML`, `document.write`, `dangerouslySetInnerHTML`, `eval` or `new Function` in production code; React text nodes only; hyperlink allowlist (below); every `target="_blank"` carries `noopener noreferrer` |
| Path traversal | No — files are read from the browser's file picker and written through a download attribute | Download file names are sanitised (`chartFileName`) |
| GDPR delete / archive paths | Yes — Tier-2 local-only storage | Keep-local-copy is off by default; "Delete all" switches the setting off first, bumps the wipe generation so an in-flight save cannot resurrect data, waits for pending saves, then wipes IndexedDB and every `opengrid:` key of `localStorage`. Known defects are already filed in `#99`. |
| Security headers | Yes — set by the host, not by the app | Live target read during the audit: CSP, HSTS (`max-age=31536000; includeSubDomains`), `X-Frame-Options: DENY`, `X-Content-Type-Options: nosniff`, `Referrer-Policy: no-referrer`, `Permissions-Policy` all present and restrictive |

## Verification Matrix

| Check | Command | Outcome | Notes |
| :--- | :--- | :--- | :--- |
| Unit & UI Tests | `npm test` | PASS | 216 files, 1981 tests, 0 failures |
| Production Build | `npm run build` | PASS | `tsc -b && vite build` clean |
| Zero-Leak Gate | `npm run hygiene` | PASS | self-test, worktree and published history clean |
| Dependency Audit (production) | `npm audit --omit=dev` | PASS | 0 known vulnerabilities |
| Dependency Audit (all) | `npm audit --audit-level=low` | PASS | 0 known vulnerabilities |
| Advisory Cross-Check | GitHub Advisory Database for `xlsx`, `hyperformula`, `vite` | PASS | `xlsx@0.20.3` is above every affected range (the last one ends below 0.20.2); `hyperformula` has no advisory; `vite@7.3.8` is the first 7.x release that closes the open development-server advisories |
| Package Provenance | `package-lock.json` | PASS | `xlsx` is pinned to a tarball with a sha512 integrity; the installed version matches the lock |
| CI Hardening | review of `.github/workflows` | PASS with finding | `permissions: contents: read`, `timeout-minutes` and `concurrency` are set; actions are referenced by mutable major tags (`#109`) |

## Static Pattern Sweep (production code, tests excluded)

| Pattern | Hits | Assessed |
| :--- | :--- | :--- |
| HTML sinks (`innerHTML`, `outerHTML`, `insertAdjacentHTML`, `document.write`, `dangerouslySetInnerHTML`) | 0 | — |
| Code execution (`eval`, `new Function`, string timers) | 0 | — |
| Weak hashing or `Math.random` | 0 | — |
| `new RegExp(...)` built at run time | 15 | Every interpolated value is a code literal (`'HorizontalSplitMode'`, `['top','right','bottom','left']`) or an escaped name; no expression is built from file content |
| Navigation (`window.open`, `location.*`) | 1 call | `window.open(href, '_blank', 'noopener,noreferrer')` on a target that passed the hyperlink allowlist |
| `postMessage` | worker only | Same-origin module worker, answers matched by request id |
| SheetJS HTML reader | library review | `innerHTML` is read, never assigned; no `DOMParser` path |

## Hyperlink Allowlist (probed)

`parseHyperlink` refused each of: a leading space before `javascript:`, a tab inside the scheme, a zero-width space, `data:text/html,<script>`, `vbscript:`, `file:///etc/passwd`, `blob:`. It accepts `https?://` and `mailto:` only (case-insensitive). The scheme-prefixed jump (`javascript:alert(1)!A1`) is the already filed `#96` and was not duplicated.

## New Confirmed Findings (GitHub Issues)

1. **`#106` — `[sec-key:formula-safety:c2-macro4-and-cloud-network-lists-incomplete]`** — severity low (hardening)
   - `src/engine/io/formulaSafety.ts:20` and `:22`: `inspectFormula` returns `{ safe: true }` for `WAIT`, `FILE.DELETE`, `SEND.MAIL`, `RUN`, `ON.TIME`, `OPEN.LINKS`, `SET.VALUE`, `FORMULA`, `POKE` and `STOCKHISTORY` (with and without the `_xlfn.` prefix). The command-executing functions are blocked.

2. **`#107` — `[sec-key:io-xml:xml-forbidden-control-chars-in-name-comments-and-validation-messages-corrupt-exports]`** — severity medium
   - A control character in the comment of a defined name (`<definedName … comment="CM">`) survives the import unchanged and is written raw into `xl/workbook.xml` (`xlsxNames.ts`) and ODS `content.xml` (`odsNames.ts`).
   - The same for validation messages: `promptTitle`, `prompt`, `errorTitle`, `error` with `U+0004`–`U+0007` end up raw in `xl/worksheets/sheet1.xml` and ODS `content.xml`.
   - A strict XML parser rejects all of these parts with `disallowed character`.
   - Cause: `decodeXmlEntities` (`xml.ts:37`) produces the forbidden characters and `escapeXmlText` (`xml.ts:19`) does not remove them; the readers for names and validations do not filter them.

3. **`#108` — `[sec-key:headers:index-html-has-no-csp-meta-tag]`** — severity low
   - `index.html` carries no CSP `meta` tag; the policy exists only as a server header, so the same build served from anywhere else starts without one. The live response also discloses the server version (`server_tokens`), which is host configuration.

4. **`#109` — `[sec-key:ci:github-actions-pinned-to-mutable-major-tags]`** — severity low
   - `ci.yml` and `zero-leak-hygiene.yml` reference `actions/checkout@v5` and `actions/setup-node@v5` by mutable tag; no Dependabot configuration exists.

## Candidates Examined and Refuted

Recorded so nobody has to dig here twice:

- **Formula check skipped on export?** No. `XLSX.utils.aoa_to_sheet` keeps strings that start with `=` as text cells (`t: 's'`), so every exported formula passes through `inspectFormula` in `buildSheetJsWorkbook`.
- **Control characters in cell values corrupt the export?** No. Characters such as NUL, VT and FF do reach the cell (from `&#0;` entities in ODS and from VT/FF in CSV), but the spreadsheet library strips them when it writes a cell. Only the parts written by hand are affected (`#107`).
- **Control characters through the note author?** No. The library writes the note and escapes the author as `_x0001_`; the ODS reader does not decode the creator. Export measured clean.
- **Chart or pivot definitions carry foreign formulas?** No. Both travel as attributes of the app's own namespace, as plain escaped text; a foreign spreadsheet does not read them as formulas.
- **VBA or macro parts carried along?** No. Files are read with `cellFormula`, `cellNF` and `cellStyles` only, and exports are built from a fresh workbook.

## Defensive Negative Test Coverage

The suite has no `401`/`403`/`429` cases because there is no endpoint to refuse. Their equivalents are the import refusals and the formula and hyperlink guards, and they are covered broadly:

- Import limits and archive bombs: `importLimits.test.ts`, `importGuard.test.ts`, `importTask.test.ts` (32 refusal cases), `inflateBudget.test.ts`, `inflateBudget.walk.test.ts` (32), `zipExpandedSize.test.ts`, `legacyFormats.test.ts`.
- Formula guard: `formulaSafety.test.ts`, `formulaGuard.test.ts` (23), `formulaGuard.names.test.ts`, `formulaGuard.notice.test.ts`, `ruleLiteral.test.ts`, plus the guided `securityWorkflow.e2e.test.ts`.
- Hyperlinks: `engine/hyperlinks.test.ts`. CSV formula injection: `csv.test.ts` (18). Privacy and wipe: `App.privacy.test.tsx`, `core/keepSetting.test.ts`.

Gaps found, each written into the issue that owns it:

- `formulaSafety.test.ts` has no case for the macro and network functions listed in `#106`.
- `xml.test.ts` covers over-long and surrogate references but none of the control characters XML 1.0 forbids, and no test exports a name comment or a validation message and parses the result (`#107`).
- No test asserts a CSP `meta` tag in `index.html` (`#108`).

## Visual Proof

Not applicable to this run: the app's code and UI were not changed, so there was nothing to render. The evidence of this audit is the test suite, the build, the pattern sweep and the measured probes recorded above.

## Open Pre-Existing Issues (Unchanged Scope, Not Duplicated)

- Security-relevant and already filed: `#95` (external references past the formula guard), `#96` (scheme-prefixed jump), `#99` (tour writes with Keep off, blocked IndexedDB hangs Delete All), `#101` (session restore crashes, defined names skip the formula guard), `#102` (protected sheets can be mutated), `#104` (text prefix re-arms formulas, validation bypass).
- Also open and untouched: `#64`–`#68`, `#70`, `#74`–`#77`, `#79`–`#81`, `#94`, `#97`, `#98`, `#100`, `#103`, `#105`.
