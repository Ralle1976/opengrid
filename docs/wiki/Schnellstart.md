# Quick start

<!-- opengrid:nav:start -->
- [Home](Home.md)
- [Quick start](Schnellstart.md)
- [Formulas and data analysis](Formeln-und-Datenanalyse.md)
- [Excel Pro features (G4)](Excel-Pro-Features-G4.md)
- [Import and export: XLSX and ODS](Import-Export-XLSX-ODS.md)
- [Shortcuts](Tastenkuerzel.md)
- [Privacy and architecture](Datenschutz-und-Architektur.md)
<!-- opengrid:nav:end -->

OpenGrid runs in a browser tab. There is nothing to install and no account to make: the page opens on a blank sheet, and what you write stays in that tab. This page is the first five minutes, then a map of the window.

## The first five minutes

1. **Write.** Click a cell and start to type. `Enter` keeps the entry and moves down, `Tab` moves right, `Escape` takes the entry back. A cell that has content changes with `F2` or a double-click.
2. **Calculate.** A formula starts with `=`, for example `=SUM(A1:A10)`. While you type, the formula bar offers the functions by name, and the catalogue in the ribbon under **Formulas** lists every function with its arguments and an example. With German chosen, the same formula reads `=SUMME(A1:A10)`.
3. **Fill.** Drag the small square in the lower-right corner of a selection: a series goes on with its step, a text with a number counts up, and a formula shifts its references while a `$` in front of a column or a row holds that part in place.
4. **Make it readable.** The **Home** tab of the ribbon sets the font, the fill, the borders and the number format. A block of cells merges into one from the same tab.
5. **See it done.** **Examples & Demos** in the top bar opens five finished workbooks, among them a loan built on `PMT` and a quarterly budget built on `SUMIFS`.
6. **Keep it.** Turn on **Keep local copy** and the browser restores the workbook at the next start, or export it as XLSX, ODS or CSV. Nothing leaves the browser.
7. **Ask.** `F1` or the `?` in the top bar opens the help center. One search goes through the shortcuts, the formulas, the functions, the walkthroughs and the questions.

## The parts of the window

From the top down: the **top bar** holds the name of the workbook, Import, Export, Print, Examples, the command palette, the language and the help. Under it the **ribbon** has five tabs: Home for the cell, Insert for charts, Formulas for functions and names, Data for sort, filter and rules, View for panes and hidden rows. The **formula bar** shows what the active cell holds, with the name box to its left. The **sheet** takes the rest of the window, and the **sheet tabs** at the lower edge add, rename and move sheets.

The functions of this part of the app, in the words of the help in the app:

<!-- opengrid:features:start -->
| Function | What it does | Where | Keys |
| --- | --- | --- | --- |
| The sheet | Cells take text, numbers and formulas. The cursor moves with the arrow keys, Tab and Enter. A sheet grows with what is pasted or written into it, and the handle on a row head or a column head sizes the row or column. | The sheet in the middle of the window | — |
| Font, fill, borders and number formats | The Home tab sets the font, its weight and colour, the fill of a cell, the style and colour of its borders and the way a number reads: currency, percent, decimals or a date. A format of a foreign file keeps the money it names. | Ribbon ▸ Home | — |
| Merged cells | A block of cells merges into one. The cursor moves over the block as over one cell, a copy holds the merges that lie whole in its range, and a cut carries the merge to where it lands. | Ribbon ▸ Home, and the menu of the selected cells | — |
| Fill handle and fill down | The small square at the lower-right corner of a selection fills its content over the cells you drag it to. A number continues its series, a formula its pattern. Ctrl+D and Ctrl+R fill the selection from its top row or its left column. | The lower-right corner of a selection | `Ctrl+D`, `Ctrl+R` |
| Copy, cut, paste and paste special | A cut draws a dashed outline around its cells and moves them at the next paste. Paste special takes the aspects to bring over: the values, the formats or the formulas. | Ctrl+C, Ctrl+X, Ctrl+V; Ctrl+Alt+V opens paste special | `Ctrl+C`, `Ctrl+X`, `Ctrl+V`, `Ctrl+Alt+V` |
| Rows and columns: insert, delete, hide | Rows and columns are inserted and deleted from the menu of their heads. The cursor and a sort skip hidden rows and columns, and a marker at the edge of the sheet brings them back. | The menu of a row head or a column head, and Ribbon ▸ View | `Ctrl+Alt+H`, `Ctrl+Alt+Shift+H`, `Ctrl+Alt+J`, `Ctrl+Alt+Shift+J` |
| Find and replace | A bar opens over the sheet and searches the active sheet for a text. Replace goes through the hits one by one. | Ctrl+F finds, Ctrl+H replaces | `Ctrl+F`, `Ctrl+H` |
| Menus of the right click | A right click on a cell, a row head, a column head or a sheet tab opens the menu of that element. After a command the keys of the grid work at once, without a click on a cell first. | The right mouse button over the sheet | — |
| Sheets | The tabs at the lower edge add, rename and duplicate sheets. A name is refused when it is empty, too long, holds a character a sheet name may not hold, or reads like another sheet. | The tabs at the lower edge of the window | — |
| Freeze panes | The first row, the first column or everything above and left of the cursor stays in place while the rest scrolls. | Ribbon ▸ View | — |
| Help center | Four tabs hold the shortcuts, formulas to try, the walkthroughs and a glossary with questions. A search goes through all four. The address ?help=1#videos opens the center on one tab. | The ? button in the top bar, F1 or Ctrl+/ | `F1 / Ctrl+/` |
| Quick tour and the empty sheet | At the first start a tour of three steps shows the formula bar, the examples and the charts. A blank sheet holds hints that start the tour or the help. | At the first start, and from the help center | — |
| Messages of the app | The workbench shows one message at a time. A refusal stays until it is dismissed; a message about work that went through fades and leaves the sheet where it is. | Over the sheet tabs | — |
| Ribbon | Five tabs hold the tools by their kind: Home for the cell, Insert for charts, Formulas for functions and names, Data for sort, filter and rules, View for panes and hidden rows. | Under the top bar | — |
| Top bar | One row holds the title of the workbook, Import, Export, Print, Examples, the command palette, the language and the help. On a narrow window the lesser buttons move into a More menu, so the row never grows a second one. | The upper edge of the window | — |
| Examples and demos | Five workbooks open from the top bar: a loan, a quarterly budget, a product catalogue, revenue figures and a project schedule. Each shows a group of functions on real data, and the help names the workbook a formula comes from. | Examples & Demos in the top bar | — |
| Narrow windows and phones | From a phone 320 pixels wide to a desktop the window has no clipped text and no sideways scroll, and the buttons of the top bar and the ribbon keep a touch target of 44 pixels. | Every width of the window | — |
<!-- opengrid:features:end -->

## Example workbooks

<!-- opengrid:examples:start -->
| Workbook | What it shows | Functions |
| --- | --- | --- |
| Loan & Amortization Schedule | Annuity schedule, interest/principal split, savings FV, and multi-year NPV/IRR/XIRR. | `PMT`, `IPMT`, `PPMT`, `FV`, `NPV`, `IRR`, `XIRR` |
| Quarterly Budget & Variance Analysis | Multi-sheet plan vs. actual with SUMIFS matrix, IFERROR % variance, and conditional rules. | `SUMIFS`, `IFERROR`, `IF`, `SUM` |
| Revenue Statistics & KPI Analysis | 12-month sales ledger with AVERAGEIF, MEDIAN, STDEV, VAR, PERCENTILE, and embedded combo chart. | `AVERAGEIF`, `MEDIAN`, `STDEV`, `VAR`, `PERCENTILE` |
| Product & Price Catalog | Interactive SKU lookup calculator powered by XLOOKUP, VLOOKUP, INDEX/MATCH, and SUMIF. | `XLOOKUP`, `VLOOKUP`, `INDEX`, `MATCH` |
| Project & Shift Schedule | Timeline with calendar/working day duration (DAYS, NETWORKDAYS), status IF, and team SUMIF. | `DAYS`, `NETWORKDAYS`, `IF`, `SUMIF` |
<!-- opengrid:examples:end -->

A workbook opens from **Examples & Demos** in the top bar. The help names the workbook a formula comes from: a formula to try in the help center opens the workbook it belongs to.

## Help inside the app

- The **help center** opens with the `?` button, `F1` or `Ctrl+/`. An address can name one of its tabs: `?help=1#shortcuts`, `?help=1#formulas`, `?help=1#videos` and `?help=1#glossary`.
- The **manual** is the same help as a page beside the app, without a script: [German](https://opengrid.ralle1976.cloud/hilfe.html) and [English](https://opengrid.ralle1976.cloud/help.html).
- The **command palette** (`Ctrl+K`) lists every command by name. Type a part of the name and press `Enter`.
- At the first start a **tour** of three steps shows the formula bar, the examples and the charts. It starts again from the help center.

## Limits

<!-- opengrid:limits:start -->
| Limit | Value |
| --- | --- |
| Rows per sheet | 10,000 |
| Columns per sheet | 256 |
| Cells per sheet | 100,000 |
| Sheets per workbook | 100 |
| Imported file | 16 MiB |
| What an archive may inflate to | 64 MiB |
<!-- opengrid:limits:end -->

A file beyond a limit is refused with a message that names the limit, and the open workbook stays as it was.

## Words this help uses

<!-- opengrid:glossary:start -->
| Term | Meaning |
| --- | --- |
| Active cell | The cell the cursor stands on. The name box names it, and what you type goes into it. |
| Auto-filter | Buttons in the head row of a block that hide the rows whose values do not match the choice. |
| Block | The filled cells around the cursor, up to the next empty row or column. Ctrl+A selects it before it selects the whole sheet. |
| Cell | One field of the sheet, named by its column letter and its row number, as B7. It holds a value, a formula or nothing. |
| Colour scale | A fill between two colours: the smallest value of the range gets one, the largest the other, and the rest lie between. |
| Command palette | The list of every command, opened with Ctrl+K. A part of the name finds the command. |
| Conditional formatting | A rule that paints a cell by its value: red above a limit, a bar as long as the number, a colour from green to red. |
| Cross-sheet reference | A reference to a cell of another sheet, written with the sheet's name and an exclamation mark: =Summary!B2. |
| CSV | A table as plain text, one row per line, the columns apart by a separator. It holds values only: no formats, no formulas. |
| Custom list | An order written down once, as the months of a year, that a sort follows instead of the alphabet. |
| Data bar | A bar in the cell whose length shows how large the value is beside the others of the range. |
| Error value | What a formula shows when it cannot be computed, as #DIV/0! for a division by zero or #NAME? for a name it does not know. |
| Fill handle | The small square at the lower-right corner of a selection. Dragging it copies or continues the content into the neighbouring cells. |
| Formula | A calculation that starts with =. It may name cells, ranges, functions and other sheets, and shows its result. |
| Formula injection | A cell whose text starts with =, +, - or @ and would act as a formula in another program. A CSV export prefixes it with an apostrophe as harmless text, and re-importing that CSV in OpenGrid strips the apostrophe back. |
| Freeze panes | Rows or columns that stay visible while the sheet scrolls under them. |
| Function | A named calculation such as SUM or PMT that takes arguments in brackets. OpenGrid speaks both the English and the German names. |
| Local first | An app that works on this device and needs no server. OpenGrid makes no network request while it runs. |
| Merged cells | A block that acts as one cell: one value, one border, one place for the cursor. |
| Named range | A name that stands for cells, a value or a formula, so that a formula reads =Tax instead of =Rates!$C$2. |
| Number format | The way a value reads: 0.25 as 25 %, 1234.5 as €1,234.50, a number as a date. The value itself stays as it is. |
| ODS | The OpenDocument format of LibreOffice and OpenOffice. It is an open standard, as PDF is. |
| Paste special | Pasting only parts of what was copied: the values without the formulas, or the formats without the values. |
| Pivot table | A summary of a block of data: fields go to rows, columns and values, and the table counts or sums what falls together. |
| Range | A block of cells from one corner to the other, written as B3:D5. Many tools act on the selected range. |
| Reference | The address a formula reads. It is relative (B3) and moves along when it is copied, or absolute ($B$3) and stays on its cell. |
| Session and local copy | What the browser keeps of the open workbook. With Keep local copy on, the workbook returns at the next start; Delete all removes it. |
| Sheet | One table of cells in a workbook. The tabs at the lower edge switch between the sheets. |
| Workbook | The whole file: its sheets, names, charts and rules. OpenGrid keeps one workbook open at a time. |
| XLSX | The file format of Excel since 2007, standardized as Office Open XML. OpenGrid reads and writes it without Excel. |
<!-- opengrid:glossary:end -->
