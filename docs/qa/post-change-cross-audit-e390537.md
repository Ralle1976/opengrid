# Post-Change Cross-Audit (`e390537`)

- **Target:** `main` @ `e39053799401ce85dccf80f8a37de7738f4bcf0f` ("Merge the privacy fix for custom sort lists (#115)", fix commit `d1193b8`)
- **Scope:** Full 5-stage closed-loop QA cross-audit of PR #115 — custom sort lists (`opengrid:sortLists`) now follow the "Keep local copy" switch — expanding beyond the diff into every consumer of the browser storage, the save queue and its deferred wipes, the start path, the "Delete all" path, cross-tab behaviour, the Sort dialog and its mounting, both interface languages, and the documents and proofs that promise the behaviour:
  1. **Vor-Triage & Gate S Cross-Cutting Scan:** Read the 17 changed files of `d1193b8` and, around them, every storage consumer under the `opengrid:` prefix (`workbook:v1`, `sortLists`, `keepLocalCopy`, `locale`, `tourSeen`) and the session database (`open-suite-session` / `sessions`), the save queue (`queueSave`, `afterPending`, `saveNow` in `src/hooks/useWorkbookSession.ts`), the `storage` listener, the start effect, the keep and delete controls, the conditional mount of the Sort dialog, the i18n catalogues (EN/DE), `docs/SPEC_WALL.md`, `docs/ACCEPTANCE_TESTS.md`, the wiki page on privacy, and the real-browser privacy proof (`scripts/lib/privacyProbes.mjs`, `scripts/privacy-proof.mjs`).
  2. **Guided E2E:** Playwright Chromium (headless, `--mute-audio`) against the dev server **and** the production `vite preview` build: 42 checks per run over eight scenario groups (list without keep, list with keep across a reload, stale and malformed list payloads at start, "Delete all", two tabs, save-queue races, focus and Escape, multi-viewport layout), in English and German.
  3. **Layout & Visual:** 30 screenshots over Desktop FHD (`1920x1080`), Tablet Portrait (`820x1180`), Smartphone Portrait (`393x852`) and Smartphone Landscape (`852x393`), in Light and OS Dark contexts; DOM bounding boxes of the dialog, the top bar and the keep control; OmniParser V2 (local, DirectML backend) over 10 of the shots; visual inspection of the committed shots.
  4. **Second opinion:** two read-only workers of another model family (MiniMax M3 and M3.1-Flash) checked the findings' positions and looked for blind spots in the diff; their one new claim (the deferred wipe) was reproduced in the browser before it was filed.
  5. **Issue Reconciliation & Filing:** Checked all 29 open issues (`#64`–`#70`, `#74`–`#77`, `#79`–`#81`, `#94`–`#105`, `#112`–`#114`) for duplicates; filed 3 newly confirmed findings (`#116`–`#118`). Diagnosis only; no production code was edited.

## Verification Matrix

| Check | Command | Outcome | Notes |
| --- | --- | --- | --- |
| Unit & UI Tests | `npm test` | PASS | 217 files, 2049 tests, 0 failures |
| Production Build | `npm run build` | PASS | `tsc -b && vite build` clean (`v0.3.0 · e390537`) |
| Tier-2 Privacy Proof | `npm run proof:privacy` | PASS | A list left by an earlier version is gone at a start without keep (`legacySortLists: null`), keep off removes `opengrid:sortLists` (`sortListsAfterKeepOff: null`), the dialog says so when a list was not kept |
| Buyer Veto E2E | `npm run veto` | PASS | 41 of 41 objections overruled against the production build |
| Guided E2E (dev server) | Playwright observation script | PASS with findings | 38 of 42 checks; the 4 misses are `#116` (three paths) and the wording check of `#117` |
| Guided E2E (production build) | Playwright observation script | PASS with findings | 38 of 42 checks, same misses; 0 real browser errors |
| Layout & Visual | DOM boxes + OmniParser V2 + screenshots | PASS | 0 layout offenders, dialog fully inside the viewport on every viewport, 0 clipped texts; details below |
| Timing reproduction | Playwright storage timeline | Finding | `#118`: with a slow save the keep-off wipe runs 1435 ms after the switch is back on |
| Zero-Leak Guard | `npm run hygiene` | PASS | Worktree + published history + `HEAD` clean |
| Docs Drift | `npm run docs:check-drift` | PASS | App, walkthroughs, features, manual, wiki sources and help in step |
| DCO Sign-Off | `npm run dco` | PASS | 56 commits checked, 2 in baseline |
| Dependency Audit | `npm audit --audit-level=low` | PASS | 0 vulnerabilities |
| Wiki Sync | `npm run docs:check-wiki` | PASS (note) | Reports the GitHub Wiki as having no pages (`#65`, `#80` open) |

Two readings in the production run differ from the dev run and are timing of the reading script, not findings: the keep-off notice was read before it rendered (the dev run has its text), and the German dark shot still shows the "on" message because the notice changes once the asynchronous database deletion has finished.

## New Confirmed Findings (GitHub Issues)

1. **`#116` — `[qa-key:privacy-storage:sort-list-with-keep-off-lasts-only-while-dialog-open]`**
   - `src/components/SortDialog.tsx:66` + `src/components/WorkbenchDialogs.tsx:77-89`: a list made without a stored copy lives only in the `useState` of the conditionally mounted dialog; `readOwnLists()` (`src/core/sortLists.ts:125`) answers `[]` while keep is off.
   - Verified live, on both builds, through three paths (Cancel, Sort, and keep on with a refused write): the note promises "it lasts as long as this page is open" (`en/sorting.ts:36`, `de/sorting.ts:38`, `docs/SPEC_WALL.md:78`, `docs/wiki/Datenschutz-und-Architektur.md:17`, `docs/ACCEPTANCE_TESTS.md:63`), but the reopened dialog offers only the four built-in lists and "Custom List…".
   - Pre-existing since the initial release (`8a1441a`), not a regression of #115; privacy is not affected.

2. **`#117` — `[qa-key:privacy-storage:keep-off-notice-omits-the-deleted-sort-lists]`**
   - `src/core/localState.ts:21-22` + `src/hooks/usePrivacyControls.ts:31-41`: keep off now deletes the lists with the workbook copy and keep on brings back the workbook only, while `privacy.keptOffDone` (`en/shell.ts:51`, `de/shell.ts:53`) still says "the stored copy was deleted."
   - Verified live: lists and workbook copy removed on keep off; workbook written again on keep on, the list not offered any more, notice "Keeping a local copy is on: changes are stored in this browser."

3. **`#118` — `[qa-key:privacy-storage:keep-off-wipe-runs-after-the-switch-is-back-on]`**
   - `src/hooks/usePrivacyControls.ts:25-42` + `src/hooks/useWorkbookSession.ts:58-75`: the keep-off wipe is chained behind the saves on their way and never reads the switch again; the keep-on save is chained behind the wipe.
   - Verified live with a storage timeline. Storage as it is: the wipe ran 43 ms before the switch was back on. With the save answering 1.5 s late (standing in for a full workbook, a throttled tab or a slow phone): switch off at t=4202, back on at t=4235, lists and workbook copy removed at t=5670 — 1435 ms after the switch was on again; final state switch on, `aria-pressed="true"`, lists gone, notice "Keeping a local copy is on".
   - Before #115 this ordering was harmless (only the workbook copy was touched, which the keep-on click rewrote); low severity because the window is the duration of the saves in flight.

## What Was Confirmed Working (Both Builds)

- Keep ON: a list taken from the cells is stored, offered again after a reload beside the restored title and cells; keep off removes `opengrid:sortLists` and `opengrid:workbook:v1`.
- A start without keep throws away a list left behind and keeps the language (`opengrid:locale` stays).
- A start with keep on leaves a malformed, wrongly shaped or `null` list payload alone; the dialog opens without an own list (also in German) and a new list overwrites the payload cleanly.
- "Delete all": `localStorage` is empty afterwards, the workbook is back to "Untitled Workbook", and a new list can be stored again.
- Two tabs: when tab B turns keep off, tab A shows the switch as off, the shared storage is clean, and tab A's write is gated.
- Autosave race and off → on → off end with empty storage while the switch shows off.
- After "Use this list" the focus returns to "Order of level 1"; Escape closes the dialog.

## Visual & DOM Layout Evidence

The screenshots under `docs/qa/post-change-cross-audit-e390537/` were rendered against the production build (`vite preview`, `--mute-audio`) and visually inspected:

- `desktop-fhd-light-sort-list-not-kept.png` (`1920x1080`, EN, Light): proof of `#116` — the dialog shows "The browser did not keep the list: it lasts as long as this page is open." with the list selected; dialog `700,323 520x433`, fully visible.
- `desktop-fhd-dark-keep-off-notice.png` (`1920x1080`, EN, OS Dark): proof of `#117` — "Keeping a local copy is off; the stored copy was deleted."; the notice clears the sheet tabs.
- `phone-portrait-light-sort-editor.png` (`393x852`, EN, Light): custom list editor with `369x744` inside the viewport, nothing scrolled away, "Sort" `45x44`.
- `phone-portrait-dark-sort-list-not-kept.png` and `phone-portrait-dark-de-sort-list-not-kept.png` (`393x852`, OS Dark): the note in English and in German ("Der Browser hat die Liste nicht behalten: Sie gilt, solange diese Seite offen ist."), dialog `369x665`.
- `phone-landscape-dark-sort-editor.png` (`852x393`, OS Dark): dialog `166,8 520x377` inside the viewport with an inner scroll (`overflow-y: auto`).
- `tablet-portrait-light-sort-list-not-kept.png` (`820x1180`, EN, Light): dialog `150,373 520x433`, fully visible.

DOM measurement and OmniParser V2:

- On all 30 shots `layoutOffenders` is empty and no text of the dialog is clipped; `document.scrollWidth` equals the viewport width on `393x852`, `852x393`, `820x1180` and `1920x1080`.
- OmniParser V2 over 10 shots (4 dev, 6 production): 15–35 boxes each, no real overlap — every partially overlapping pair is a nested or doubled detection of one element (split button, brand, footer link, sheet tab strip). The only boxes reaching past an edge belong to the brand mark on `393x852` (4–5 px past the left edge); the DOM places it at `x: 2, y: 16, 20x20`, so this is a detector artefact, not clipping.
- The keep control measures `124x28` (desktop), `44x44` (phone portrait), `44x30` (phone landscape) and `34x28` (tablet); the sizes under 44 px are the open issue `#75` and are not duplicated.

Observations that are not filed:

- Smartphone landscape (`852x393`) is the only viewport where the Sort dialog scrolls: opened, its content is 489 px in a 375 px area and the "Sort" / "Cancel" row sits 51 px below the fold; one wheel turn or swipe reaches it. This does not depend on #115 (it is the same without the two note lines) and nothing is unreachable.
- The app has no dark theme (no `prefers-color-scheme` rule in the stylesheets), so the OS Dark contexts render the same light surface as in the `b5f17bf` audit.

## Open Pre-Existing Issues (Unchanged Scope, Not Duplicated)

- `#64`, `#65`, `#66`, `#67`, `#68`, `#69`, `#70`, `#74`, `#75`, `#76`, `#77`, `#79`, `#80`, `#81`, `#94`, `#95`, `#96`, `#97`, `#98`, `#99`, `#100`, `#101`, `#102`, `#103`, `#104`, `#105`, `#112`, `#113`, `#114` remain open and were not duplicated.
