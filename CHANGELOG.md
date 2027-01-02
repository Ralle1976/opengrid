# Changelog

All notable changes to OpenGrid are recorded here. The format follows
[Keep a Changelog](https://keepachangelog.com/en/1.1.0/); versions are dated when they
are published. The acceptance ledger lives in `docs/ACCEPTANCE_TESTS.md`.

## [Unreleased]

### Fixed — QA Audit Batch 13 (#117, #118, #119, #120)

- **The wipe of the keep switch reads the switch when it runs (`R2`):** the switch-off wiped the stored workbook copy and the custom sort lists behind the saves that were on their way, and never looked at the switch again — a quick OFF-then-ON let the wipe delete the lists while the switch showed ON, and only the workbook came back. The deferred wipe now skips both the deletion and the notice when the switch is on again by the time it is its turn, while "Delete all" completes its reset inside the same queue and keeps the switch and notice off even if clicked in the same breath as the keep toggle; `discardOwnLists()` itself stays unconditional, since "Delete all" and the start without the go-ahead share it (#118, #120). The notice of the switch off names the lists beside the stored copy, in English and in the formal German of the catalogue (#117). A new test file holds all three scenes, shown red before the fix and green with it; the real-browser privacy proof and the content-key allowlist stay as they are (#119 held nothing on `main` — the broken fix attempt never merged).

### Fixed — Security Audit Batch 4 (#122, #123, #124, #125)

- **The deploy template serves the app on the encrypted port (`AT-86`):** `deploy/nginx.conf` listened on port 80 alone, without a redirect, without the header of the strict transport and without a denial of the dotfiles of the docroot, and a file of the site that was not there was answered with the page of the app in a 200. The template has two blocks now: the plain port sends every request to the encrypted one — apart from the challenge of the certificate authority, which has to stay readable there or the renewal of the certificate fails and the certificate expires — and the encrypted port carries TLS 1.2 and TLS 1.3 and the header of the strict transport. A dotfile of the docroot is refused with a 404, and the hashed files of the bundle, the videos and the file that names the commit the bundle was built from are answered with a 404 and not with the page of the app. The live target already terminated the transport at nginx; the template says the same thing now, and `src/core/cspPolicy.test.ts` pins it (#122).
- **The dependency tree is watched by a machine (`AT-86`):** Dependabot watched only the actions of the workflows, no workflow ran an audit, and the spreadsheet library — the one that parses the files, and the one that is not on the npm registry at all — was seen by neither. Dependabot watches the npm tree now, CI audits the bundle and the toolchain on every push, and `scripts/sheetjs-version-check.mjs` reads the version out of the tarball of the latest release of the vendor and names the release that is newer; a workflow runs it once a week (#123).
- **The zero-leak guard knows the shapes a credential takes (`AT-27`):** its one rule for a written credential knew four names of a key, wanted quotes around the value and stopped at a value without `!@#$%`. A password, a client secret, a JSON Web Token, a token of npm, of GitLab or of Google and the hostnames of a corporate network all passed. The rule knows the names now and takes the value with or without quotes, the guard has a rule of its own for each of the shapes, and the self-test asks every sample of a rule to be caught — not one of them (#124).
- **The gates of `main` are not skipped by a commit message (`AT-28`, `AT-86`):** both workflows honoured the skip markers of GitHub, and `main` asked for no result at all, so a push that carried one published without the zero-leak scan, the DCO check, the build and the tests. The workflows run on a schedule and by hand as well, the token of the job stays out of the checkout, and `main` asks for the checks `ci` and `hygiene` before a merge — a push that skips them holds the merge back instead of passing it (#125).

### Fixed — QA Audit Batch 12 (#116)

- **A custom sort list made with "Keep local copy" off lasts as long as the page (`AT-46`):** the dialog said "The browser did not keep the list: it lasts as long as this page is open", but the only holder of such a list was the state of the Sort dialog, so Cancel or Sort took the list with it and the dialog that opened again offered the four built-in lists only — the same with the switch on when the storage refused the write. `src/core/sortLists.ts` now holds the lists the page made and the browser did not keep: `storeOwnLists()` fills that page copy before it tries the storage and lets it go once the storage took the lists, `readOwnLists()` offers the page copy first (so a refused write is not read over a stale entry either), and `discardOwnLists()` drops it with the storage — which `wipeAllSuiteLocalState()` now calls too, so "Delete all" takes such a list with the workbook. Nothing reaches the storage without the go-ahead; the privacy gate of #115 stays as it is. A dialog test closes and reopens the dialog (keep off, and keep on with a full storage), an app test sorts by the reopened list, the guided privacy workflow finds the list made with the switch off once the dialog opens again, and `scripts/privacy-proof.mjs` opens the dialog again on the desktop and on a phone (#116).

### Fixed — QA Audit Batch 11 (#115)

- **Custom sort lists follow the keep switch (`R2` / `R3`):** a custom sort list can be taken from the cells of a sheet, so it can hold user content — but `opengrid:sortLists` was written only while "Keep local copy" was on and then left standing when the switch went off, and at every start that found the switch off; only "Delete all" removed it. `discardOwnLists()` now removes the key on the "keep off" path (`discardStoredWorkbookCopy()`) and at a start without the go-ahead, the way the stored workbook goes. The two tests that pinned the old behaviour (`App.privacy.test.tsx`, `sessionStore.test.ts`) were turned around, a guided workflow takes a list from the cells with the keep off, on and off again, and `scripts/privacy-proof.mjs` drives the same list in a real Chromium and holds the workbench to a content-key allowlist (#115).

### Fixed — QA Audit Batch 10 (#90–#93)

- **Kept session reload text-literal & C2 formula guard (`C2`):** `snapshotOfWorkbook` persists explicit text-literal cells (`textCells`) extracted via `extractTextCellsOf`, and `fillWorkbook` adds defense-in-depth `inspectFormula` neutralization so C2-neutralized unsafe formulas and user-entered literal `'=...'` text stay text across browser reloads and subsequent exports (#90).
- **ODS validation export & round-trip (`AT-74`):** fixed `planMarks` to span up to `Math.max` of rule `maxRow` values, preserved trailing rows and attributes of repeated row bands in `markTableBody`, removed the stray trailing `>` in `markRow`, and emitted `<table:error-message table:display="true" .../>` with matching reader detection in `odsValidationRead.ts` so default `stop`/`info` alerts round-trip without downgrading to `warning` (#91).
- **ODS style & XML sibling parsers (`AT-05`):** made self-closing attribute captures non-greedy (`([^>]*?)`) in `odsStyles.ts` (`cellRe` with matching `\1` close tag), `odsRulesRead.ts` (`data-bar`), `xlsxFilterRead.ts` (`customFilters`), `xlsxStylesRead.ts` (border edges), and `odsMerges.ts` (repeated self-closing rows + late-merge gaps + covered-cell styles) so empty self-closing elements no longer swallow or shift later styles (#92).
- **Template bounds & whole-column validations on load/reload (`K1` / `AT-74`):** split `workbookSanitize.ts` out of `workbookLoad.ts`, bounded `sanitizeRules` (load & `SheetBook.sanitize`) to `MAX_ROWS`/`MAX_COLUMNS` so whole-column ODS/XLSX validations survive without bloating sparse sheets, and expanded loaded grid dimensions from valid template metadata (`styles`, `colWidths`, `rowHeights`, `merges`, `comments`, `hyperlinks`, `conditionalFormats`, `filter`, `charts`, `pageSetup`) while dropping completely out-of-bounds merges (#93).

### Fixed — Security Audit Batch (#82–#89)

- **CSV unsafe formula guard (`G2-12` / `C2`):** delimited text import keeps the neutralizing leading apostrophe added for unsafe formulas (`isUnsafeKept`) instead of stripping it as a round-trip export prefix, and `fillWorkbook` adds defense-in-depth prefixing for any cell listed in `unsafeCells` (#82).
- **CSV export numeric `formatCode` guard (`K6`):** `buildCsvString` neutralizes formula-prefixed display strings (`=`, `+`, `@`, tab, CR, LF, or non-numeric `-…`) even on numeric cells carrying a custom Excel `formatCode`, while preserving standard negative numbers, currencies, percentages and scientific notation (#83).
- **ODS repeat bounds (`K1`):** `parseOdsContentXml`, `parseOdsValidations` and `parseOdsHidden` normalize ODF repeat counts to positive integers (`>= 1`), stop at `MAX_ROWS` / `MAX_COLUMNS`, and reject style-repeat expansions exceeding `MAX_CELLS` with `ImportError('limit')` (#84).
- **Data validation C2 screening (`C2`):** validation `formula1`/`formula2` expressions pass through `inspectFormula` on XLSX import, ODS import, session sanitization (`sanitizeRules`), and XLSX/ODS export (#85).
- **Tier-2 IndexedDB deletion fallback (`AT-14`):** `idbDatabaseNames` returns `null` when `indexedDB.databases()` is unsupported or throws, and `idbDeleteEntry` opens an existing database without creating an empty one so `clear()` / `discardStoredIfNotKept()` still removes stored workbook entries (#86).
- **Stored session style & column-width sanitization:** `fillWorkbook` validates `styles` and `colWidths` field by field against strict allowlists and sheet bounds, backed by XML-writer allowlists in `xlsxStyleParts.ts`, `odsCellStyle.ts` and `odsInject.ts` (#87).
- **Dev dependency audit (`GHSA-wp8c-jm64-5g84`):** upgraded `jsdom` to `^28.1.0` (`parse5 >= 8.1.1`) so `npm audit --audit-level=low` reports 0 vulnerabilities, and synchronized `SECURITY.md` (#88).
- **ODS named-range XML escaping:** `odsNames.ts` escapes `table:base-cell-address` and `table:cell-range-address` with `escapeXmlText`, keeping `content.xml` well-formed when sheet names contain `&`, `"`, `<` or `>` (#89).

### Fixed — QA Audit Batch 9 (#72, #73)

- **Numbers of a text file (`AT-18`):** a percentage without a decimal separator, `19%`, is written alike in English and German and gives no signal; it no longer makes a German file read as an English one, so `10.000` and `1.234.567` beside it are thousands again (#72). A comma that may close a group of three decides nothing in a percentage either, as in a number: `1,234%` beside `10.000` no longer makes an English file German.
- **Wiki gate on Windows (`AT-28`):** `npm run docs:check-wiki` and `npm run docs:publish-wiki` tell a wiki that is not there from one that cannot be reached on Windows too, where Git takes a path with a drive letter for a URL and says other words of it; `npm test` passes on Windows again (#73).
- **Wiki gate in CI (`AT-28`):** `CI` has been red since the gate came in: the clone of the wiki asked GitHub without the credential of the job, and GitHub answers a wiki that is not there with a request for credentials, not with "not found". The workflow hands the clone the credential through the credential helper of the GitHub CLI, so a wiki that is not there is named in CI too and the gate passes (found with #73).

### Fixed — QA Audit Batch 8 (#63–#70)

- **CSV round trip of one column (`AT-05`, `AT-19`):** a text cell that holds a tab, a semicolon or a pipe is quoted on export, so a sheet of one column no longer splits on re-import (#63).
- **German thousands dot in text files (`AT-18`):** `10.000` in a file that is German throughout is read as ten thousand; a file that holds an English number keeps `1.234` as a decimal (#64).
- **Notices (`AT-38`):** a list of names in a notice stops at five names and 200 characters, a long notice scrolls inside a banner of bounded height, and the dismiss button has a 44 px hit area on phones and touch screens (#66, #67).
- **Wiki page "Import and export":** the known limits name what still holds, and the CSV guard is described as it writes (#68).

### Added — Wiki Sync Gate

- **Published wiki kept to the repository (`AT-28`):** `npm run docs:check-wiki` fails while a page of the GitHub wiki differs from `docs/wiki` on `origin/main`; `npm run docs:publish-wiki` moves the pages in a signed commit, and only from a ref that is on a remote. CI runs the check (#65).
- **The wiki of the repository, once:** GitHub creates a wiki when its first page is saved in the browser, and by nothing else — not even a token with every right. While the repository has no wiki, the check says so and names that one step (`https://github.com/Ralle1976/opengrid/wiki/_new`, page `Home`) instead of failing a gate that nobody could repair; from then on it holds the published wiki to the repository.

### Changed — History Scope of the Gates

- **DCO check and zero-leak guard (`AT-27`, `AT-85`):** the `pre-push` hook, `npm run dco` and `npm run hygiene` read every commit a remote holds, `HEAD` and the refs a push is about to publish, no longer every local branch; a branch that was never pushed is read when it is pushed (#69, #70).

### Added — DCO Gate

- **DCO Sign-Off Gate (`AT-85`):** `scripts/dco-check.mjs` refuses a commit message without a `Signed-off-by` trailer (armed `commit-msg` hook) and a history with an unsigned commit (`pre-push` hook, `npm run dco`, CI). Merge commits are left out, and so are a stash and a note; the two commits made before the gate existed are listed in `scripts/dco-baseline.txt`, which never covers a commit made after it. Resolves the DCO gap reported in #1.

### Added — Wave G4 (Excel Pro Parity) & Wave G5 (Help Center) Sync

- **Wave G4 Excel Pro UI, Formatting & Virtualization Wired End-to-End:**
  - **Data Validation & In-Cell Dropdowns (`AT-74`):** Wired `useValidationDialog`, `ValidationDialog`, `ValidationRuleEditor` (live rule editing + real sheet list in `ValidationListSourcePicker`), `ValidationDropdownList` (`Alt+Down` / cell dropdown button + `role="listbox"` keyboard selection), active-cell input prompt banner, and pre-commit `engine.gate.checkInput` validation (`stop` blocks & keeps editor open with localized alert; `warning`/`info` commits with notice) across Ribbon ▸ Data, context menu, and Command Palette.
  - **Cell Comments / Notes (`AT-75`):** Added red corner comment mark + `CommentPopover` on cells, `CommentEditDialog` (`Shift+F2` / Ribbon ▸ Insert / context menu), and `CommentsDrawer` with jump-to-cell, inline edit, and Undo/Redo support.
  - **Cell Hyperlinks (`AT-76`):** Wired `HyperlinkDialog` (`Ctrl+Shift+K` / Ribbon ▸ Insert / context menu) with real sheet datalist, styled link cells with `Ctrl+Click` / active-cell jump trigger, internal `#Sheet!A1` cross-sheet jumps, and safe `https://`/`http://`/`mailto:` handling.
  - **Data Tools Pro, Goal Seek & Formatting Depth (`AT-77`):** Replaced placeholders in `RemoveDuplicatesDialog`, `TextToColumnsDialog`, `GoalSeekDialog`, and `FormatDepthDialog` with live `engine.tools.*` and `engine.updateRangeStyle` mutations + Undo/Redo; implemented `scientific` and `accounting` number formatting in `address.ts`, `underline`/`strike`/`valign` rendering in `GridCell.tsx`, and Home ribbon controls (`Underline`, `Strikethrough`, `Format Cells`, `Scientific`, `Accounting`).
  - **Sheet Protection & Grid Virtualization (`AT-78`):** Wired `SheetProtectionDialog` + pre-commit lock check (`ProtectedSheetError` -> localized `protection.blocked`), added sheet tab & status bar protection badges, integrated `useVirtualGrid` / `useGridVirtualWindow` with frozen-row-aware `GridBody` windowing and virtual-safe `useRevealActiveCell` scroll jumping.
  - **Traceability & Docs Parity (`AT-79`, `AT-80`, `AT-81`):** Synchronized `acceptanceEvidence.g4.ts`, `helpFeaturesWaves.ts` (all G4 items marked `live`), `docs/ACCEPTANCE_TESTS.md`, `ROADMAP.md`, and rebuilt static help manuals & wiki blocks (`npm run docs:build`).

### Changed — wave 21

- **Every `src` file stands under the 350-line mark.** The eleven files the
  housekeeping list still held above it split behavior-equivalently, each behind the
  import surface it had, in the parts of their own: the demo workbooks
  (`exampleWorkbooks.ts` 698 → 108, the five books in `exampleWorkbookBudget.ts` 170,
  `exampleWorkbookCatalog.ts` 86, `exampleWorkbookLoan.ts` 138, `exampleWorkbookRevenue.ts`
  101 and `exampleWorkbookSchedule.ts` 115, the parts they share in
  `exampleWorkbookShared.ts` 20), the formula handbook (`formulaDocs.ts` 443 → 239, its
  data in `formulaDocsData.ts` 214), the conditional formats (`conditionalFormat.ts` 405 →
  24, the rules in `conditionalFormatRules.ts` 191 and the style in
  `conditionalFormatStyle.ts` 225), the xlsx feature reader (`xlsxFeaturesRead.ts` 397 →
  116, the filter in `xlsxFilterRead.ts` 93 and the rules in `xlsxRulesRead.ts` 209) and
  the workbench shell (`App.tsx` 419 → 341, the empty-start hint in
  `EmptyStarterHint.tsx` 58 and the pivot bar in `PivotBar.tsx` 57). The five big test
  files split into aspects over the fixture they share: `pivotSheet.test.ts` (458 → 111,
  the refusals in `pivotSheet.refusals.test.ts` 168 and the source sheet in
  `pivotSheet.sources.test.ts` 108), `ChartSvg.test.tsx` (458 → 123, the look in
  `ChartSvg.look.test.tsx` 81, the areas and doughnuts in `ChartSvg.areas.test.tsx` 191
  and the registry in `ChartSvg.registry.test.tsx` 54), `pivotRoundtrip.test.ts` (447 →
  151, the charts and names beside the pivot in `pivotRoundtrip.context.test.ts` 118 and
  the XML in `pivotRoundtrip.xml.test.ts` 90), `formulaGuard.test.ts` (395 → 251, the
  names in `formulaGuard.names.test.ts` 118 and the notice in
  `formulaGuard.notice.test.ts` 31), and `App.test.tsx` (360 → 256, the dialogs in
  `App.dialogs.test.tsx` 119). `filter.css` (353 → 5) holds only its import list now,
  the auto-filter in `filter.autoFilter.css` 163 and the rule builder in
  `filter.rules.css` 189, the parts in the original cascade order. The acceptance
  evidence names the new test files. The suite stands at 185 files and 1,691 tests,
  all green.

### Added — wave 20

- **A cut of a merged block carries the merge.** Cutting a whole merged block and
  pasting it takes the values, the formulas, the looks and the merge itself to the
  landing: the source stands unmerged and empty, the landing holds one block of the
  cut's own shape with its covered cells cleared under the anchor, and the whole move
  is one step of the undo history that puts the merge back home. A cut that would take
  only part of a block, or a block on a hidden row, is refused before anything is
  copied and no cut stands; a paste that would transpose the merge, cross a frozen
  band or land on an existing merge is refused before anything is written; a copy
  carries no merge; an unmerge or an insert that takes the block apart ends the
  standing cut; bystander formulas follow the anchor; and the merge travels with both
  file round trips. (`src/engine/mergeCarry.ts`, `src/engine/move.ts`,
  `src/engine/engineMoves.ts`, `src/engine/engineWrites.ts`,
  `src/engine/workbookEngine.ts`, `src/hooks/useCellClipboard.ts`; engine tests in
  `src/engine/moveMerges.test.ts`, workbench tests in `src/App.cutMerge.test.tsx`;
  the ledger's AT-73 names it)

### Changed — wave 20

- **The last six files of the housekeeping list went under the 300-line mark.**
  `io/features.test.ts` (508 → three files: `featuresRoundtrip.test.ts` 76,
  `featuresFilter.test.ts` 192, `featuresRules.test.ts` 226, the sheet they share in
  `featuresFixture.ts` 46), `App.filter.test.tsx` (486 → 343, the filter list's search
  box and custom filter in `App.filterList.test.tsx` 186), and the four style files in
  parts of their own — `responsive.css` (455 → four parts), `grid.css` (415 → three),
  `pivot.css` (380 → two), `assistants.css` (454 → three) — the parents now hold only
  the import list, the parts keep the original cascade order, and every rule is the
  one it was. The acceptance evidence names the new test files.

### Changed — wave 19

- **The candidate clipboard tails are verified, pinned and named.** A paste of a cut onto
  a merged cell is refused with exactly the sentence a paste of a copy says — one wording
  for copy, cut and paste special alike; a fill beside a standing cut leaves it standing
  and the move after it takes the block whole, while a fill that writes into the source
  ends the cut the way any write into it does; and a cut whose copy holds only styled,
  valueless cells moves the look and leaves the source plain. Engine tests
  (`src/engine/clipboardTails.test.ts`) and workbench tests
  (`src/App.clipboardTails.test.tsx`) hold all three, and the acceptance ledger's AT-48
  names them.
- **The files above the 300-line mark went under it.** `FormatToolbar.tsx` (837 → 69,
  its tabs and props in `src/components/ribbon/`), `useWorkbookController.ts` (437 → 347,
  the pivots in `src/hooks/useWorkbookPivots.ts`), `SpreadsheetGrid.tsx` (408 → 346, the
  selection gestures in `src/components/useGridGestures.ts`), `engine/workbook.ts`
  (392 → 261, the state in `engine/workbookCore.ts`), `io/odsFeaturesRead.ts` (470 → 138,
  the filter and the rules in `odsFilterRead.ts` and `odsRulesRead.ts`),
  `scripts/visual-proof.mjs` (474 → 310, the helpers and the phone scenes in
  `scripts/lib/shootHelpers.mjs` and `scripts/lib/phoneProof.mjs`) and
  `scripts/privacy-proof.mjs` (407 → 292, the probes in
  `scripts/lib/privacyProbes.mjs`) — split behavior-preserving, the import surfaces
  unchanged.

### Added — wave 17

- **A formula that travels with the cut keeps what it read.** A formula the move carries
  holds its reads outside the block — `=A13` standing beside the copy lands unchanged —
  and reads a cell that travelled with it at the place the landing puts it; landing on
  another sheet, it names the sheet it left in front of the reads it keeps, and a reader
  elsewhere names the landing sheet. Sheet names of every alphabet stand inside that:
  `Übersicht!A1`, bare `2025!A1` and quoted `'2025'!A1` alike are read and kept — the
  reader accepts what the engine's own serializer writes. The move and its kept reads are
  one step of the undo history.
  (`src/engine/moveFormulas.ts`, `src/engine/formulaRefs.ts`, `src/engine/bystanders.ts`,
  `src/engine/sheetNames.ts`, `src/engine/formulaLocale.ts`)
- **Bystander ranges move endpoint by endpoint.** Each end of a range in a formula beside
  the move follows its cell when the cell travelled and keeps its place when it stood —
  the pair is written smaller address first — and a formula the landing wrote over is
  gone rather than rewritten. (`src/engine/bystanders.ts`)
- **A cut refuses a selection wider than itself.** The paste lands on a single cell,
  which takes the whole block, or on a block of the cut's own shape; a larger or
  differently shaped selection is refused before anything is written and the cut stands.
  This tightens wave 16's once rule, which wrote the block once at a wider selection's
  top-left. (`src/engine/move.ts`, `src/engine/paste.ts`, `src/engine/engineMoves.ts`)

### Added — wave 16

- **Bystander formulas follow a move.** A formula that stood outside a moved block and
  read a cell inside it is rewritten to read the cell's landing address: `=B13*2` reads
  `=E13*2` after B13 lands at E13, a reference written with dollars included, on the
  sheet of the move and on the sheets around it (a reader on another sheet finds the
  landing named by its sheet). A formula the landing wrote over is gone rather than
  rewritten. The move and its rewrites are one step of the undo history — one step that
  holds every sheet when a bystander lives on one.
  (`src/engine/bystanders.ts`, `src/engine/engineMoves.ts`)
- **A cut lands once, however wide the selection.** A paste of a cut over a selection
  wider than the copy writes its block once at the selection's top-left instead of
  tiling it the way a copy tiles, and the selection afterwards names exactly the cells
  the move wrote. (`src/engine/engineMoves.ts`, `src/engine/paste.ts`)
- **The right click of the context menu stands for the selection it lands in.** A right
  click inside the current selection works on the whole selection — copy, cut, paste and
  clear — the way the reference spreadsheet behaves; a right click outside works on the
  single cell. (`src/components/useContextMenu.ts`)

### Fixed

- **Copies under the auto-filter keep to the shown rows on every path.** A cut of a
  filtered table moves only the rows the filter shows and leaves the hidden row
  standing; the copy the menu takes holds to the shown rows as the keys do. Both are
  held by tests in the running app. (`src/App.filter.test.tsx`)

- **The gates ask the export of a foreign file for the codes the file brought (#56).** The
  visual proof and the buyer veto (BV-12) wrote whole yen (`[$¥-411]#,##0`) into their file
  and then looked for `[$¥-411]#,##0.00` in the export, so both gates failed on an export
  that had kept the file's code. Both now ask for the very codes their file brings, matched
  as the whole attribute, and a test holds the round trip of both codes under the German and
  the English interface. (`src/engine/io/currencyRoundtrip.test.ts`)

- **The gate of the hidden columns asks the view where the cursor stands.** It compared the
  place of the cursor in its row with the column of the sheet, and the sheet counts a hidden
  column with the rest; since the helper of the grid began to read the sheet's own
  coordinates, the gate failed on a cursor that stood where it should. The gate now asks the
  view, over the cells the grid renders, and the two readings stand side by side in the
  helper of the grid. (`scripts/lib/hiddenObjections.mjs`, `scripts/lib/grid.mjs`)

- **The gate of the .csv asks for the sheet as the sheet shows it.** The export writes the money
  and the percent as the sheet dresses them (`$4,200.00`, `6.0%`), and the gate compared the
  file with the plain numbers of the reference engine — it has stood no chance since the export
  learned to dress its numbers. It now reads the fields of the file and holds every one of them
  against the text the sheet shows, and against the value the reference engine holds for that
  cell; it counts the fields and the rows, so a file that loses a field is still seen.
  (`scripts/lib/reference.mjs`, `scripts/lib/fileChecks.mjs`, `scripts/lib/fileObjections.mjs`)

## [0.3.0] — shipped baseline

The state `main` serves: the cut that waits for its paste with the marching outline,
row heights by drag, sorts in all their ways, hiding by hand, conditional formatting,
freeze panes, the auto-filter with its file round trips, and everything the waves
before it carried. See `docs/wave-3-opengrid.md` through `docs/wave-15-opengrid.md`
for the handovers of that work.
