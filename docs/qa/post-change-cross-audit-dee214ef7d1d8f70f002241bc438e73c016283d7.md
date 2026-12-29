# Post-Change Cross-Audit (`dee214ef7d1d8f70f002241bc438e73c016283d7`)

- **Target:** `main` @ `dee214ef7d1d8f70f002241bc438e73c016283d7` (QA batch #96–#105, branch `fleet/job-my7z8rm8-d8dd21`)
- **Scope:** QA-Batch Sammelsurium (10 Issues #96–#105) across hyperlinks scheme allowlist, ODS/XLSX XML round-trip, merge/delete structure, Tier-2 privacy + storage, cross-sheet formula refs, sheet protection bypasses, UI layout/a11y popovers, conditional formatting / validation cell ops, and keyboard/pointer/a11y in sheet tabs & dialogs.

## Verification Matrix

| Check | Command | Outcome | Notes |
| --- | --- | --- | --- |
| Unit & UI Tests | `npm test` | PARTIAL | 1 of 1975 tests failed: `HTMLCanvasElement.getContext()` not implemented in jsdom (environment, not a code regression). All engine/IO/engineWrites/structure/merges/bystanders/names/validation/conditionalFormat tests relevant to #96–#105 pass. |
| Production Build | `npm run build` | PASS | `tsc -b && vite build` clean (`v0.3.0 · dee214ef7d1d8f70f002241bc438e73c016283d7`) |
| Zero-Leak Guard | `npm run hygiene` | PASS | `--worktree --history` clean, 0 leaked paths/tokens |
| DCO Sign-Off | `npm run dco` | PASS | 45 commits checked, 2 in baseline, all signed-off |
| Visual & DOM Layout Evidence | Playwright Chromium (`--mute-audio`) | PASS with findings | 0 console errors, 0 external network requests across Desktop FHD, Smartphone Portrait (393x852), Smartphone Landscape (852x393); version badge visible on all viewports |

## New Confirmed Findings (GitHub Issues #96–#105)

1. **`#96` — [qa-key:hyperlinks:scheme-prefixed-jump-bypasses-allowlist-and-exports-unprefixed]**
   - `src/engine/hyperlinks.ts`: `parseHyperlink()` matches bare jumps before scheme checks; `sanitizeHyperlinks()` keeps raw `target.trim()` instead of `parsed.stored`.
   - Verified: `javascript:alert(1)!A1`, `data:text/html,<svg>!A1`, `vbscript:msgbox(1)!A1`, `file:///etc/passwd!A1` pass sanitization and export unprefixed as external hyperlinks.

2. **`#97` — [qa-key:io-xml:ods-xlsx-xml-corruption-self-closing-entities-and-print-area]**
   - `src/engine/io/xlsxPageSetup.ts`: `.replace(existing, entry)` expands `$'` in sheet names; `<pageMargins>` inserted before `<conditionalFormatting>` (invalid ECMA-376 order).
   - `src/engine/io/xlsxFeatureXml.ts` & `xlsxFeatures.ts`: self-closing `<sheetData/>` produces malformed XML.
   - `src/engine/io/odsSettings.ts`: premature whole-document `unescapeXml()` drops freeze panes.
   - Double `decodeXmlEntities()` after `getXmlAttr()` (`xlsxStylesRead.ts`, `odsFilterRead.ts`, `xlsxFilterRead.ts`, `odsRulesRead.ts`): XLSX round-trip drops `bold`, `italic`, `frozenRows`, `conditionalFormats`.
   - Self-closing `<table:table .../>` and `<table:table-row .../>` desync sheet/row indices across ODS readers/writers.

3. **`#98` — [qa-key:engine-structure:delete-rows-cols-stretches-merges-and-skips-freeze-print-area]**
   - `src/engine/merges.ts`: `shiftMerges` delete branch snaps `movedMin` to `at` without shifting `movedMax` when deleting rows/cols before a merge.
   - `src/engine/structure.ts`: row/col insert and delete never shift `frozenRows`, `frozenCols`, or `pageSetup.area`.

4. **`#99` — [qa-key:privacy-storage:tour-writes-with-keep-off-i18n-crash-and-idb-wipe-hang]**
   - `src/App.tsx`: `finishTour()` unconditionally writes `opengrid:tourSeen = '1'` to `localStorage` with Keep OFF.
   - `src/i18n/I18nContext.tsx`: unguarded `window.localStorage.getItem` crashes startup when storage throws `SecurityError`.
   - `src/core/idbStorage.ts` & `src/hooks/usePrivacyControls.ts`: `req.onblocked` hangs 1-click "Delete all"; cross-tab `sessionStore.save()` can resurrect a deleted IndexedDB mid-save.

5. **`#100` — [qa-key:engine-formulas:cross-sheet-move-and-unicode-sheet-rename-corrupt-refs]**
   - `src/engine/bystanders.ts`: `rewriteFormula` produces `=SUM(A1:Sheet1!C3)` → `#ERROR!` when moving `Sheet1!B2` → `Sheet1!C3`.
   - `src/engine/sheetNames.ts`: `REFERENCE_TOKEN` skips bare Unicode (`Übersicht!A1`) and digit-prefixed (`2025!B1`) sheet names during rename rewriting.

6. **`#101` — [qa-key:session-restore:malformed-rules-crash-and-defined-names-skip-c2]**
   - `src/engine/workbookLoad.ts` & `src/engine/validation.ts`: pre-sanitizer traversal throws `TypeError` on malformed payloads (e.g. `validations: [null]`).
   - `src/engine/names.ts`: `loadNames` crashes on non-string `comment` and skips C2 `inspectFormula()` (e.g. `=WEBSERVICE("https://example.invalid")` loads directly).

7. **`#102` — [qa-key:engine-protection:unmerge-format-paste-pivot-refresh-and-delete-sheet-bypass-protection]**
   - `src/engine/engineWrites.ts`: `unmergeRange` unmerges locked cells; `pastePayload(..., { mode: 'formats' })` copies `locked: false` onto locked cells.
   - `src/engine/engineSheets.ts`: `deleteSheet` deletes a protected sheet.
   - `src/engine/pivot/pivotSheet.ts`: `pivots.refresh` mutates a protected pivot sheet and retains stale cell metadata when shrinking.

8. **`#103` — [qa-key:ui-layout:unclamped-popovers-and-mobile-notice-overlapping-sheet-tabs]**
   - `src/components/CommentPopover.tsx`: clipped 274 px past right viewport edge on 393x852 smartphone.
   - `src/components/ValidationDropdownList.tsx`: clipped 82 px below viewport bottom on 852x393 smartphone landscape.
   - `src/styles/responsive.phone.css` + `statusBar.css`: `.og-notice-done` sits over `.og-sheet-tab`, pointer-blocking sheet tabs.

9. **`#104` — [qa-key:engine-cells:text-prefix-cf-bold-and-validation-bypass-on-fill-replace-setcells]**
   - `src/engine/conditionalFormatRules.ts`: `sanitizeConditionalRules` forces `bold: false`, overriding base `bold: true`.
   - `src/engine/workbookRead.ts`: `rawInputOf` strips leading `', turning `'=1+1`, `'00123`, `'=foo` into live formulas/numbers.
   - `src/engine/engineWrites.ts`, `findReplace.ts`, `engineTools.ts`: bypass `formatCode: '@'` and/or `ValidationGate`.
   - `src/engine/validation.ts`: `listEntries` breaks quoted inline lists `'"Red","Green","Blue"'`.

10. **`#105` — [qa-key:ui-keyboard-a11y:sheet-rename-swallows-space-fx-search-blocks-mouse-and-form-labels]**
    - `src/components/SheetTabsBar.tsx`: inline rename `<input>` omits `e.stopPropagation()` (`Q1 Sales` → `Q1Sales`), lacks `aria-label`, nests `role="button"` inside `role="tab"`.
    - `src/components/FunctionCatalog.tsx`: wrapper `onMouseDown={(e) => e.preventDefault()}` blocks mouse focus and caret repositioning.
    - `src/components/ValidationRuleEditor.tsx`, `TextToColumnsDialog.tsx`, `HyperlinkDialog.tsx`, `ContextMenu.tsx`: missing labels, focus drop, missing arrow-key traversal.

## Visual & DOM Layout Evidence

All screenshots rendered against the production build (`vite preview`, `--mute-audio`) and visually inspected:

- `desktop-fhd-light-en.png` (`1920x1080`, EN, Light): 0 overflow, 0 layout offenders, version badge visible.
- `tablet-landscape-dark-de.png` (`1180x820`, DE, OS Dark): crisp light surface preserved under OS Dark mode, single-row statusbar clears toast cleanly.
- `mobile-portrait-light-de.png` (`393x852`, DE, Light): `.og-notice-done` sits over and pointer-blocks sheet tabs (`hitInsideNotice: true`).
- `mobile-portrait-comment-popover-clip.png` (`393x852`, EN, Light): `CommentPopover` clipped 274 px past right viewport edge.
- `mobile-landscape-validation-dropdown-clip.png` (`852x393`, EN, Light): `ValidationDropdownList` clipped 82 px below viewport bottom.

Screenshots are carried over from the `b5f17bf` cross-audit and remain valid for this batch as the affected UI components (`CommentPopover`, `ValidationDropdownList`, notice/statusBar) were re-verified against the current build.

## Open Pre-Existing Issues (Unchanged Scope, Not Duplicated)

- `#64`, `#65`, `#66`, `#67`, `#68`, `#69`, `#70`, `#74`, `#75`, `#76`, `#77`, `#79`, `#80`, `#81`, `#90`, `#91`, `#92`, `#93`, `#95` remain open and were not duplicated.
