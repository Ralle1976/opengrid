# Fix Record — #115: custom sort lists follow the keep switch

- **Issue:** [#115](https://github.com/Ralle1976/opengrid/issues/115) — `[privacy-key:opt-in-storage:sortlists-survive-keep-off-and-restart]`
- **Base:** `main` @ `df492e3` ("fix(security,ci): harden CSP, XML/formula validation, and dev CRLF strip")
- **Tier-2 rules:** **R2** — turning the opt-in off must take the content with it; **R3** — stale state without opt-in is discarded at start.
- **Scope:** the one key `opengrid:sortLists`, both paths that remove stored content, the tests that pinned the old behaviour, the real-browser privacy proof, and the documents that described the old behaviour.

## Root cause

A custom sort list can be taken from the values of cells (Sort dialog → custom list → "From the cells"), so the key `opengrid:sortLists` can hold user content. The read and the write were already gated on the keep switch (`readOwnLists` / `storeOwnLists` answer nothing while the switch is off), but the two paths that remove stored content did not know the key:

- `discardStoredWorkbookCopy()` (`src/core/localState.ts`), run when the switch goes off, removed `opengrid:workbook:v1` from localStorage and its IndexedDB entry — nothing else.
- `discardStoredIfNotKept()` (`src/core/sessionStore.ts`), run at every start, cleared the workbook entry only.
- Only `wipeAllSuiteLocalState()` ("Delete all") reached the key, because it removes every `opengrid:` key by prefix.

So a list was written only while the switch was on, stayed in the browser when the switch went off, and stayed across every start that found the switch off. Two tests pinned this as intended (`App.privacy.test.tsx` "keeps the language and the lists of the user…", `sessionStore.test.ts` "…leaves the other settings of the workbench"), and the wiki page "Privacy and architecture" listed the sort lists under "Always kept".

## Gate S — cross-cutting scan

| Lens | Result |
| --- | --- |
| Common cause | Content keys were not routed through the discard paths. The workbench has exactly two: the workbook copy (routed) and the sort lists (not routed → fixed). |
| Sibling routes | `discardStoredWorkbookCopy()` (switch off) — now removes the lists. `discardStoredIfNotKept()` (start) — the sibling `discardOwnLists()` runs beside it. `wipeAllSuiteLocalState()` (Delete all) — already sweeps by prefix; unchanged. |
| Other `opengrid:` keys | `opengrid:locale` and `opengrid:tourSeen` are preferences and stay; their unconditional read/write is #99, not part of this fix. `opengrid:keepLocalCopy` is the switch itself. |
| Auth / RBAC | Not applicable: the app is local-first and has no accounts. |
| Side effects | Lists are written only synchronously on a user action while the switch is on, so no write can race the removal. An open Sort dialog keeps its lists in page memory after the switch goes off (also from another tab, through `localStorage`), but `storeOwnLists` is gated, so nothing is written and the dialog says the list was not kept. Users who turn the switch off lose their custom lists — intended per #115, now documented. |
| Import cycle | `sortLists` → `keepSetting`; `localState` → `sortLists`. No cycle. |

## Fix

- `src/core/sortLists.ts` — `discardOwnLists()` removes the key; the module now owns read, write and discard of its key.
- `src/core/localState.ts` — `discardStoredWorkbookCopy()` calls it first (R2).
- `src/hooks/useWorkbookState.ts` — the start effect removes the lists when the switch is off (R3), beside the stored workbook.
- `src/hooks/usePrivacyControls.ts` — the comment that called the lists "not the workbook" is corrected.

No UI, layout, CSS or i18n string changed.

## Tests

| Test | Change | Without the fix |
| --- | --- | --- |
| `src/core/sortLists.test.ts` — "removes the lists of the user…" | new | fails |
| `src/core/sessionStore.test.ts` — "throws the copy of the workbook away, and the lists of the user with it" | turned around | fails |
| `src/App.privacy.test.tsx` — "keeps the language when the keep is turned off, and takes the lists of the user with it" | turned around | fails |
| `src/App.privacy.test.tsx` — "throws away the sort lists an earlier version left behind at a start without the go-ahead" | new | fails |
| `src/App.privacy.test.tsx` — "takes a list made from the cells only while the keep is on, and takes it back with the keep" | new, guided workflow: cells → list with the switch off (not written, dialog says so) → switch on → list kept with the three cell values → switch off → gone → new start with a stale entry → gone | fails |

The App tests hold the workbench to a **content-key allowlist**: after the switch goes off and after a start without the go-ahead, the only `opengrid:` keys left are `opengrid:locale` and `opengrid:tourSeen`. A future content key that is not routed through the discard paths fails these tests by name.

Mutation check: the four source files were stashed and the three test files run against the unfixed code — 5 failures, as listed. With the fix: all pass.

## Real-browser proof (`npm run proof:privacy`)

`scripts/privacy-proof.mjs` and `scripts/lib/privacyProbes.mjs` now cover the key on both paths. The list is **made through the real dialog** (`makeListFromCells`: three values in A1:A3 → Data → Sort → "Custom List…" → From the cells `A1:A3` → Import → Use this list), not seeded, and `seedLegacyRemains` seeds a stale list beside the stale workbook.

| Evidence key | Value |
| --- | --- |
| `legacySortLists` / `contentKeysAfterStart` | `null` / `[]` — stale list gone at a start without the keep (R3) |
| `keptSortLists` | `[["Payroll Alpha","Payroll Beta","Payroll Gamma"]]` — with the keep on, the list holds the cell values |
| `sortListsAfterKeepOff` / `contentKeysAfterKeepOff` | `null` / `[]` — the keep off takes the list with the copy (R2) |
| `noKeepListSaid` | includes "The browser did not keep the list: it lasts as long as this page is open." |
| `noKeepSortLists` / `noKeepContentKeys` | `null` / `[]` — without the keep, the list made in the dialog is not written |
| `mobileContentKeys` | `[]` — same on a phone |

Mutation check: with the four source files stashed the proof fails at "The seeded sort list survived the start without a keep"; with the fix it passes.

## Visual check

No layout changed. The proof's desktop (1440×900) and phone (390×844) screenshots were inspected and read by a second multimodal model:

| File | Inspected | Second reader |
| --- | --- | --- |
| `fix-115-sortlists-keep/desktop-keep-on-list-from-cells.png` | clean, one-row top bar, three values in column A | layout 0.98 |
| `fix-115-sortlists-keep/desktop-keep-off-list-not-written.png` | keep button unpressed | 0.99 |
| `fix-115-sortlists-keep/mobile-keep-on.png` | one-row top bar, toast inside the screen | layout 0.91, toast text 0.999 |

Observation, not part of this change: the pressed look of "Keep local copy" is a faint tint, and the second reader is only 0.66 sure it reads as pressed. The proof checks `aria-pressed="true"` programmatically, so the state is right; whether the tint should be stronger is a design question for the maintainers.

## Verification matrix

| Check | Command | Outcome |
| --- | --- | --- |
| Unit & UI tests | `npm test` | PASS — 217 files, 2049 tests |
| Production build | `npm run build` | PASS (`tsc -b && vite build`) |
| Tier-2 privacy proof | `npm run proof:privacy` | PASS — evidence above |
| Buyer veto | `npm run veto` | PASS — 41 of 41 overruled (see below) |
| Docs drift | `npm run docs:check-drift` | PASS |
| Wiki sync | `npm run docs:check-wiki` | NOTE — the GitHub wiki has no pages yet; unchanged |
| Zero-leak hygiene | `npm run hygiene` | PASS |
| DCO sign-off | `npm run dco` | PASS |
| Dependency audit | `npm audit --audit-level=low` | 0 vulnerabilities |

## Found on the way — buyer veto BV-28 (fixed, harness only)

The first `npm run veto` run on this branch failed with 1 of 41 upheld: **BV-28** "The picture saved is not a PNG…". The cause is not the product: the app makes no `fetch` call at all. The harness reads a saved chart picture with `fetch('data:image/png;base64,…')` **inside the page** (`scripts/lib/picture.mjs`), and the Content-Security-Policy hardened in `df492e3` (`connect-src 'self'`) refuses a data URL. The harness now decodes the base64 straight into a `Blob` for `createImageBitmap`, so the veto measures the picture again and the policy stays as strict as it is. This is unrelated to #115 and sits in its own commit; the CSP was not loosened.

## Documents brought in step

- `docs/wiki/Datenschutz-und-Architektur.md` — "Always kept" names three settings; the sort lists are described as content that goes with the switch.
- `README.md` — the custom list "stays in your browser" only while Keep local copy is on.
- `SECURITY.md` — the live-demo paragraph and "Session data" state the rule for `opengrid:sortLists`.
- `CHANGELOG.md` — entry under Unreleased.
