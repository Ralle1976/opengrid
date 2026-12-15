# Excel Pro features (G4)

<!-- opengrid:nav:start -->
- [Home](Home.md)
- [Quick start](Schnellstart.md)
- [Formulas and data analysis](Formeln-und-Datenanalyse.md)
- [Excel Pro features (G4)](Excel-Pro-Features-G4.md)
- [Import and export: XLSX and ODS](Import-Export-XLSX-ODS.md)
- [Shortcuts](Tastenkuerzel.md)
- [Privacy and architecture](Datenschutz-und-Architektur.md)
<!-- opengrid:nav:end -->

Wave G4 set out to add what a desktop spreadsheet has and OpenGrid still lacked after charts, pivot tables and conditional formatting. This page says of each function what is in the repository and what is not, because none of them can be used from the interface today.

## Status: in the repository, not in the interface

The engine part, the file formats and the dialogs are built and covered by unit tests. What is missing is the way in: no ribbon button, no menu entry, no command and no key opens one of the dialogs, and the grid shows nothing of a rule, a note or a link. The help center of the app therefore lists every function of this wave as *pending*.

<!-- opengrid:pending:start -->
| Function | What it does |
| --- | --- |
| Data validation | A rule says what a cell may hold: a list to choose from, a whole number, a decimal, a date or a text of a certain length. |
| Cell comments | A note on a cell, with a small red mark in its corner and a list of every note of the sheet. |
| Hyperlinks in cells | A link to a web page, an email address or a place in the workbook. |
| Remove duplicates and text to columns | Remove duplicates keeps the first of equal rows; text to columns splits a text at a separator into the cells beside it. |
| Goal seek | It finds the input at which a formula reaches a wanted result. |
| Number format in depth | A dialog for the format code of a cell beyond the choices of the ribbon. |
| Sheet protection | A locked sheet takes changes only in the cells marked as free. |
| A grid that draws only what is in view | For very large sheets the grid is to draw the rows and columns in view only. |
<!-- opengrid:pending:end -->

## What is there, and what is missing

| Function | In the repository | Missing before you can use it |
| :--- | :--- | :--- |
| **Data validation** | Rules in five kinds; read and written with `.xlsx` and `.ods`; a check that holds a typed value up to the rule of its cell; a dialog that reports an added, updated and removed rule | A command that opens the dialog; the step that writes a rule into the sheet; the check in the cell editor, which no code calls today; a list to choose from in the grid |
| **Cell comments** | Notes with an optional author; read and written with both formats; they move with a sort and a paste; a popover and a drawer with their callbacks | A way to open them from a cell; a mark in the corner of a cell that has a note |
| **Hyperlinks** | Targets of the web, mail and in-workbook kinds; read and written with both formats; they move with a sort and a paste; a dialog that saves and removes | A way to open it; a link in the grid and a click that follows it |
| **Sheet protection** | Locked and open cells; the engine refuses a write, a move or a sort on a locked sheet; read and written with both formats; a dialog with its toggle | A command that opens the dialog; an indication in the interface that a sheet is locked |
| **Remove duplicates** | The rule that finds equal rows; a dialog that shows what would go | The step that removes the rows: the dialog has no callback that applies a result |
| **Text to columns** | The split of a text at a delimiter; a dialog with a preview | The step that writes the cells: the dialog has no callback that applies a result |
| **Goal seek** | The search that closes in on two points on either side of the goal; a dialog with its three fields | The step that writes the found value: the dialog has no callback that applies a result |
| **Number format in depth** | A dialog with scientific, accounting and custom choices | The formatting of a custom code, and the step that applies it: the dialog changes nothing yet |
| **A grid that draws only what is in view** | A hook for the rows and columns in view | Its use by the grid |

## What you can do with it today

- **A file that brings them along is not stripped.** Rules, notes, links and protection that an `.xlsx` or `.ods` file contains are read, kept and written back on export.
- **A protected sheet stays protected.** The engine refuses a change to a locked cell of a sheet that arrived protected.
- **Nothing can be created or edited in OpenGrid.** To add a rule, a note, a link or the protection, use the program the file came from.

## What the wave brought that you can use

The waves before it closed part of the distance to a desktop spreadsheet, and these are open from the ribbon:

- **[Pivot tables](Formeln-und-Datenanalyse.md)** — fields to rows, columns and values, several aggregations, totals, and a refresh after the source changes.
- **[Area and doughnut charts](Formeln-und-Datenanalyse.md)** — two more kinds beside bar, line, pie, scatter, bubble, radar and combo.
- **[Conditional formatting: scales, bars and cross-sheet rules](Formeln-und-Datenanalyse.md)** — between, starts with, ends with, duplicate and unique; a two-colour scale, a data bar, and a limit taken from a cell of another sheet.

What is planned for the functions above is in the [roadmap](https://github.com/Ralle1976/opengrid/blob/main/ROADMAP.md), and the contract of the wave is in the [specification wall](https://github.com/Ralle1976/opengrid/blob/main/docs/SPEC_WALL.md).
