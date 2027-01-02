# Security audit — 7f8c4e3 (main, 2027-01-02)

A defensive, static white-box audit of the repository at `7f8c4e3`. Nothing was sent to any host
and no product code was changed: every result below comes from reading the code and
configuration, running the repository's own gates, running its import functions on small crafted
inputs on Node, and reading the project's issue list through its API.

## What the application is, and what that means for the scope

OpenGrid is a static single-page app: no server, no account, no database of its own, and once the
page has loaded no network call at all (AT-14). So four of the usual audit areas do not apply,
and the report says so instead of inventing findings:

| Area | Verdict | Reason |
| :--- | :--- | :--- |
| Authentication | not applicable | there is nothing to authenticate against; the owner of the browser is the only party |
| RBAC / roles | not applicable | one user, one workbook, no shared state |
| Tenant isolation | inherent | storage is the browser's own, keyed `opengrid:*` and gated by the Keep switch; `isValidSidecar` checks the `app` field before a stored copy is read |
| Rate limiting | not applicable in the HTTP sense | the equivalent is the import budget: 16 MiB per file, 64 MiB declared expansion, 10,000 rows / 256 columns / 100,000 cells per sheet, 100 sheets — all enforced before parsing (`importLimits.test.ts`, `inflateBudget.test.ts`) |

Open issues #112, #113 and #114 ("no authentication", "no rate limiting", "no RBAC") describe
this architecture as a gap. They are not actionable in a serverless app and are best closed as
not planned, with a pointer to the threat model in `SECURITY.md`.

The real attack surface is untrusted input: files the user opens, text that is pasted, the stored
session, what the user copies out of it and the files the app exports — plus the gates that keep
a public repository clean.

## Gates run

| Gate | Result |
| :--- | :--- |
| `npm audit --omit=dev` | 0 vulnerabilities |
| `npm audit --audit-level=low` | 0 vulnerabilities |
| `npm run build` (`tsc -b && vite build`) | passes; the CSP `<meta>` is in the built `index.html`; no source maps are emitted |
| `npm test` | 217 files, 2053 tests, all pass; the security-relevant subset (`src/engine/io`, `src/core`, hyperlinks, session reload bounds, legacy Excel) is 58 files and 689 tests |
| `npm run hygiene` (zero-leak guard, worktree and published history) | PASS |
| `npm run dco` | BLOCKED by one commit on another published branch that has no sign-off and names an internal job in its subject; no commit on `main` or on this branch is affected |

## New findings

| Issue | Area | Severity | In short |
| :--- | :--- | :--- | :--- |
| [#122](https://github.com/Ralle1976/opengrid/issues/122) | headers / deploy | Medium | `deploy/nginx.conf` listens on port 80 only and carries no HSTS or redirect; HSTS exists only as a row in `SECURITY.md`, the template's CSP differs from the one documented as live, dotfiles under the docroot are served, and a missing `/assets/*.js` answers `200` with HTML |
| [#123](https://github.com/Ralle1976/opengrid/issues/123) | dependencies | Medium | Dependabot watches `github-actions` only, no workflow runs `npm audit`, and the `xlsx` tarball from the vendor CDN is outside every advisory feed |
| [#124](https://github.com/Ralle1976/opengrid/issues/124) | zero-leak guard | Medium | the secret rule knows four key names and insists on quotes: `password`, `client_secret`, Bearer/JWT and `npm_`/`glpat-`/`AIza` tokens pass, as do `.intranet` and `.private` hosts |
| [#125](https://github.com/Ralle1976/opengrid/issues/125) | CI | Medium | `main` requires no status check and both workflows honour `[skip ci]`, so the zero-leak, DCO, build and test gates are opt-out by commit message |
| [#126](https://github.com/Ralle1976/opengrid/issues/126) | import limits | Medium | the size limits run on what the parsing library hands back, and the library first expands four file-controlled counts of its own: a hyperlink range, a column span, an ODS repeat (sibling of #84) and a delimited text that begins with `<` and skips the pre-walk — 15.9 KB cost 1.7 s and 204 MB, 6 MB cost 6 s and 451 MB, and the largest range never returns |
| [#127](https://github.com/Ralle1976/opengrid/issues/127) | import readers | Medium | fifty lines of the XML readers use a lazy closing tag with no well-formedness check, so an unterminated start tag makes each scan run to the end of the part: 254 KB cost 4.3 s and the cost quadruples per doubling |
| [#128](https://github.com/Ralle1976/opengrid/issues/128) | clipboard | Medium | copy writes string cells to the system clipboard as they are, so a cell the formula guard kept as text on import leaves as `=HYPERLINK(…)`, and `+`, `-`, `@` prefixes and embedded tab or line feed leave raw — the CSV export has neutralised the same cells since #83 |
| [#129](https://github.com/Ralle1976/opengrid/issues/129) | rules | Low | the number of validation and conditional-format rules a file may bring is not capped; from 125,000 rules the ODS export throws a `RangeError` and fails |

All eight were checked at the cited line before filing — the four import findings by running the
repository's own import functions on small crafted inputs (see below) — and none duplicates an open
or closed issue. Already fixed and re-verified here: #109 (every `uses:` is a full commit SHA that matches
the upstream tag) and #108 (the meta CSP and the server CSP do not weaken each other; the browser
enforces their intersection).

## Verified secure

**Rendering and egress.** No `dangerouslySetInnerHTML`, `innerHTML`, `insertAdjacentHTML`,
`document.write`, `eval` or `new Function` in `src/`; the only such calls are in the proof and
page-building scripts, which never ship. No `fetch`, `XMLHttpRequest`, `sendBeacon`, `WebSocket`
or `EventSource` in application code; the build version comes from build-time defines, not from
`build-meta.json`. Every `target="_blank"` link carries `noopener`. The only URL read from the
address bar is `?help=1#<tab>`, and the tab is held against `isHelpTab()` before it is used
(`useHelpDeepLink.ts:42`). The chart export serialises the app's own React-rendered SVG into an
`<img>` context, where script never runs (`exportChartPng.ts`). Dynamic imports are static
literals; the collaboration extension is an in-memory bus.

**Hyperlinks.** `parseHyperlink` reads a jump first, then refuses anything with a blank, control
or invisible character, then allows `https?://` and `mailto:` alone (`hyperlinks.ts:60-74`); the
click handler opens only what came back as `kind: 'url'`, with `noopener,noreferrer`
(`useCellExtras.ts:107-110`). #96 (a scheme-prefixed jump name that exports unprefixed) stays
the one open gap and is tracked.

**Import and export.** One entry point for files (`useWorkbookFileActions.ts:58`) runs
`runImportTask` on every path, in the worker or on the main thread. Before the parsing library
sees a byte, the file is held to 16 MiB and an archive's declared size to 64 MiB; the inflation
budget stops a part that yields more than it declares, at the first chunk past it, and at 32 MiB
per part and 64 MiB per archive; a ZIP64, multi-disk or unreadable directory is refused rather
than opened. SYLK, DIF, RTF and SocialCalc files are refused with a notice, and the `sep=` first
line keeps the library from picking a reader from the first characters at all. The library's
string readers are regex tokenisers: its only DOM reader takes an element the caller passes in,
which the application never does, and the application calls `XLSX.read` and `XLSX.write` alone.
The repository's own XML readers decode entities in one pass, resolve no DTD and build no DOM,
so there is no XXE surface, and every file-derived string the export writers put into XML is
escaped (#89, #107). The C2 guard screens cell, validation and name formulas on import, restore
and export (#82, #85); CSV export neutralises `=`, `+`, `-`, `@`, tab, CR and LF including numeric
cells with crafted format codes (#83). The `xlsx` tarball is integrity-pinned in the lockfile;
`hasInstallScript` is set for `esbuild` and `fsevents` only.

The limits are not ahead of the library, though. They are checked on the model the library has
already built, and four counts in a file make it build far more than the grid holds (#126). Its
own readers are linear, but fifty lines of the repository's readers are not (#127), and the
clipboard path carries what the CSV path neutralises (#128). No code runs in any of these: the
impact is a worker that never answers, a tab that freezes on the next import, and unsaved work
lost.

**Session data and privacy.** Nothing is written and nothing is read while Keep is off
(`sessionStore.ts:142,157,186`), which is the default; a start that finds the switch off discards
what an earlier version left (`sessionRestore.ts:164`, `useWorkbookState.ts:86`); "Delete all"
removes every `opengrid:*` key and the whole session database (`localState.ts:41`), and every key
the workbench writes carries that prefix. There is no service worker, Cache API, OPFS, cookie or
file handle anywhere in the code. The stored envelope is validated field by field before it is
read, and the sheet data goes through `loadWorkbook`. `privacy-proof.mjs` asserts the same in a
real browser for desktop and phone layouts.

**Deployment and CI.** All five headers are set at server level with `always` and no location
adds a header of its own, which `cspPolicy.test.ts:48-57` pins. The CSP has `script-src 'self'`
without `unsafe-inline` or `unsafe-eval`, `object-src 'none'`, `base-uri 'self'`,
`form-action 'none'` and `frame-ancestors 'none'`; `Referrer-Policy: no-referrer`. Both workflows
run with `permissions: contents: read`, a timeout, `npm ci` and SHA-pinned actions, and there is
no `pull_request_target`, artifact exchange or `id-token` anywhere. CI repeats the hygiene and
DCO gates, so a skipped local hook is caught. The help pages are generated with every piece of
content escaped and carry no inline script.

## Do the tests cover refusals?

There are no `401`, `403` or `429` responses to test; the equivalent is that the app refuses
what it must. That is covered well:

- import refusals: garbage, empty and binary files, OLE containers without a workbook,
  password-protected parts, ZIP64 archives, truncated directories, every sheet limit, a line of
  two million fields (`importGuard.test.ts`, `importLimits.test.ts`)
- decompression budget: a part that yields more than it declares, a stream that ends early, a
  data descriptor, 32 MiB and 64 MiB stops, ODS repeat bombs (#84) (`inflateBudget.test.ts`)
  legacy formats: SYLK never reaches the library, RTF is refused before its slow search
  (`legacyFormats.test.ts`)
- C2 formula guard: DDE, Excel 4.0 names, names without an equals sign, a linear walk over a long
  formula (`formulaSafety.test.ts`)
- hyperlinks: every other scheme refused, "scripts and data first of all" (`hyperlinks.test.ts`)
- CSV injection: text, formula results, line breaks inside a neutralised value, crafted numeric
  format codes (#83) (`csv.test.ts`)
- session store: nothing written while Keep is off, every key wiped, IndexedDB cleaned even when
  `databases()` is missing (#86) (`sessionStore.test.ts`, `App.privacy.test.tsx`)
- CSP: the meta carries nothing a meta cannot hold, the server block carries the rest, and the
  headers stand above every location (`cspPolicy.test.ts`)

Missing negative tests, named:

1. **No test renders hostile markup as cell content.** Nothing opens a cell, a comment, a sheet
   name or a chart title holding `<img onerror>` / `<script>` and asserts it is shown as text. React
   escapes by default, so this cannot fail today; it would catch a future `innerHTML` sink that
   the CSP then has to stop.
2. **HSTS is not pinned** next to the other four headers (#122).
3. **No test opens a file that makes the library expand before the limits are checked**: a
   hyperlink range wider than the sheet, a `<col>` span, an open/close ODS cell with a large
   repeat, a delimited text behind a `<` first line (#126). `importLimits.test.ts` checks limits
   on well-formed ranges only.
4. **No reader is fed an unterminated tag** (#127); the reader tests use well-formed parts.
5. **No test copies formula-prefixed text** and looks at what reaches the clipboard (#128).
6. **No test brings five digits of rules** and expects a cap and a working ODS export (#129).

The system clipboard reads `text/plain` alone (`systemClipboard.ts:12`); there is no HTML paste
surface to test.

## Notes for the maintainer

- The DCO gate fails on any clone that has fetched a published branch whose one commit has no
  sign-off and carries an internal job identifier in its subject and in a report at the repository
  root. CI is not affected (it reads only the ref it checks out), but `npm run dco` and the
  pre-push hook are, for everyone. Signing off or removing that commit is the fix; this audit did
  not touch a branch that is not its own.
- `deploy/nginx.conf` sets no caching policy: `index.html` may be heuristically cached after a
  deploy, `build-meta.json` has no freshness rule, and hashed assets are not `immutable`. That is
  an operations matter, not a security one, and is not filed as a finding.
- The earlier audit report on that other branch restates `SECURITY.md` and maps file-size limits
  to "path traversal"; it is not a baseline for this one.
- How the import numbers were taken: the repository's own functions (`parseWorkbookFile`, the
  readers, `buildWorkbook`, `copyRangeAsTsvText`), bundled once and run on Node against small
  crafted inputs kept outside the tree. Nothing in the tree was changed for it and no host was
  contacted. Each figure is one run's wall-clock time and the heap growth Node reports; the
  ratios matter, not the decimals.
- Seen, not filed: a custom filter's `val` is taken over as any string in the reader whose regex
  the fourth item of #94 is about; whether Excel or LibreOffice evaluates it needs a runtime
  check a static audit does not make. Hidden rows of a sheet are not capped at 10,000 (an
  integer array, no cost worth a finding). A sheet of millions of styled cells inside the 64 MiB
  budget allocates before the size check, like #126, but that is generic to any importer.
- #119 describes a build break that is not present at `7f8c4e3`: `sortLists.ts` imports
  `isKeepEnabled`, and `npm run build` passes.
