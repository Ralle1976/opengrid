# Welle 4 — Tier-2 Cross-Sectional Privacy Audit (opengrid · openpdf-studio · openwrite)

- **Scope:** the three Tier-2 client-first tools of the open suite, audited read-only against the five Tier-2 rules: **R1** zero server uploads of user content, **R2** local persistence only opt-in and off by default, **R3** stale state without opt-in discarded at start, **R4** one-click "delete everything" clears every store, **R5** consistent terms, switches and behaviour across the tools.
- **Audited revisions:** opengrid `v0.3.0` @ `df492e3`, openpdf-studio `v0.23.0` @ `eece4c1`, openwrite `v0.6.0` @ `7224fb7`.
- **Method:** static analysis of `src/`, `public/`, `index.html`, build configs and deploy templates; the privacy gates that ship with each repository; and independent browser network captures against the production builds (headless Chromium with `--mute-audio`, loopback preview server). Every capture walked the same path — open, edit, import, opt-in on/off, export, delete all, reload — with a marker string in every piece of user content, and recorded every request, every `fetch`/`XMLHttpRequest`/`sendBeacon`/`WebSocket`/`navigator.share`/service-worker call, and the state of every store afterwards.
- **Outcome:** one confirmed FAIL (opengrid R3, filed as **#115**). No FAIL in openpdf-studio or openwrite. Deviations that leave no user content behind are listed under R5 and were deliberately not filed as issues.

## Verification Matrix

| Check | Command | Outcome |
| --- | --- | --- |
| opengrid unit & UI tests | `npm test` | PASS — 217 files, 2046 tests, 0 failures |
| opengrid privacy subset | `npx vitest run src/App.privacy.test.tsx src/core/keepSetting.test.ts src/core/sessionStore.test.ts src/core/cspPolicy.test.ts` | PASS — 26 tests |
| opengrid production build | `npm run build` | PASS — `tsc -b && vite build` clean |
| opengrid privacy gate | `npm run proof:privacy` | PASS — stale workbook discarded at boot, keep writes only after opt-in, delete-all leaves no database |
| opengrid network capture | Playwright against the production build | PASS — 8 requests, all same-origin static assets, 0 with a request body, 0 off-origin, 0 WebSocket/beacon/share/service-worker |
| opengrid sort-list probe | Playwright against the production build | **FAIL** — content key survives "keep off" and a start without opt-in (#115) |
| openpdf-studio privacy gate | `npm run privacy` | PASS — 14 of 14 checks green (network isolation, first visitor, sealed file, clear-out, CSP refusal, OCR proof) |
| openwrite build | `npm run build` | PASS |
| openwrite privacy gate | `npm run proof:privacy` | PASS — default-off, auto-discard, opt-in, clear-all |
| openwrite network capture | Playwright against the production build | PASS — 12 requests, all same-origin (including `/dicts/en.aff` and `/dicts/en.dic`), 2 `fetch` calls, both to `./dicts/`, 0 with a request body |

## opengrid

| Rule | Verdict | Evidence |
| --- | --- | --- |
| **R1** Zero upload | **PASS** | No `fetch`, `XMLHttpRequest`, `WebSocket`, `sendBeacon`, `navigator.share` or service worker in `src/`; the only worker is the module import worker (`src/engine/io/importWorkerClient.ts:28`). The single `fetch(` in the built bundle belongs to the module-preload polyfill of the build and addresses same-origin chunks. Policy: `index.html:6` (`connect-src 'self'`, `form-action 'none'`, `script-src 'self'`, `worker-src 'self' blob:`) and `deploy/nginx.conf:16-20` (`frame-ancestors 'none'`, `Referrer-Policy "no-referrer"`, `X-Frame-Options`, `nosniff`, `Permissions-Policy`). Capture: 8 requests (document 2, script 4, stylesheet 2), 0 with a body, 0 off-origin, marker string in no URL and no body, exports written locally (XLSX ZIP magic, CSV contains the marker). Tests: `src/core/cspPolicy.test.ts`. |
| **R2** Opt-in, off by default | **PASS** (deviation) | Switch `opengrid:keepLocalCopy` (`src/core/keepSetting.ts:5-27`) is off unless the entry is `'1'`; the workbook store refuses to read and write without it (`src/core/sessionStore.ts:139-201`); sort lists are gated the same way (`src/core/sortLists.ts:124,140`). Keys written: `opengrid:workbook:v1` (content), `opengrid:sortLists` (content), `opengrid:locale` and `opengrid:tourSeen` (preferences). Deviation: the two preference keys are written without opt-in and hold no user content; the unconditional tour write is already filed as #99. |
| **R3** Stale state discarded at start | **FAIL** | `discardStoredIfNotKept()` clears only the workbook key (`src/core/sessionStore.ts:225-230`, `src/core/localState.ts:19-28`); `opengrid:sortLists` stays. Measured: a seeded entry is still present after boot and after a reload with the switch off; after "keep off" a list taken from cells still holds the three cell values; only "delete all" removes it. The behaviour is pinned by `src/App.privacy.test.tsx:109`. Filed as **#115**. |
| **R4** One-click delete all | **PASS** | `wipeAllSuiteLocalState()` (`src/core/localState.ts:38-50`) removes every `opengrid:` key and deletes the whole `open-suite-session` database; `handleDeleteEverything` (`src/hooks/usePrivacyControls.ts:44-58`) throws the switch first, resets the workbook and forgets the clipboard copy. Measured after one click: localStorage empty, no IndexedDB databases, no Cache API entries, no service workers; after a reload the blank workbook is back and the marker is gone. The app uses no Cache API, no OPFS and no service worker, so nothing else exists to clear. Known risk (already filed as #99): a blocked `deleteDatabase` can delay the in-memory reset. |
| **R5** Consistency | deviations below | — |

## openpdf-studio

| Rule | Verdict | Evidence |
| --- | --- | --- |
| **R1** Zero upload | **PASS** | `npm run privacy`: "the page asked the network for nothing outside its own origin", no WebSocket, no beacon, no service worker — across opening a document, keeping work, exporting and unlocking a sealed file, and the OCR proof run. Policy: `index.html:4-7` (`connect-src 'self' data: blob:`, `script-src 'self' 'wasm-unsafe-eval'`, `worker-src 'self'`, `form-action 'none'`). OCR engine and language data are pinned to the own origin by `src/pdf/ocr/assets.ts:8-16`; the packed export fonts are unpacked from a `data:` URL inside the bundle (`src/pdf/packed.ts:28`). The two controls a `<meta>` policy cannot carry are documented for the host in `docs/HOST_SECURITY_HEADERS.md`. |
| **R2** Opt-in, off by default | **PASS** | Switch `openpdf-studio-keeping` (`src/state/keepSetting.ts:10-38`) is off unless the entry is `'on'`. Gated behind it: the slot of unsaved work in IndexedDB `openpdf-studio` (`src/state/keepStore.ts:26-30`), the signature vault in localStorage with an IndexedDB fallback (`src/state/signatureVaultStore.ts:41-48,970`), and the export filename counters (`src/state/exportCounter.ts:29-34`). The interface language is a preference written without opt-in and holds no content. |
| **R3** Stale state discarded at start | **PASS** | `Keeper.start()` (`src/state/keeper.ts:96-113`) discards the vault, clears the export counters and sweeps the slot without reading it (`keeper.ts:344-356`). Gate: "a first visitor who opens a document and signs leaves nothing of the work in the browser" — 0 localStorage entries, 0 records, 0 service workers. |
| **R4** One-click delete all | **PASS** (deviation) | `Keeper.clearAll()` (`src/state/keeper.ts:195-230`) with `src/state/actions.ts:146-168`: the switch is thrown, the slot is swept (record and stored files), the vault is cleared (localStorage key and database deleted), counters and the stored language are removed; it asks first when work would be lost. Gate: "the way out of everything leaves nothing of the work, over a reload" — 0 records, 0 content entries. Deviation: the emptied `openpdf-studio` database shell stays, where opengrid deletes the database; an empty shell holds no content. |
| **R5** Consistency | deviations below | — |

## openwrite

| Rule | Verdict | Evidence |
| --- | --- | --- |
| **R1** Zero upload | **PASS** (deviation) | The only `fetch` in `src/` loads the proofing dictionaries from the app origin (`src/core/proofing/engine.ts:47-53`); the dictionaries are fetched at build time, hash-pinned, and served from the app itself. Policy: injected at build (`vite.config.ts:38-52`, `connect-src 'self'`, `form-action 'none'`, `base-uri 'none'`); `public/_headers` adds `X-Frame-Options`, `nosniff` and HSTS. Capture: 12 requests, all same-origin (app assets, `/dicts/en.aff`, `/dicts/en.dic`, codec chunks), 2 `fetch` calls, both to `./dicts/`, 0 with a body, marker in no URL and no body, no WebSocket/beacon/share/service worker; DOCX and Markdown exports written locally. Deviation: no `Referrer-Policy` anywhere, where the other two tools set `no-referrer`; no user content ever reaches the URL (the deep link carries `?help=1#videos` only), so this is hardening and not a leak. |
| **R2** Opt-in, off by default | **PASS** | Switch `openwrite-keeping` (`src/core/keepSetting.ts:17-37`) is off unless the entry is `'on'`; every session store refuses to read, write or migrate while it stands off (`src/core/sessionStore.ts:152-171`); the document library stands behind the same switch (`src/core/documentLibrary.ts:1-10`); the signature vault is gated (`src/core/signatureVault.ts:126-176`). Language and tour flag are preferences written without opt-in. |
| **R3** Stale state discarded at start | **PASS** | `src/hooks/useDocumentSession.ts:118-121` sweeps on the first start without opt-in; `src/core/sessionDiscard.ts:139-166` removes every content key and empties, then deletes, `openwrite.session.v1` and `openwrite.library.v1`. Gate: "a leftover session of an earlier build is swept at the start without the opt-in". |
| **R4** One-click delete all | **PASS** (deviation) | `clearEverything` (`src/hooks/useDocumentSession.ts:262-282`) behind its own modal: the browser is emptied first, then the session resets in memory. Measured after the click: localStorage holds only `openwrite:locale`, no IndexedDB databases, no Cache API entries, no service workers; after a reload the marker is gone. Deviation: the language and the tour flag survive by design (`src/core/sessionDiscard.ts:20-26`); both hold no content, and opengrid and openpdf-studio remove them. |
| **R5** Consistency | deviations below | — |

## R5 — Consistency across the three tools

| Topic | opengrid | openpdf-studio | openwrite |
| --- | --- | --- | --- |
| Opt-in key and value | `opengrid:keepLocalCopy` = `'1'` | `openpdf-studio-keeping` = `'on'` | `openwrite-keeping` = `'on'` |
| Control | toggle button with `aria-pressed` in the top bar | `role="switch"`, "Keep unsaved work in this browser" | button with `aria-pressed`, title explains the off state |
| What the switch covers | workbook, sort lists | unsaved work (files and record), signature vault, export counters | document, title, comments, page setup, proofing, track changes, sources, signature vault, library |
| Delete-all asks first | no | `window.confirm` when something would be lost | own modal, always |
| Delete-all removes | every `opengrid:` key and the whole session database | slot entries, vault key and vault database, counters, language | content keys, the switch and both databases; language and tour flag stay |
| Discard at start without opt-in | workbook only — sort lists stay (**#115**) | slot, vault, counters | all content keys and both databases |
| Content-Security-Policy | `<meta>` in `index.html` plus nginx template | `<meta>` in `index.html` plus host reference document | injected at build only; `public/_headers` carries no policy |
| `Referrer-Policy` | `no-referrer` (deploy template) | `no-referrer` (host reference) | not set |
| Real-browser privacy gate | `npm run proof:privacy`, manual | `npm run privacy`, manual | `npm run proof:privacy`, manual |
| Network isolation inside that gate | not covered — the gate proves storage only | covered ("nothing outside its own origin", no socket, no beacon, no worker) | covered only by the mail-merge proof (`scripts/network-ledger.mjs`) |

## Filed issues

- **opengrid #115** — `[privacy-key:opt-in-storage:sortlists-survive-keep-off-and-restart]`: a sort list taken from cells stays in localStorage after the opt-in is switched off and across starts without opt-in. Repro, expected behaviour and code references are in the issue; the browser measurements of this audit are quoted there.
- No issue was filed in openpdf-studio or openwrite: the audit found no rule violation there, and both repositories were read-only for this wave.

## Deliberately not filed

- **openwrite keeps two preference keys after "delete all"** (language, tour flag). They hold no user content, the behaviour is documented in the repository, and the gate of the repository asserts it. Recommendation: bring it in line with the other two tools and take the two keys with the click.
- **openwrite sets no `Referrer-Policy`**, and its `public/_headers` carries no policy. No user content reaches a URL, so nothing leaks today; adding `Referrer-Policy: no-referrer` to `public/_headers` closes the gap to the other two tools.
- **openpdf-studio leaves an emptied database shell** after "delete all". It holds no entries; deleting the database as opengrid does would make the three tools behave alike.
- **opengrid's privacy gate proves storage only.** A network assertion ("no request outside the origin, no socket, no beacon, no worker") inside `scripts/privacy-proof.mjs` would close the gap to the gate of openpdf-studio; the capture of this audit is the model for it.
- Out of scope: `npm audit` in openwrite reports one high-severity advisory in the transitive dev dependency `ws` (denial of service in the WebSocket parser, not shipped to users).

## Artifacts of this audit

- Network ledgers and the sort-list probe were produced against the production builds of all three tools; the numbers in the matrices above are the measured values.
- No production code was changed in any of the three repositories; the only change of this wave is this report.
