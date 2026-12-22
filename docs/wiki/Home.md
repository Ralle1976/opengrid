<!--
  The wiki of OpenGrid. The pages live in docs/wiki and are published by hand; the way is in
  CONTRIBUTING.md. Two rules for a link: another wiki page is `Page-Name.md`, and a file of the
  repository is its address on GitHub, because the published wiki is a repository of its own.
  Between an `opengrid:…:start` and an `opengrid:…:end` comment nothing is written by hand:
  scripts/build-wiki-pages.mjs fills it from the sources of the app.
-->

# OpenGrid — Home

OpenGrid (`v0.3.0`) is a local-first, clean-room spreadsheet workbench built with React, TypeScript, [HyperFormula](https://hyperformula.handsontable.com/), and [SheetJS](https://sheetjs.com/). Every formula, workbook, and recalculation stays in the browser tab — no account, no backend, no telemetry.

**Live demo:** [opengrid.ralle1976.cloud](https://opengrid.ralle1976.cloud/) — the current `main` as a static bundle. The security headers the page is served with are listed in [SECURITY.md](https://github.com/Ralle1976/opengrid/blob/main/SECURITY.md), and `build-meta.json` beside the page names the commit it was built from. Nothing of a workbook is stored in your browser unless you turn on the "Keep local copy" switch.

<!-- opengrid:nav:start -->
- [Home](Home.md)
- [Quick start](Schnellstart.md)
- [Formulas and data analysis](Formeln-und-Datenanalyse.md)
- [Excel Pro features (G4)](Excel-Pro-Features-G4.md)
- [Import and export: XLSX and ODS](Import-Export-XLSX-ODS.md)
- [Shortcuts](Tastenkuerzel.md)
- [Privacy and architecture](Datenschutz-und-Architektur.md)
<!-- opengrid:nav:end -->

## The Core

- **Formula engine:** [HyperFormula](https://hyperformula.handsontable.com/) `3.5.0` with **423** Excel-compatible functions (including `PMT`, `NPV`, `IRR`, `XNPV`, `XIRR`, `XLOOKUP`, `SUMIFS`), an incremental dependency graph (DAG), cross-sheet references, error propagation (`#DIV/0!`, `#REF!`, `#NAME?`, `#VALUE!`), and full German function names (`=SUMME`, `=WENN`, `=SVERWEIS`) alongside canonical English names.
- **Clean start, Examples & `?` Help Center:** Opens cleanly on a blank editable sheet; **Examples & Demos** loads five multi-sheet showcase workbooks (including Loan & Amortization with `NPV`/`IRR`/`XIRR`). The `?` Help Center has four tabs — shortcuts, formulas to try, walkthroughs, and a glossary with questions — and one search across all of them. It opens with `F1`, `Ctrl+/` or the `?` button, and the address `?help=1` opens it directly; `#shortcuts`, `#formulas`, `#videos` or `#glossary` after it choose the tab. The same texts stand as a manual beside the app, as pages without a script: [hilfe.html](https://opengrid.ralle1976.cloud/hilfe.html) in German and [help.html](https://opengrid.ralle1976.cloud/help.html) in English.
- **File formats:** `.xlsx`, `.ods` and `.csv` in and out, in the browser, read and written by [SheetJS](https://sheetjs.com/) plus OpenGrid's own feature layer. Delimited text such as `.tsv` or `.txt` opens as a sheet too. An export carries every formula's result, so a file that does not recalculate on load still shows the values.
- **The grid:** 5-tab Desktop Ribbon (`Home | Insert | Formulas | Data | View`), keyboard-first navigation and editing, TSV clipboard, undo/redo, command palette (`Ctrl+K`), find & replace, and a status bar that shows the running build.

## What the sheet can hold

| Area | What is there today |
| :--- | :--- |
| **Layout** | Freeze panes, row heights (drag, double-click fit), column auto-fit, merged cells, hidden rows and columns with their markers |
| **Looks** | Bold, italic, alignment, font colour, cell fill, wrap text, borders (all edges / outer box / none), number formats (`general`, `number`, `currency`, `percent`, `date`, `datetime`, `time`) — the currency follows the interface language (€ in German, $ in English) |
| **Data** | Sort by up to three columns, left-to-right sort, case-sensitive order, custom lists; auto-filter with value boxes and comparison conditions; conditional formatting (values, `between`, text contains / starts with / ends with, duplicate / unique values, WCAG contrast-checked 2-colour scales, positive/negative data bars, cross-sheet `=` threshold references); paste special (`Ctrl+Alt+V`) with values / formatting / mirror; cut that waits for its paste and moves formulas with the cells |
| **Auto-fill** | The fill handle drags in all four directions with a live preview: series continue their step, text with a number counts up, anything else cycles, formulas shift their references while `$`-pinned parts stay; `Ctrl+D` / `Ctrl+R`, double-click fill-down |
| **Charts** | Eleven interactive SVG kinds — bar, stacked bar, line, combo, pie, doughnut, area, stacked area, radar, scatter, bubble — drawn from the selection in a side rail, with hover/click point inspection readout, a form for the look (title, axes, legend, data labels, gridlines, colours), and PNG export. Charts travel in OpenGrid's own namespace inside `.xlsx` and `.ods`; an Excel-native chart object from a foreign file is not read back, and OpenGrid charts do not appear as chart objects in Excel or Calc |
| **Pivot tables** | Single-source pivot tables with Row/Column/Value field builders, multiple `SUM` / `COUNT` / `AVERAGE` / `MIN` / `MAX` aggregations, row and column totals, number/currency/percent value format presets (`Auto`, `Integer`, `Decimal`, `EUR €`, `USD $`, `Percent`), 1-click **Refresh pivot** (from the active pivot bar, sheet-tab strip, ribbon, or dialog) + undo, and persistence in `.xlsx` and `.ods` via the `og:pivot` extension namespace |
| **Named ranges** | A name box beside the formula bar defines a name for a cell or a span; names are kept by the engine, ride in the saved session and in both file formats, and a foreign file's defined names import with their formulas resolving |
| **Print** | A print and page-setup dialog (`Ctrl+P`, the print menu, the palette) controlling orientation, paper size, margins, scaling/fit-to-page, and print area with print CSS that puts the sheet — and only the sheet — on the paper |
| **Two languages** | A `DE \| EN` switch in the top bar: the interface, the formula names and autocomplete, the function guide and the currency follow it. The choice persists across sessions |

Most sheet features survive a reload (when you keep a local copy), an `.xlsx` round trip and an `.ods` round trip; current format and round-trip limits (such as `.xlsx` freeze-pane import, ODS page setup, hidden sheets, and 1904 dates) are listed in [Import and export: XLSX and ODS](Import-Export-XLSX-ODS.md#known-limits). The limits: 10,000 rows, 256 columns and 100,000 cells per sheet, 100 sheets per workbook, 16 MiB per imported file.

## Walkthroughs

Six short recordings show the app at work. They are silent and carry captions in German and English; each plays in the help center of the app (tab *Videos*) and in the manual, with the steps and a transcript beside it.

<!-- opengrid:videos:start -->
| No. | Walkthrough | What it shows | Length |
| --- | --- | --- | --- |
| 1 | First steps: the sheet | Writing into cells, selecting a range, the name box and the sheets at the lower edge. | 0:37 |
| 2 | Formulas and functions | A sum over a range, a function from the catalogue, and a formula that reaches into another sheet. | 0:52 |
| 3 | Conditional formatting | A rule that paints cells by their value, a data bar and a colour scale. | 1:01 |
| 4 | A pivot table from a block of data | Fields to rows, columns and values, and a refresh after the source changes. | 0:42 |
| 5 | Sort, filter and chart | Sorting on several levels, the auto-filter with its column lists, and a chart over the result. | 0:40 |
| 6 | Export as XLSX and ODS, offline | The workbook as an Excel file and as an OpenDocument file, written on this device. | 0:16 |
<!-- opengrid:videos:end -->

<!-- opengrid:manual:start -->
[Manual, German](https://opengrid.ralle1976.cloud/hilfe.html)
[Manual, English](https://opengrid.ralle1976.cloud/help.html)
<!-- opengrid:manual:end -->

## Privacy

- **Nothing is kept unless you ask.** The "Keep local copy" switch (German: "Lokal speichern") is off at every start; with it off, no workbook data is written to the browser's storage. Remains of an older version are thrown away at the first start.
- **One click deletes everything.** The "Delete all" button (German: "Alles löschen") resets the workbook and removes everything the browser keeps of it.
- **Zero upload.** After the page has loaded it makes no network calls; files are parsed in the tab. The CSV export neutralises formula injection, and a refused import leaves the open workbook untouched.

What the browser keeps and how the app is built is in [Privacy and architecture](Datenschutz-und-Architektur.md). The threat model, the import hardening and the known limits are in [SECURITY.md](https://github.com/Ralle1976/opengrid/blob/main/SECURITY.md).

## What OpenGrid does not have (yet)

Arbitrary multi-cell formula expressions in conditional-formatting rules (value rules support cross-sheet `=` threshold cell references). Native Excel/Calc chart objects and native `pivotCache` objects remain out of scope; OpenGrid stores charts and pivot definitions in its own namespace alongside real cell values. All [Wave G4 Excel Pro features](Excel-Pro-Features-G4.md) (data validation, comments, hyperlinks, sheet protection, remove duplicates, text to columns, goal seek, deeper formats, and grid row virtualization) are live in the ribbon, context menus, and Command Palette.

What is deliberately out of scope and what is planned is in [the specification wall](https://github.com/Ralle1976/opengrid/blob/main/docs/SPEC_WALL.md) and the [roadmap](https://github.com/Ralle1976/opengrid/blob/main/ROADMAP.md).

## For contributors

- [README](https://github.com/Ralle1976/opengrid/blob/main/README.md) — the product overview and the quality gates
- [CONTRIBUTING](https://github.com/Ralle1976/opengrid/blob/main/CONTRIBUTING.md) — the ground rules (one focused PR, DCO, tests required)
- [Acceptance tests](https://github.com/Ralle1976/opengrid/blob/main/docs/ACCEPTANCE_TESTS.md) and the [specification wall](https://github.com/Ralle1976/opengrid/blob/main/docs/SPEC_WALL.md) — the clean-room contract the code is built against
- [Release checklist](https://github.com/Ralle1976/opengrid/blob/main/docs/RELEASE_CHECKLIST.md) — the gates and the history audits before a release
- [Design](https://github.com/Ralle1976/opengrid/blob/main/DESIGN.md) — how the app is put together
- [Third-party notices](https://github.com/Ralle1976/opengrid/blob/main/THIRD_PARTY_NOTICES.md) — every package in the bundle with its licence
