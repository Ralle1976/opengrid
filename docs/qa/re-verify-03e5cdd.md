# Post-Fix Re-Verify & Full-Workflow QA Audit (`03e5cdd`)

- **Target:** `main` @ `03e5cdd074afb8e43bc6b44aad28162ddccacad1` ("fix(engine,io): preserve template styles/colWidths and ODS validation bands (#84, #87)") and preceding security batch `a76e3a1` ("fix(security): resolve security audit batch #82-#89")
- **Scope:** Full 5-stage closed-loop QA re-verify and cross-cutting workflow audit:
  1. Gate S cross-cutting scan across all touched modules and sibling readers/writers (`workbookLoad`, `workbookRead`, `sessionRestore`, `csv`, `sheetRead`, `odsValidationRead`, `odsValidation`, `odsStyles`, `odsInject`, `odsRulesRead`, `xlsxFilterRead`, `odsFeaturesRead`, `odsNames`, `xlsxValidation`, `idbStorage`).
  2. Full automated verification suite (`npm test`, `npm run build`, `npm run veto`, `npm run proof:privacy`, `npm run hygiene`, `npm run dco`, `npm run docs:check-drift`, `npm run docs:check-wiki`, `npm audit`).
  3. Guided E2E browser workflows on the production build (`vite preview`) across Desktop FHD (`1920x1080`), Tablet Portrait (`820x1180`), Smartphone Portrait (`393x852`), and Smartphone Landscape (`852x393`), in English and German, with Light and OS Dark (`prefers-color-scheme: dark`) contexts, including DOM bounding-box / `elementFromPoint` / overflow measurements and visual inspection of all rendered screenshots.
  4. Code-Guard review of the `03e5cdd` diff.
  5. Issue reconciliation and filing of newly confirmed findings (diagnosis only; no production code edits).

## Verification Matrix

| Check | Command | Outcome | Notes |
| --- | --- | --- | --- |
| Unit & UI Tests | `npm test` | PASS | 214 files, 1975 tests, 0 failures |
| Production Build | `npm run build` | PASS | `tsc -b && vite build` clean (`v0.3.0 · 03e5cdd`) |
| Buyer Veto E2E | `npm run veto` | PASS | 41 of 41 objections overruled against production build |
| Tier-2 Privacy Proof | `npm run proof:privacy` | PASS | Keep OFF default, stale state discarded on start, 1-click Delete All removes IndexedDB + localStorage |
| Guided E2E & Visual Audit | Playwright against `vite preview` | PASS with findings | 0 console errors, 0 external network requests, 0 horizontal overflow, 0 clipped controls across Desktop/Tablet/Mobile; live browser proof captured for `#90` and `#93` |
| Docs Drift | `npm run docs:check-drift` | PASS | App, walkthroughs, manual, wiki sources, and help in step |
| Zero-Leak Hygiene | `npm run hygiene` | PASS | Worktree + published history + `HEAD` clean |
| DCO Sign-Off | `npm run dco` | PASS | 42 commits checked, 2 in baseline |
| Dependency Audit | `npm audit --audit-level=low` | PASS | 0 vulnerabilities (`#88` verified) |
| Wiki Sync | `npm run docs:check-wiki` | PASS (note) | Reports GitHub Wiki as uninitialized (`#65` open) |

## Re-Verification of `03e5cdd` & `a76e3a1` (#82–#89)

- **#82 (CSV/HTML text-table apostrophe guard):** Verified for immediate CSV and HTML `.xls` imports (`unsafeCells` populated, `isFormulaCell === false`). **Cross-cutting gap filed as `#90`:** reloading a kept browser session re-arms neutralized unsafe formulas and literal `=` text into live HyperFormula formulas.
- **#83 (CSV export numeric `formatCode` guard + signed positive numbers):** Verified — crafted formula-like numeric `formatCode` payloads are neutralized (`'+1+12`, `'+SUM(A1)3`, `'=cmd|...`), while safe signed numbers (`+5`, `+15.7%`, `+$1,234.50`, `-5`, `-$1,234.50`, `+1.00E+01`) stay untouched.
- **#84 (ODS repeat-expansion DoS guard & whole-column validation bands):** Verified — repeat-bomb ODS files and >`MAX_CELLS` distinct validation bands throw `ImportError('limit')` cleanly without altering the open workbook (verified live in Chromium). **Sibling/downstream gaps filed as `#91` (ODS validation writer), `#92` (ODS style parser regex), and `#93` (`fillWorkbook` clamping whole-column validations back to row 49 on load).**
- **#85 (Validation formula C2 guard):** Verified on XLSX/ODS import, session sanitization, and export.
- **#86 (IndexedDB cleanup fallback when `indexedDB.databases()` unavailable):** Verified in unit/E2E suite and `npm run proof:privacy`.
- **#87 (Sanitized session `styles`/`colWidths` + template preservation):** Verified for XML-injection safety and direct `styles`/`colWidths` preservation on reload and export. **Downstream gap filed as `#93`:** `fillWorkbook` still leaves `rowHeights`, `merges`, `validations`, and visible grid dimensions (`rows`/`cols`) capped at `DEFAULT_ROWS`/`DEFAULT_COLS` (`50x16`), making preserved template rows/columns unreachable in the UI after reload.
- **#88 (`parse5` / `jsdom` vulnerability):** Verified — `npm audit --audit-level=low` reports 0 vulnerabilities.
- **#89 (ODS named-range/named-expression XML escaping):** Verified — sheet names containing `&`, `"`, `<`, `>` export as well-formed XML and round-trip cleanly.

## Code-Guard Review (`03e5cdd` Diff)

- **Scorecard:** Comments 🟢 · Abstraction 🟢 · Error Handling 🟢 · Naming 🟢 · Complexity 🟢 · Idiom 🟢
- **Verdict:** Handwerklich (0 red). The diff uses linear control flow, explicit `ImportError` propagation in `parseOdsFeatures`, concise domain names (`SAFE_SIGNED_NUMBER`, `markedRuns`), and focused regression tests.

## New Confirmed Findings (GitHub Issues)

1. **`#90` — `[qa-key:session-restore:neutralized-unsafe-formulas-rearmed-on-reload]`**
   - `snapshotOfWorkbook` (`src/hooks/sessionRestore.ts`) saves `data: engine.extractSheetMatrix(index, true)` without `textCells` or `unsafeCells`, and `extractSheetMatrixOf` (`src/engine/workbookRead.ts`) strips HyperFormula's leading-apostrophe text marker.
   - On reload, `fillWorkbook` (`src/engine/workbookLoad.ts`) loads every `=`-prefixed text cell as a live formula: C2-neutralized `=WEBSERVICE("https://example.invalid/x")` becomes a live formula (`#NAME?`, `isFormulaCell === true`) and literal text `'=10+5` evaluates to `15`.
   - Live browser proof: `re-verify-03e5cdd/desktop-light-unsafe-csv-before-reload.png` vs `re-verify-03e5cdd/desktop-light-unsafe-csv-after-reload.png`.

2. **`#91` — `[qa-key:ods-export:validation-export-drops-rules-shifts-rows-and-emits-stray-gt]`**
   - Three confirmed defects in `src/engine/io/odsValidation.ts`:
     - `planMarks` (line 37) uses `Math.min(MAX_ROWS - 1, ...rules.map((rule) => rule.maxRow))` instead of `Math.max`, dropping or truncating multi-rule validation sheets on ODS export.
     - `markTableBody` (lines 117–121) truncates repeated empty row bands at `plan.lastRow + 1`, shifting subsequent rows/styles upward (verified: styled row `11:0` shifted to `5:0`).
     - `markRow` (line 87) appends an extra `>` after `open` (`</table:table-cell>>` / `<table:table-cell ... />>`), emitting stray `>` text nodes directly inside `<table:table-row>`.
     - Also notes default `errorStyle: 'stop'` without custom error text downgrading to `'warning'` on ODS round-trip.

3. **`#92` — `[qa-key:ods-import:greedy-cell-regex-drops-and-shifts-styles]`**
   - `src/engine/io/odsStyles.ts:239` uses greedy `([^>]*)` before `(?:\/>|...)`, swallowing self-closing empty cells (`<table:table-cell />`) up to the next `</table:table-cell>`.
   - Verified: in `['A', null, null, null, 'E', 'F']` with styles on `0:3` and `0:5`, ODS round-trip drops `0:3` and shifts `0:5` onto `0:2`.
   - Flags sibling greedy regexes in `src/engine/io/odsRulesRead.ts:157` and `src/engine/io/xlsxFilterRead.ts:49`.

4. **`#93` — `[qa-key:workbook-load:template-bounds-and-whole-column-validations-clamped-to-default-grid]`**
   - `fillWorkbook` (`src/engine/workbookLoad.ts:241-265`) still computes `rows`/`cols` solely from `sheetData.data` (`50x16`), immediately clamping `#84` whole-column ODS validations from `maxRow: 9999` down to `49`, dropping template `rowHeights` beyond row 50, collapsing merges beyond row 50 onto row 49, and shrinking the visible grid on session reload (`aria-rowcount` drops from `211` to `50` in Chromium).

## Visual & DOM Layout Evidence

All screenshots under `docs/qa/re-verify-03e5cdd/` were rendered against the production build (`vite preview`, `--mute-audio`) and visually inspected:

- `desktop-light-unsafe-csv-before-reload.png` (`1920x1080`, EN, Light): C2 notice banner, neutralized `B2`, literal `B3`, evaluated `B4`, version badge `v0.3.0 · 03e5cdd`, 0 layout offenders.
- `desktop-light-unsafe-csv-after-reload.png` (`1920x1080`, EN, Light): live proof of `#90` (`B2` -> `#NAME?`, `B3` -> `15` after Keep ON + reload).
- `desktop-dark-sample-ledger.png` (`1920x1080`, EN, OS Dark): Loan & Amortization Schedule rendered cleanly with intact contrast and visible version badge.
- `mobile-portrait-light-de.png` & `mobile-portrait-dark-de.png` (`393x852`, DE, Light & OS Dark): Finanz- & Tilgungsplan loaded cleanly, 0 horizontal overflow, 0 layout offenders, version badge visible.
- `mobile-landscape-light.png` (`852x393`, EN, Light): 209 px usable grid height (7 visible rows), 0 overflow, 0 clipped chrome controls.
- `tablet-portrait-light.png` (`820x1180`, EN, Light): 927 px usable grid height, 0 overflow, 0 clipped chrome controls.

## Open Pre-Existing Issues (Unchanged Scope)

- `#64`, `#66`, `#67`, `#68`, `#69`, `#70`, `#74`, `#75`, `#76`, `#77`, `#79`, `#80`, `#81`, `#65` remain open and were not duplicated.
