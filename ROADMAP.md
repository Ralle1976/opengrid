# OpenGrid — Roadmap

A local-first spreadsheet in the browser: no account, no upload, one page that opens,
edits, calculates and exports like the spreadsheet people already know. The craft
contract lives in `DESIGN.md`, the acceptance ledger in `docs/ACCEPTANCE_TESTS.md`.

## Where the workbench stands

- **Maturity: 99%.** The engine, the files and the grid answer the reference
  spreadsheet on the paths a buyer touches: formulas with dependencies, sorts (rows,
  columns, case, custom lists), a cut that waits and moves whole, paste special,
  hiding by hand and by filter, conditional formatting, freeze panes, row heights,
  and `.xlsx` / `.ods` / `.csv` round trips that carry values, formulas, looks,
  formats, money and structure.
- **The last percent is the deploy.** The live address serves an older build than
  `main`; the chain of the row-height wave, the cut wave and this wave waits to go
  out together. No release,
  tag or publish happens from a feature branch.

## Shipped waves (short form)

| Wave | What it added |
| :--- | :--- |
| 3–6 | Engine core, file interop, search, charts, the workbench chrome |
| 7–9 | Sorts, merge, borders, number formats, notices |
| 10 | Hiding rows and columns from the keyboard and the menu |
| 11–14 | Freeze panes, row heights, the auto-filter with file round trips |
| 15 | The cut that waits: one outline, one move, one undo; keys after every click |
| 16 | Bystander formulas follow a move; a cut lands once; copies under a filter and the menu's selection |
| 17 | Travelling formulas keep their reads; a cut refuses a wider selection; sheet names of every alphabet in move formulas |
| **18** | **Charts of eight kinds (scatter, bubble, radar, stacked bar and combo beside bar, line and pie) with their look and a PNG of the card; defined names for the workbook and a sheet — form, manager, renaming, deletion, both file formats and the foreign names of an imported file; the form of the page a sheet prints on, with paper, margins, scaling, print area, an `@page` rule and the XLSX round trip; the language in one list behind one button with the bar one row at every width; ten seams for the waves to come; and the proof and veto evidence for the auto-fill that already shipped (AT-32)** |
| **G3** | **Full Conditional Formatting (between, text starts/ends, duplicate/unique values, 2-color scale with luminance-aware contrast, inline data bars, `=` cross-sheet formula thresholds with live recalculation and sheet rename tracking, complete `.xlsx` & `.ods` roundtrips, Undo/Redo, desktop + mobile Rule Manager UI) and expanded multi-sheet `SUM`/`VLOOKUP`/`INDEX`/`MATCH` stress suite** |
| 19 | The candidate clipboard tails verified, pinned and named; the seven files of the housekeeping list split under the 300-line mark |
| **20** | **A cut of a merged block carries the merge to its landing — whole blocks only, refused at the cut, one undo step, the merge and its covered cells travel in `.xlsx` and `.ods` (AT-73); and the last six files of the housekeeping list split: the feature tests in three, the filter tests in two, the four big style files in twelve parts of their own** |
| **21** | **The housekeeping list empty above the 350-line mark: the eleven files still over it split behavior-equivalently behind their old surfaces — the demo workbooks, the formula handbook, the conditional formats, the xlsx feature reader and the workbench shell in parts, the five big test files in aspects over shared fixtures, and the filter styles in two parts of their own** |

## Next

1. **Go live.** Deploy the merged `main` to the address the README names, then the
   live smoke check of the release checklist (`docs/RELEASE_CHECKLIST.md`).
2. **Housekeeping above the 300-line mark** (re-measured after this wave's splits): the
   seven files of the old list went under it — `FormatToolbar.tsx` (69, its tabs and
   props in `components/ribbon/`), `engine/workbook.ts` (261, the state in
   `workbookCore.ts`), `useWorkbookController.ts` (347, the pivots in
   `useWorkbookPivots.ts`), `SpreadsheetGrid.tsx` (346, the gestures in
   `useGridGestures.ts`), `io/odsFeaturesRead.ts` (138, the filter and the rules in
   `odsFilterRead.ts` and `odsRulesRead.ts`), `scripts/visual-proof.mjs` (310, the
   helpers and the phone scenes in `scripts/lib/`) and `scripts/privacy-proof.mjs`
   (292, the probes in `scripts/lib/`) — and wave 20 took the six of its own list down
   the same way: `io/features.test.ts` (508 → 76 + 192 + 226, the round trips, the
   filter and the rules; the sheet they share in `featuresFixture.ts`, 46),
   `App.filter.test.tsx` (486 → 343, the list's search box and custom filter in
   `App.filterList.test.tsx`, 186), and the four style files in twelve parts —
   `responsive.css` (455 → four), `grid.css` (415 → three), `pivot.css` (380 → two),
   `assistants.css` (454 → three) — the parents now hold only the import list, the
   parts keep the original cascade order — and wave 21 took the last eleven above the
   350-line mark down the same way: `engine/exampleWorkbooks.ts` (698 → 108, the five
   books in `exampleWorkbookBudget.ts` 170, `exampleWorkbookCatalog.ts` 86,
   `exampleWorkbookLoan.ts` 138, `exampleWorkbookRevenue.ts` 101 and
   `exampleWorkbookSchedule.ts` 115, the parts they share in `exampleWorkbookShared.ts` 20),
   `formulaDocs.ts` (443 → 239, the data in `formulaDocsData.ts` 214),
   `conditionalFormat.ts` (405 → 24, the rules in `conditionalFormatRules.ts` 191 and the
   style in `conditionalFormatStyle.ts` 225), `io/xlsxFeaturesRead.ts` (397 → 116, the
   filter in `xlsxFilterRead.ts` 93 and the rules in `xlsxRulesRead.ts` 209), `App.tsx`
   (419 → 341, the empty-start hint in `EmptyStarterHint.tsx` 58 and the pivot bar in
   `PivotBar.tsx` 57), the five big test files in aspects over the fixture they share —
   `pivot/pivotSheet.test.ts` (458 → 111, the refusals in `pivotSheet.refusals.test.ts` 168
   and the source sheet in `pivotSheet.sources.test.ts` 108), `chart/ChartSvg.test.tsx`
   (458 → 123, the look in `ChartSvg.look.test.tsx` 81, the areas and doughnuts in
   `ChartSvg.areas.test.tsx` 191 and the registry in `ChartSvg.registry.test.tsx` 54),
   `io/pivotRoundtrip.test.ts` (447 → 151, the charts and names beside the pivot in
   `pivotRoundtrip.context.test.ts` 118 and the XML in `pivotRoundtrip.xml.test.ts` 90),
   `io/formulaGuard.test.ts` (395 → 251, the names in `formulaGuard.names.test.ts` 118 and
   the notice in `formulaGuard.notice.test.ts` 31), and `App.test.tsx` (360 → 256, the
   dialogs in `App.dialogs.test.tsx` 119) — and `styles/filter.css` (353 → 5, the
   auto-filter in `filter.autoFilter.css` 163 and the rule builder in `filter.rules.css`
   189). Nothing stands above 350 any more. What still stands above the mark, split at
   the next touch, not for its own sake: the tail from 303 to 348,
   `SortDialog.test.tsx` (348) the highest of it.
   (`bystanders.ts` came back under the mark in wave 17: the formulas that follow a
   move live in `moveFormulas.ts` now.)
3. **Candidate clipboard tails** (wave 19 shipped three, wave 20 the fourth): a paste of
   a cut onto a merged edge now says exactly the copy path's sentence — one wording for
   copy, cut, and paste special alike; a fill beside a standing cut leaves it standing
   and the move after it takes the block whole, a fill that writes into the source ends
   the cut the way any write into it does; and a cut whose copy holds only styled,
   valueless cells moves the look and leaves the source plain. The named tail went with
   wave 20: a cut of a merged block carries the merge to its landing, whole blocks only,
   refused at the cut (AT-73) — Excel's way, and the way the ledger holds it now. No
   tail stands named; the next one gets named when a wave finds it.

The waves are not scheduled against a calendar; each carries the gaps the wave before
it named, and follow `docs/ACCEPTANCE_TESTS.md`.

## Delivered Pro Waves (G4 & G5)

- **Wave G4 — Excel Pro Parity (`v0.4.0` scope, AT-74..AT-80):** Data Validation & in-cell dropdowns (`Alt+Down`, pre-commit gate, input prompts), Cell Comments / Notes (`Shift+F2`, corner indicator, popover, drawer), Cell Hyperlinks (`Ctrl+Shift+K`, internal `#Sheet!A1` jumps & safe web/mail links), Data Tools Pro (`Remove Duplicates`, `Text to Columns` with live preview, `Goal Seek` solver), Formatting Depth (`underline`, `strikethrough`, `valign`, `scientific`, `accounting`, cell `locked`), Sheet Protection (live lock enforcement & tab/status badges), and Viewport Row Virtualization (`useVirtualGrid` / `useGridVirtualWindow`).
- **Wave G5 — Help Center & Static Manuals (AT-81):** Four-tab searchable Help Center (`?help=1`), six silent WebM/MP4 walkthroughs with DE/EN WebVTT captions, generated zero-script `public/hilfe.html` & `public/help.html`, and wiki drift enforcement (`npm run docs:check-drift`).
- **Wave G5.2 — Formula Audit & Multi-Sheet Workbook Search (AT-82..AT-84):** Cross-sheet precedent/dependent formula tracing with non-color-only grid overlays, workbook-wide error diagnostics (`#REF!`, `#DIV/0!`, `#VALUE!`, `#NAME?`, `#CYCLE!`, `#N/A`, `#NUM!`, `#NULL!`), and multi-sheet `Ctrl+F` / `Ctrl+Shift+F` search across display values, canonical/DE-localized formulas, and defined names.
