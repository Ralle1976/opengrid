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

Wave G4 delivers desktop spreadsheet pro capabilities across Ribbon (`Home`, `Insert`, `Data`), context menus, keyboard shortcuts, Command Palette (`Ctrl+K`), Undo/Redo, and `.xlsx`/`.ods` round-trips.

## Live functions in OpenGrid (G4)

<!-- opengrid:features:start -->
| Function | What it does | Where | Keys |
| --- | --- | --- | --- |
| Data validation | A rule says what a cell may hold: a list to choose from (including an in-cell dropdown and Alt+Down), a whole number, a decimal, a date or a text of a certain length. | Ribbon ▸ Data, context menu, and the command palette | — |
| Cell comments | A note on a cell, with a small red mark in its corner, a popover preview, an inline editor (Shift+F2) and a drawer listing every note of the sheet. | Ribbon ▸ Insert, context menu, and Shift+F2 | `Shift+F2` |
| Hyperlinks in cells | A link to a web page (https:// or http://), an email address or a cell in the workbook (#Sheet1!A1), opened with Ctrl+Shift+K and followed via Ctrl+click or the link button. | Ribbon ▸ Insert, context menu, and Ctrl+Shift+K | `Ctrl+Shift+K` |
| Remove duplicates and text to columns | Remove duplicates keeps the first of equal rows; text to columns splits cell text at a delimiter into the columns beside it, with live preview and one-step undo. | Ribbon ▸ Data, and the command palette | — |
| Goal seek | Finds the input value for a changing cell at which a formula cell reaches the target value, with one-step undo. | Ribbon ▸ Data, and the command palette | — |
| Number format in depth | Sets underline, strikethrough, vertical alignment (top/middle/bottom), scientific and accounting formats, and per-cell lock state for sheet protection. | Ribbon ▸ Home, context menu, and the command palette | — |
| Sheet protection | A locked sheet accepts changes only in cells marked as unlocked, refuses to be deleted or rebuilt by a pivot refresh, keeps the lock of its cells under a paste, shows a protection badge on the tab and status bar, and survives .xlsx/.ods round-trips. It has no password: it guards against accidental changes, not against a person at the device. | Ribbon ▸ Data, and the command palette | — |
| A grid that draws only what is in view | Large sheets window only visible rows plus overscan with top and bottom spacers, keeping scrolling, keyboard jumps and frozen bands fast. | Automatic on sheets above 80 rows | — |
<!-- opengrid:features:end -->

## Quick reference

| Function | Where to open | Round-trip & Undo |
| :--- | :--- | :--- |
| **Data validation** | **Ribbon ▸ Data ▸ Validation**, cell context menu, or palette | `.xlsx` `<dataValidations>`, `.ods` `table:content-validation`, 1-step Undo, in-cell dropdown (`Alt+Down`), pre-commit gate |
| **Cell comments** | **Ribbon ▸ Insert ▸ Comment**, `Shift+F2`, context menu, or corner triangle | `.xlsx` `xl/comments*.xml`, `.ods` `office:annotation`, popover & drawer, 1-step Undo |
| **Hyperlinks** | **Ribbon ▸ Insert ▸ Link**, `Ctrl+Shift+K`, or context menu | `.xlsx` relationships & `<hyperlinks>`, `.ods` `xlink:href`, safe URL & `#Sheet!A1` jumps |
| **Remove duplicates** | **Ribbon ▸ Data ▸ Duplicates** or palette | Deduplicates rows in selection with header option, 1-step Undo |
| **Text to columns** | **Ribbon ▸ Data ▸ Text to Cols** or palette | Live 2-step preview over cell text (`comma`, `semicolon`, `tab`, `space`, custom), 1-step Undo |
| **Goal seek** | **Ribbon ▸ Data ▸ Goal Seek** or palette | Iterative solver over HyperFormula DAG with residual display and 1-step Undo |
| **Number format in depth** | **Ribbon ▸ Home ▸ More Formats…** or cell context menu | Underline, strikethrough, vertical alignment, `scientific` (`1.23E+03`), `accounting`, cell lock state |
| **Sheet protection** | **Ribbon ▸ Data ▸ Protect** or palette | `.xlsx` `<sheetProtection>`, `.ods` `table:protected`, protects locked cells while leaving `locked: false` cells editable |
| **Viewport virtualization** | Automatic for sheets above 80 rows | Renders only visible rows plus overscan with top/bottom spacers while keeping freeze panes & jumps intact |

## Pending items

<!-- opengrid:pending:start -->
| Function | What it does |
| --- | --- |
<!-- opengrid:pending:end -->

See the [roadmap](https://github.com/Ralle1976/opengrid/blob/main/ROADMAP.md) and the [specification wall](https://github.com/Ralle1976/opengrid/blob/main/docs/SPEC_WALL.md).
