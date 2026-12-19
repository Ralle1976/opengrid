# Formulas and data analysis

<!-- opengrid:nav:start -->
- [Home](Home.md)
- [Quick start](Schnellstart.md)
- [Formulas and data analysis](Formeln-und-Datenanalyse.md)
- [Excel Pro features (G4)](Excel-Pro-Features-G4.md)
- [Import and export: XLSX and ODS](Import-Export-XLSX-ODS.md)
- [Shortcuts](Tastenkuerzel.md)
- [Privacy and architecture](Datenschutz-und-Architektur.md)
<!-- opengrid:nav:end -->

## Writing a formula

A formula starts with `=` and may name cells (`A1`), ranges (`A1:B10`), cells of another sheet (`=Summary!B2`) and names you have defined. The engine recalculates the cells that depend on a change, and only those. An error — `#DIV/0!`, `#REF!`, `#NAME?`, `#VALUE!` — travels into every cell that reads it.

Formulas speak both languages at once: `=SUMME(A1:A3)` and `=SUM(A1:A3)` are the same formula, whichever language the interface has. While you type, the formula bar completes the function names in the language of the interface, and the `fx` button opens the function guide, grouped by category.

The engine is [HyperFormula](https://hyperformula.handsontable.com/) with 423 functions. The complete reference, with the arguments and an example for each, is the catalogue in the app under **Formulas** in the ribbon; this page does not copy it.

## Formulas to try

<!-- opengrid:recipes:start -->
| Formula | What it does |
| --- | --- |
| `=PMT(0.05/12,60,-20000)` | Monthly loan payment (PMT) |
| `=SUMIFS(E3:E14,A3:A14,"IT & Cloud",B3:B14,"Q1")` | Sum with several criteria (SUMIFS) |
| `=XLOOKUP("SKU-104",A3:A10,E3:E10,0)` | Lookup in both directions (XLOOKUP) |
| `=STDEV(B3:B14)` | Spread of a sample (STDEV) |
| `=DAYS(DATE(2026,12,31),TODAY())` | Days between two dates (DAYS) |
<!-- opengrid:recipes:end -->

In the help center, tab **Formulas & Functions**, each of these goes into the active cell with one click, and the example workbook it belongs to opens with it.

## Functions of this page

<!-- opengrid:features:start -->
| Function | What it does | Where | Keys |
| --- | --- | --- | --- |
| Formula bar | The bar over the sheet shows what the active cell holds: the formula and not only its result. While you type, it offers the functions whose name begins with the typed letters, in the language of the interface. | The bar over the sheet, right of the name box | — |
| Formulas and functions | A formula starts with = and may name other cells, ranges and sheets. The engine recalculates what depends on a change, and an error travels to every cell that reads it. The function catalogue lists every function with its arguments and an example. | Ribbon ▸ Formulas, and the completion in the formula bar | — |
| Summary of a selection | A selected range of numbers gets a small chart beside the sheet: sum, average, minimum, maximum, spread and count at a glance. | The chart rail beside the sheet | — |
| Sort | The sort dialog sorts a block on several levels, each ascending or descending, from top to bottom or from left to right. A first row of headers stays on top, and a custom list gives the order, for instance the months of a year. | Ribbon ▸ Data, and Ctrl+Alt+S | `Ctrl+Alt+S` |
| Auto-filter | The auto-filter puts a button into the head row of a block. It lists the values of its column, and the rows that do not match the choice are hidden until the filter is cleared. | Ribbon ▸ Data, and Ctrl+Shift+L | `Ctrl+Shift+L` |
| Conditional formatting | A rule paints the cells of a range that meet a condition: a value above, below or between limits, or a text that contains something. The look is a fill, a font colour or bold. The rule list shows every rule of the sheet and takes one off again. | Ribbon ▸ Data, and the command palette | — |
| Name box and named ranges | The name box shows the address of the cursor and takes an address or a range to go to. A name stands for cells, a value or a formula; formulas read it where they would read the cells. The manager renames and deletes the names. | Left of the formula bar, and Ribbon ▸ Formulas | `Ctrl+F3` |
| Charts | A range of numbers becomes a bar, line, pie, scatter, bubble, radar or combo chart. A form sets the title, the legend, data labels, gridlines and colours, and the card of a chart saves it as a PNG. | Ribbon ▸ Insert, and Ctrl+Shift+C | `Ctrl+Shift+C` |
| Area and doughnut charts | Besides the first kinds a chart is an area, a stacked area or a doughnut. The three kinds survive a trip through an .xlsx file and an .ods file. | Ribbon ▸ Insert, and Ctrl+Shift+C | `Ctrl+Shift+C` |
| Pivot tables | A pivot table sums up a block of data: fields go to rows, columns and values, and the result stands on a new sheet as plain values. Refresh pivot builds it again after the source changes. The definition travels in an .xlsx file and an .ods file. | Data in the top bar, and the command palette | — |
| Conditional formatting: scales, bars and cross-sheet rules | A rule also knows between, starts with, ends with, duplicate and unique. A two-colour scale or a data bar paints a cell by its place in the range, and a limit may come from a cell of another sheet. | Ribbon ▸ Data, and the command palette | — |
| Formula audit and error inspector | Traces formula precedents and dependents across sheets, highlights links with non-color-only badges, and lists every workbook formula error with explanations, hints, and one-click jumps. | Ribbon ▸ Formulas ▸ Formula Auditing, and the command palette | — |
| Workbook-wide search across values, formulas, and names | Searches across the active sheet or the entire workbook for display values, canonical or German formulas, and defined names, jumping directly to matching cells and sheets. | Ctrl+F (scope toggle) and Ctrl+Shift+F | `Ctrl+Shift+F` |
<!-- opengrid:features:end -->

## Shown in the walkthroughs

- [Formulas and functions](https://opengrid.ralle1976.cloud/help.html#video-formulas): a sum over a range, a function from the catalogue, and a formula that reaches into another sheet.
- [Conditional formatting](https://opengrid.ralle1976.cloud/help.html#video-conditional-formatting): a rule that paints cells by their value, a data bar and a colour scale.
- [A pivot table from a block of data](https://opengrid.ralle1976.cloud/help.html#video-pivot-table): fields to rows, columns and values, and a refresh after the source changes.
- [Sort, filter and chart](https://opengrid.ralle1976.cloud/help.html#video-sort-filter-charts): sorting on several levels, the auto-filter with its column lists, and a chart over the result.

All six walkthroughs are on [Home](Home.md#walkthroughs). The words of the help are explained in the [glossary](Schnellstart.md#words-this-help-uses).
