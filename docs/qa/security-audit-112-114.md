# Security Audit Batch #112–#114 — Authentication, RBAC, Rate Limiting

- **Target:** `main` @ `df492e38c5039826c2d2012a5d1e616ca0156726` (the commit that closed #106–#109), the base this batch was verified against.
- **Issues:** #112 `[sec-key:auth:missing-rbac]`, #113 `[sec-key:auth:missing-ratelimit]`, #114 `[sec-key:auth:missing-auth]`.
- **Pull request and merge commit:** named by the pull request that carries this change; they do not exist at the time of writing.

## Triage

OpenGrid is a static single-page app: no server, no account, no network call after the page has loaded (`AT-14`, held by `acceptanceCoverage.test.ts`). The audit read the app with the checklist of a server-backed web app — routes, middleware, sessions, per-IP quotas, tenants — and found none of it. Three of its findings name things that cannot exist here; two of them point, in their own words, at defects that are real:

| Finding | Verdict | What was done |
| :--- | :--- | :--- |
| #114 — no authentication system | **Not applicable by architecture.** A page with no server has nothing to authenticate against; a sign-in the page drew itself opens with the developer tools of any browser. | Held by a gate instead: `src/core/authSurface.test.ts`. Documented in `SECURITY.md` and in the FAQ of the help. |
| #112 — no RBAC, no tenant isolation, "no sheet-level access control beyond simple protection" | Roles and tenants: **not applicable** (one user, one browser profile). Sheet-level control: **real** — the one lock the app has could be walked around four ways. | The four ways are closed; the lock is described as what it is: a guard against accidental changes, without a password. |
| #113 — no rate limiting, "unlimited rapid interactions could degrade or DoS the application" | Request throttling inside the app: **not applicable** (there is no server to throttle; the app throttles nothing a user does on purpose). Two things were **real**: the undo history grew without end, and the deploy template had no request limit. | The history is bounded; the nginx template throttles per address and answers `429`. |

## Changes

**The lock of a sheet (#112, `AT-78`)** — on a locked sheet, each refused before anything is written:

- `PivotSheets.refresh` no longer overwrites a locked pivot sheet (`src/engine/pivot/pivotSheet.ts`).
- `EngineSheets.deleteSheet` no longer takes a locked sheet away; the tab's close button reports the refusal in the interface language instead of throwing out of its click handler (`src/hooks/useSheetList.ts`).
- `EngineWrites.unmergeRange` refuses over a locked cell, as `mergeRange` always did.
- A paste that lands on a locked sheet — a paste of the look alone included — keeps the lock of every cell it lands on (`setLookUnderLock` in `src/engine/protection.ts`, used by `src/engine/paste.ts`). A copy from an unlocked sheet no longer opens locked cells as a side effect; a copy without an open cell no longer closes an open one.

**Work in the tab (#113)** — `WorkbookHistory` keeps `MAX_UNDO_STEPS` (100, the number of the reference spreadsheet) and lets the oldest step go (`src/engine/limits.ts`, `src/engine/workbookHistory.ts`).

**The deploy (#113)** — `deploy/nginx.conf` counts the requests of one address (`limit_req_zone`, ten a second) and answers what comes faster than a burst of forty with `429` (`limit_req_status`).

**No account, held by a gate (#114, #112, `AT-14`)** — `src/core/authSurface.test.ts` reads every runtime source under `src/` and refuses: `EventSource`, `sendBeacon`, `document.cookie`, `cookieStore`, `navigator.credentials` and key-derivation primitives; a credential, token or login in a storage key, a form field type or an authorization header; and a `connect-src` that names anything but `'self'` on the deploy (the page may also read a `blob:` or `data:` URL of its own).

**Documentation** — `SECURITY.md` ("Accounts, roles and request limits", "Sheet protection", "Work in the tab", four entries under "Known Limitations"), `CHANGELOG.md`, the FAQ of the help (`login-and-password`) and the text of the sheet-protection feature, with the manual pages and the two wiki pages built from them (`npm run docs:build`).

## Verification Matrix

| Check | Command | Outcome | Notes |
| :--- | :--- | :--- | :--- |
| Unit & UI tests | `npm test` | PASS | 221 files, 2062 tests, 0 failures |
| Production build | `npm run build` | PASS | `tsc -b && vite build` clean |
| Buyer veto | `npm run veto` | PASS | 41 of 41 objections overruled — after the harness fix below |
| Visual proof | `npm run proof` | PASS | 155 screenshots, 0 browser errors; the new `protectionProof` runs in the desktop flow and the phone flow |
| Tier-2 privacy proof | `npm run proof:privacy` | PASS | Nothing of a workbook in the database or in localStorage with Keep off, on the desktop and on a phone |
| Docs drift | `npm run docs:check-drift` | PASS | Walkthroughs, features, wiki, manual, help and paths in step |
| Wiki gate | `npm run docs:check-wiki` | PASS (note) | The wiki of the repository has no pages yet (#65, unchanged) |
| Dependency audit | `npm audit --audit-level=low`, `npm audit --omit=dev` | PASS | 0 vulnerabilities, both |
| Zero-leak guard | `npm run hygiene` | PASS | Worktree, published history, `HEAD` and the pushed ref; the three PNGs of this batch scanned byte by byte for paths, names and identifiers: 0 hits |
| DCO | `npm run dco` | PASS | A `Signed-off-by` trailer on every commit the remote holds and on `HEAD` |

### Tests written first

`src/engine/protectionBypass.test.ts`, the undo cap of `src/engine/history.test.ts` and the throttle block of `src/core/cspPolicy.test.ts` were run against the unmodified sources before the fix and failed for the reasons they name: `deleteSheet` and `unmergeRange` did not throw, a paste of the look opened a locked cell (`locked: false` landed on it) and closed an open one, and the deploy template had no `limit_req_zone`. After the fix they pass, with the positive boundaries beside them: once the sheet is opened again, the refresh, the deletion and the split go through, and a paste carries the lock with it.

### Guided workflow

`src/engine/io/securityWorkflow.lock.e2e.test.ts` runs the chain end to end: a workbook with a pivot, an open cell and a merged block, its source sheet and its pivot sheet locked; every way around the lock refused with the sheets, the pivot table and the merge unchanged; a paste of the look landing with the locks as they were; the sheet opened again and the same operations going through; a hundred and thirty rapid edits undone in exactly a hundred steps; the deploy template answering a flood with `429` and `connect-src` naming `'self'` alone; and the one session the app keeps — the local copy — not written without the user's go-ahead, and written once it is given. `src/App.sheetProtection.test.tsx` covers the tab's close button in the workbench.

## Visual & Layout Evidence

`protectionProof` (`scripts/lib/protectionProof.mjs`) locks a sheet through the palette, focuses the close of its tab and presses Enter: the notice appears, the sheet stays, the badge stays. It was run against the production build (`vite preview`) at three viewports; the pictures are beside this document.

| Picture | Viewport | Notice (DOM) | Locked tab (DOM) | Horizontal overflow | Browser errors |
| :--- | :--- | :--- | :--- | :--- | :--- |
| `desktop-fhd-protected-sheet-kept.png` | 1920×1080 | x 0–1920, y 42–83, one line | x 75–172, y 1031–1056 | 0 px | 0 |
| `phone-portrait-protected-sheet-kept.png` | 393×852 | x 0–393, y 50–103, **two lines** | x 73–172, y 758–802 | 0 px | 0 |
| `phone-landscape-protected-sheet-kept.png` | 852×393 | x 0–852, y 36–77, one line | x 71–168, y 346–370 | 0 px | 0 |

- **Hit test:** `elementFromPoint` at the centre of the notice returns an element inside the notice at every viewport — nothing lies over it.
- **Text clipping (DOM):** the text of the notice lies inside the banner; `scrollHeight` equals `clientHeight` and `scrollWidth` equals `clientWidth` (24 px on one line, 36 px on two); the helper `clippedTexts` of the repo finds no cut text in the notice or in the tab names.
- **OmniParser V2 (local install on the node, DirectML backend, confidence 0.2):**

| Picture | Detected boxes | Boxes past the image edge | Boxes in the notice zone | Boxes in the locked-tab zone | OCR of the notice |
| :--- | :--- | :--- | :--- | :--- | :--- |
| desktop-fhd | 26 | 0 | 2 | 1 | full sentence |
| phone-portrait | 36 | 3 | 1 | 1 | line one, and "its cells" as a second block |
| phone-landscape | 78 | 1 | 2 | 2 | full sentence |

  The four boxes past the edge overshoot by 0.9 to 4.8 px and all lie flush against the left or right image edge, on the top bar, the row heads and the status bar — elements this batch did not touch. An element cannot render outside the viewport; the overshoot is the detector's, not the layout's. The notice and the locked tab lie in separate bands at every viewport and share no box.

**What this evidence is not:** the screenshots were read as image files (correct dimensions, valid PNG), but the model that wrote this batch cannot view image modality, so no one has looked at the pictures themselves. The layout is proven by the DOM geometry above, by the hit test, by the repo's own `clippedTexts` helper and by the detector's boxes — a person should still look at the three files before a release.

## Found While Verifying

- **The buyer veto failed on the base commit, not on this change.** `npm run veto` ended with `BV-28` upheld: `TypeError: Failed to fetch` and the browser logging `Connecting to 'data:image/png;base64,…'`. The app does not fetch anything — `exportChartPng.ts` draws the chart's SVG as a `blob:` image onto a canvas and saves `canvas.toBlob`. The `fetch` of a `data:` address was in the harness itself, `scripts/lib/picture.mjs`, running inside the page; since #108 the page carries its content security policy as a meta element, and `connect-src 'self'` refuses it. The helper now decodes the bytes into a `Blob` and hands it to `createImageBitmap`: no fetch, no network source, and the policy stays as tight as it is. The veto is 41 of 41 again.

## Left As It Is, On Purpose

- **A cell can be opened through Format Cells while its sheet is locked.** This is the tested design (`workbookExtras.test.ts`: "lets a cell whose style opened it take a value"), not a bypass: the lock has no password, whoever sits at the device can take it off with one click, and the format dialog is a step taken on purpose. The batch closes the ways that change the lock *as a side effect* (a paste) and the ways that write values or take the sheet away. SECURITY.md says so under "Known Limitations".
- **`opengrid:tourSeen`** is written to localStorage with Keep off. Nothing in the app reads it any more, but `App.test.tsx` asserts the write and the proof harnesses set the key to keep the tour out of their contexts. It is not workbook data, and Delete all removes it with every `opengrid:` key.
- **Twelve strings of a password field that does not exist** (`protection.dialog.password*`, `protection.passwordMismatch`) stay in the two catalogues: dead strings, harmless, and housekeeping rather than security.
- **`src/engine/engineWrites.ts` stands at 305 lines** — above the 300-line signal, under the 350-line limit of the spec wall. It stood at 303 before this batch.

## Not Verified

- **The nginx template was not run by nginx.** No nginx is installed on the node; the zone, its reference and the `429` status are held to each other by `cspPolicy.test.ts`, and the live target was not read.
- **The wiki pages were not published.** `npm run docs:publish-wiki` is a step of the release, and the wiki has no pages yet (#65).
