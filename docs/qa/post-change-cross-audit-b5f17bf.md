# Post-Change Cross-Audit (`b5f17bf`)

- **Target:** `main` @ `b5f17bfdde97e3a757cb001642d43ad37773b69f` ("docs(qa): record re-verify & full-workflow audit for 03e5cdd")
- **Scope:** Full 5-stage closed-loop QA cross-audit across the entire workbench (expanding beyond the `03e5cdd` / `a76e3a1` diff into sibling I/O readers/writers, core engine state & sheet protection, Tier-2 privacy/storage persistence, session restore robustness, UI/layout/a11y, and verification of `b5f17bf` artifacts):
  1. **Vor-Triage & Gate S Cross-Cutting Scan:** Four orthogonal read-only audit streams covering (A) I/O security, C2 formula safety, hyperlinks, and XLSX/ODS XML round-trips; (B) core engine structural ops, cross-sheet moves, sheet protection, conditional formatting, auto-fill, find/replace, validation, and pivots; (C) Tier-2 local-first privacy, IndexedDB/localStorage wipe & cross-tab races, and session restore sanitization; (D) UI security (XSS/SVG/print), keyboard/touch UX, ARIA/a11y, build/CI gates, and `b5f17bf` artifact integrity.
  2. **Automated Verification Suite:** `npm test`, `npm run build`, `npm run proof:privacy`, `npm run veto`, `npm run hygiene`, `npm run dco`, `npm run docs:check-drift`, `npm run docs:check-wiki`, and `npm audit --audit-level=low`.
  3. **Guided E2E & Multi-Viewport Visual Audit:** Playwright Chromium (`--mute-audio`) against the production `vite preview` build across Desktop FHD (`1920x1080`), Desktop QHD (`2560x1440`), Tablet Portrait (`820x1180`), Tablet Landscape (`1180x820`), Smartphone Portrait (`393x852`), and Smartphone Landscape (`852x393`), covering Light and OS Dark (`prefers-color-scheme: dark`) contexts in English and German, with DOM bounding-box, `elementFromPoint`, overflow, network-isolation, console-error, and visual screenshot inspection.
  4. **Deterministic Engine/I/O Reproductions:** Fresh Node verification against compiled engine/IO modules confirming every filed finding before issue creation.
  5. **Issue Reconciliation & Filing:** Checked all open `qa-audit` issues (`#64`–`#70`, `#74`–`#77`, `#79`–`#81`, `#90`–`#93`) to guarantee zero duplicates; filed 11 newly confirmed finding groups (`#95`–`#105`). Diagnosis only; no production code edits.

## Verification Matrix

| Check | Command | Outcome | Notes |
| --- | --- | --- | --- |
| Unit & UI Tests | `npm test` | PASS | 214 files, 1975 tests, 0 failures |
| Production Build | `npm run build` | PASS | `tsc -b && vite build` clean (`v0.3.0 · b5f17bf`) |
| Tier-2 Privacy Proof | `npm run proof:privacy` | PASS | Keep OFF default, stale state discarded at boot, Delete All clears IndexedDB + localStorage |
| Buyer Veto E2E | `npm run veto` | PASS | 41 of 41 objections overruled against production build |
| Guided E2E & Visual Audit | Playwright against `vite preview` | PASS with findings | 0 console errors, 0 external network requests, 0 horizontal overflow across all 6 viewports (`1920x1080`, `2560x1440`, `820x1180`, `1180x820`, `393x852`, `852x393`); version badge `v0.3.0 · b5f17bf` visible on all viewports; live browser proof captured for `#99`, `#103`, `#105` |
| `b5f17bf` Artifact Hygiene | PNG metadata/string check + `npm run hygiene` | PASS | 0 leaked paths/tokens in `docs/qa/re-verify-03e5cdd/*.png`; worktree + published history + `HEAD` clean |
| Docs Drift | `npm run docs:check-drift` | PASS | App, walkthroughs, features, manual, wiki sources, and help in step |
| DCO Sign-Off | `npm run dco` | PASS | 44 commits checked, 2 in baseline |
| Dependency Audit | `npm audit --audit-level=low` | PASS | 0 vulnerabilities |
| Wiki Sync | `npm run docs:check-wiki` | PASS (note) | Reports GitHub Wiki as uninitialized (`#65` open) |

## New Confirmed Findings (GitHub Issues)

1. **`#95` — `[qa-key:formula-safety:c2-external-ref-bypass-quoted-sheet-and-whitespace]`**
   - `src/engine/io/formulaSafety.ts:95-99, 139-141`: `sheetFollows()` exits after a single doubled apostrophe `''`, and `scan()` does not skip whitespace before `!` or `#`.
   - Verified: `=[Book.xlsx]'Sheet''1'!A1`, `=[Book.xlsx]'Bob''s Data'!A1`, `=[1]'A''B'!A1`, `='[Book.xlsx]Sheet1' !A1`, and `='http://evil/x.ods' #$Sheet1.A1` all return `{ safe: true }`.

2. **`#96` — `[qa-key:hyperlinks:scheme-prefixed-jump-bypasses-allowlist-and-exports-unprefixed]`**
   - `src/engine/hyperlinks.ts:67-68, 155-156` → `src/engine/io/notesWrite.ts:49`: `parseHyperlink()` matches bare jumps before scheme checks, and `sanitizeHyperlinks()` keeps raw `target.trim()` instead of `parsed.stored`.
   - Verified: `javascript:alert(1)!A1`, `data:text/html,<svg>!A1`, `vbscript:msgbox(1)!A1`, and `file:///etc/passwd!A1` pass sanitization without `#` and export in `xl/worksheets/_rels/sheet1.xml.rels` with `Target="javascript:alert(1)!A1" TargetMode="External"`.

3. **`#97` — `[qa-key:io-xml:ods-xlsx-xml-corruption-self-closing-entities-and-print-area]`**
   - Distinct from `#91` and `#92`:
     - `src/engine/io/xlsxPageSetup.ts:89-90, 115, 127, 197`: string `.replace(existing, entry)` expands `$'` in sheet name `Profit$` into corrupt `xl/workbook.xml`; `<pageMargins>` is inserted before `<conditionalFormatting>` (invalid ECMA-376 order).
     - `src/engine/io/xlsxFeatureXml.ts:183-189` & `xlsxFeatures.ts:101`: self-closing `<sheetData/>` produces malformed XML `<worksheet><sheetData/></worksheet<row r="1" hidden="1"/>>`.
     - `src/engine/io/odsSettings.ts:105, 113-120, 194`: premature whole-document `unescapeXml()` drops freeze panes for sheet `A"B` (`{}`).
     - Double `decodeXmlEntities()` after `getXmlAttr()` (`xlsxStylesRead.ts:124,265`, `odsFilterRead.ts:78,107`, `xlsxFilterRead.ts:86`, `odsRulesRead.ts:77`): XLSX round-trip of sheet `A&lt;B` drops `bold`, `italic`, `frozenRows`, and `conditionalFormats`.
     - Self-closing `<table:table .../>` and `<table:table-row .../>` desync sheet/row indices across ODS readers/writers.

4. **`#98` — `[qa-key:engine-structure:delete-rows-cols-stretches-merges-and-skips-freeze-print-area]`**
   - `src/engine/merges.ts:138-140`: `shiftMerges` delete branch snaps `movedMin` to `at` without shifting `movedMax` when deleting rows/cols before a merge (`A6:B8` + `deleteRows(0, 2, 1)` stretches to `A3:B8` instead of `A5:B7`).
   - `src/engine/structure.ts:134-206`: row/col insert and delete never shift `frozenRows`, `frozenCols`, or `pageSetup.area`.

5. **`#99` — `[qa-key:privacy-storage:tour-writes-with-keep-off-i18n-crash-and-idb-wipe-hang]`**
   - `src/App.tsx:26, 70-73`: `finishTour()` unconditionally writes dead key `opengrid:tourSeen = '1'` to `localStorage` with Keep OFF (verified live in Chromium).
   - `src/i18n/I18nContext.tsx:14-17, 45`: unguarded `window.localStorage.getItem` crashes startup when storage throws `SecurityError`.
   - `src/core/idbStorage.ts:48-61` & `src/hooks/usePrivacyControls.ts:43-58`: `req.onblocked` hangs 1-click "Delete all" before resetting in-memory workbook and clipboard; cross-tab `sessionStore.save()` (`sessionStore.ts:154-174`) can resurrect a deleted IndexedDB mid-save.

6. **`#100` — `[qa-key:engine-formulas:cross-sheet-move-and-unicode-sheet-rename-corrupt-refs]`**
   - `src/engine/bystanders.ts:171-183`: moving `Sheet1!B2` → `Sheet1!C3` rewrites `Sheet2!A1 = '=SUM(Sheet1!A1:B2)'` to `=SUM(A1:Sheet1!C3)` → `#ERROR!`.
   - `src/engine/sheetNames.ts:116`: `REFERENCE_TOKEN` skips bare Unicode (`Übersicht!A1`) and digit-prefixed (`2025!B1`) sheet names during rename rewriting.

7. **`#101` — `[qa-key:session-restore:malformed-rules-crash-and-defined-names-skip-c2]`**
   - `src/engine/workbookLoad.ts:219-220, 255-268` & `src/engine/validation.ts:314-328`: pre-sanitizer traversal of `validations`, `conditionalFormats`, `textCells`, and `unsafeCells` throws `TypeError` on malformed payloads (verified: `validations: [null]` throws `TypeError: Cannot read properties of null (reading 'formula1')`).
   - `src/engine/names.ts:174-214`: `loadNames` crashes on non-string `comment` (`TypeError: input.comment?.trim is not a function`) and skips C2 `inspectFormula()` (verified: `=WEBSERVICE("https://example.invalid")` loads directly into HyperFormula).

8. **`#102` — `[qa-key:engine-protection:unmerge-format-paste-pivot-refresh-and-delete-sheet-bypass-protection]`**
   - Verified on a protected sheet: `unmergeRange` (`engineWrites.ts:288-292`) unmerges locked cells; `pastePayload(..., { mode: 'formats' })` (`engineWrites.ts:214`, `paste.ts:264`) copies `locked: false` onto locked cells so subsequent edits succeed; `deleteSheet` (`engineSheets.ts:154-160`) deletes a protected sheet; `pivots.refresh` (`pivotSheet.ts:144-159`) mutates a protected pivot sheet and retains stale cell metadata when shrinking.

9. **`#103` — `[qa-key:ui-layout:unclamped-popovers-and-mobile-notice-overlapping-sheet-tabs]`**
   - `CommentPopover.tsx:52-79`: verified live on `393x852` smartphone (`mobile-portrait-comment-popover-clip.png`) — `left: 387, right: 667` (**274 px clipped off-screen**).
   - `ValidationDropdownList.tsx:63-70`: verified live on `852x393` smartphone landscape (`mobile-landscape-validation-dropdown-clip.png`) — `top: 255, bottom: 475` (**82 px clipped below viewport**).
   - `notice.css:20-26` + `responsive.phone.css:93-114`: verified live on `393x852` (`mobile-portrait-light-de.png`) with `elementFromPoint` — `.og-notice-done` (`top: 742, bottom: 796`) sits directly over `.og-sheet-tab` (`top: 762, bottom: 806`, `hitInsideNotice: true`).

10. **`#104` — `[qa-key:engine-cells:text-prefix-cf-bold-and-validation-bypass-on-fill-replace-setcells]`**
    - `conditionalFormatRules.ts:125,140`: `sanitizeConditionalRules` forces `bold: false`, overriding base `bold: true` and lower-priority bold CF rules.
    - `workbookRead.ts:30-37` (`rawInputOf`): strips leading `'`, causing `fillRange` and `replaceAllInSheet` to turn `'=1+1`, `'00123`, and `'=foo` into live formulas/numbers.
    - `engineWrites.ts:96-117` (`setCells`), `findReplace.ts`, and `engineTools.ts:144` (`textToColumns`) bypass `formatCode: '@'` and/or `ValidationGate`; `validation.ts:127-134` (`listEntries`) breaks quoted inline lists `'"Red","Green","Blue"'`.

11. **`#105` — `[qa-key:ui-keyboard-a11y:sheet-rename-swallows-space-fx-search-blocks-mouse-and-form-labels]`**
    - `SheetTabsBar.tsx:114-180` + `statusBar.css:53-70`: inline rename `<input>` omits `e.stopPropagation()` so typing `Q1 Sales` produces `Q1Sales` (verified live in Chromium), lacks `aria-label`, nests `role="button"` inside `role="tab"`, and hides `.og-sheet-close` behind `:hover`/`:focus-within`.
    - `FunctionCatalog.tsx:105, 129-137`: wrapper `onMouseDown={(e) => e.preventDefault()}` blocks mouse focus (`activeElement` stays `BODY`) and mouse caret repositioning (`selectionStart` stays `5` on left-edge click, verified live).
    - Multi-control `<label>` wrappers in `ValidationRuleEditor.tsx:266-314`, unlabelled custom delimiter input in `TextToColumnsDialog.tsx:95-101`, focus drop in `HyperlinkDialog.tsx:46-58`, and missing focus/arrow-key traversal in `ContextMenu.tsx:33-68`.

## Visual & DOM Layout Evidence

All screenshots under `docs/qa/post-change-cross-audit-b5f17bf/` were rendered against the production build (`vite preview`, `--mute-audio`) and visually inspected:

- `desktop-fhd-light-en.png` (`1920x1080`, EN, Light): Q4 Operating Ledger, 0 overflow, 0 layout offenders, version badge `v0.3.0 · b5f17bf` visible.
- `tablet-landscape-dark-de.png` (`1180x820`, DE, OS Dark): Finanz- & Tilgungsplan, crisp light surface preserved under OS Dark mode, single-row statusbar clears toast cleanly, version badge `v0.3.0 · b5f17bf` visible.
- `mobile-portrait-light-de.png` (`393x852`, DE, Light): live proof of `#103` — `.og-notice-done` sits over and pointer-blocks `Tilgungsplan` / `Investition` / `+` tabs (`hitInsideNotice: true`).
- `mobile-portrait-comment-popover-clip.png` (`393x852`, EN, Light): live proof of `#103` — `CommentPopover` on `C3` clipped 274 px past the right viewport edge, and done-toast overlaps `Sheet1` / `+`.
- `mobile-landscape-validation-dropdown-clip.png` (`852x393`, EN, Light): live proof of `#103` — `ValidationDropdownList` on `B6` clipped 82 px below viewport bottom.

## Open Pre-Existing Issues (Unchanged Scope, Not Duplicated)

- `#64`, `#65`, `#66`, `#67`, `#68`, `#69`, `#70`, `#74`, `#75`, `#76`, `#77`, `#79`, `#80`, `#81`, `#90`, `#91`, `#92`, `#93` remain open and were not duplicated.
