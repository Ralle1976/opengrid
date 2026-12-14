# OpenGrid — Home

OpenGrid (`v0.3.0`) is a local-first, clean-room spreadsheet workbench built with React, TypeScript, [HyperFormula](https://hyperformula.handsontable.com/), and [SheetJS](https://sheetjs.com/). Every formula, workbook, and recalculation stays in the browser tab — no account, no backend, no telemetry.

**Live demo:** [opengrid.ralle1976.cloud](https://opengrid.ralle1976.cloud/) — the current `main` as a static bundle. The security headers the page is served with are listed in [SECURITY.md](../../SECURITY.md), and `build-meta.json` beside the page names the commit it was built from. Nothing of a workbook is stored in your browser unless you turn on the "Keep local copy" switch.

## The Core

- **Formula engine:** [HyperFormula](https://hyperformula.handsontable.com/) `3.5.0` with **423** Excel-compatible functions (including `PMT`, `NPV`, `IRR`, `XNPV`, `XIRR`, `XLOOKUP`, `SUMIFS`), an incremental dependency graph (DAG), cross-sheet references, error propagation (`#DIV/0!`, `#REF!`, `#NAME?`, `#VALUE!`), and full German function names (`=SUMME`, `=WENN`, `=SVERWEIS`) alongside canonical English names.
- **Clean start, Examples & `?` Help Center:** Opens cleanly on a blank editable sheet; **Examples & Demos** loads five multi-sheet showcase workbooks (including Loan & Amortization with `NPV`/`IRR`/`XIRR`), while the `?` Help Center provides searchable function reference, 1-click quick-try formulas, and direct Wiki links.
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

Every feature of the sheet survives a reload (when you keep a local copy), an `.xlsx` round trip and an `.ods` round trip, unless the table above says otherwise. The limits: 10,000 rows, 256 columns and 100,000 cells per sheet, 100 sheets per workbook, 16 MiB per imported file.

## Privacy

- **Nothing is kept unless you ask.** The "Keep local copy" switch (German: "Lokal speichern") is off at every start; with it off, no workbook data is written to the browser's storage. Remains of an older version are thrown away at the first start.
- **One click deletes everything.** The "Delete all" button (German: "Alles löschen") resets the workbook and removes everything the browser keeps of it.
- **Zero upload.** After the page has loaded it makes no network calls; files are parsed in the tab. The CSV export neutralises formula injection, and a refused import leaves the open workbook untouched.

The threat model, the import hardening and the known limits are in [SECURITY.md](../../SECURITY.md).

## What OpenGrid does not have (yet)

Data validation, hyperlinks, comments, sheet protection, a virtualised grid, arbitrary multi-cell formula expressions in conditional-formatting rules (value rules support cross-sheet `=` threshold cell references). What is deliberately out of scope and what is planned is in [the specification wall](../SPEC_WALL.md) and the [roadmap](../../ROADMAP.md).

## For contributors

- [README](../../README.md) — the product overview and the quality gates
- [CONTRIBUTING](../../CONTRIBUTING.md) — the ground rules (one focused PR, DCO, tests required)
- [Acceptance tests](../ACCEPTANCE_TESTS.md) and the [specification wall](../SPEC_WALL.md) — the clean-room contract the code is built against
- [Release checklist](../RELEASE_CHECKLIST.md) — the gates and the history audits before a release
- [Third-party notices](../../THIRD_PARTY_NOTICES.md) — every package in the bundle with its licence
