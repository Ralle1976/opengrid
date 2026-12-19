# Shortcuts

<!-- opengrid:nav:start -->
- [Home](Home.md)
- [Quick start](Schnellstart.md)
- [Formulas and data analysis](Formeln-und-Datenanalyse.md)
- [Excel Pro features (G4)](Excel-Pro-Features-G4.md)
- [Import and export: XLSX and ODS](Import-Export-XLSX-ODS.md)
- [Shortcuts](Tastenkuerzel.md)
- [Privacy and architecture](Datenschutz-und-Architektur.md)
<!-- opengrid:nav:end -->

The keys as the app shows them. `Ctrl` and `⌘` are the same key to the app, so on macOS the `⌘` key takes the place of `Ctrl`.

## In the grid

<!-- opengrid:keys-grid:start -->
| Key | In the grid |
| --- | --- |
| `Arrow keys / Tab / Enter` | Move and step through the cells |
| `Ctrl + Arrow` | Jump to the edge of a block |
| `Shift + Arrow / Drag` | Extend the selection |
| `Ctrl + A` | Select the block, then the whole sheet |
| `Home / End` | First or last column; with Ctrl a corner of the sheet |
| `PageUp / PageDown` | Ten rows up or down |
| `Name box + Enter` | Go to an address or a named range |
| `F2 / Double-click / Type` | Edit the active cell |
| `Escape` | End the edit, dismiss a message |
| `Ctrl + Z / Ctrl + Y` | Undo and redo |
| `Delete / Backspace` | Clear the selected cells |
<!-- opengrid:keys-grid:end -->

## Commands with a key

<!-- opengrid:keys-commands:start -->
| Key | Command | Area |
| --- | --- | --- |
| `Ctrl+K` | Open Command Palette | Help |
| `Ctrl+P` | Print Sheet or Save as PDF | File |
| `Ctrl+F` | Find in Sheet | Edit |
| `Ctrl+H` | Find & Replace in Sheet | Edit |
| `Ctrl+C` | Copy | Edit |
| `Ctrl+X` | Cut | Edit |
| `Ctrl+V` | Paste | Edit |
| `Ctrl+Alt+V` | Paste Special (values only, formatting only, transposed) | Edit |
| `Ctrl+Shift+C` | Show or Hide the Charts | View |
| `F1 / Ctrl+/` | Open Help Center | Help |
| `Ctrl+Alt+S` | Open the Sort Dialog (Rows, Columns, Custom Lists) | Data |
| `Ctrl+D` | Fill Selection Down (Ctrl+D) | Data |
| `Ctrl+R` | Fill Selection Right (Ctrl+R) | Data |
| `Ctrl+Shift+L` | Turn the Auto-Filter On / Off | Data |
| `Ctrl+F3` | Open the Name Manager | Data |
| `Shift+F2` | Edit Comment | Data |
| `Ctrl+Shift+K` | Insert Hyperlink | Data |
| `Ctrl+Shift+F` | Find Across Workbook | Edit |
| `Ctrl+Alt+H` | Hide the Rows of the Selection | View |
| `Ctrl+Alt+Shift+H` | Show the Hidden Rows the Selection Touches | View |
| `Ctrl+Alt+J` | Hide the Columns of the Selection | View |
| `Ctrl+Alt+Shift+J` | Show the Hidden Columns the Selection Touches | View |
<!-- opengrid:keys-commands:end -->

## The command palette

Every command of the app is in the command palette, with a key or without. It opens with `Ctrl+K` or its button in the top bar.

<!-- opengrid:features:start -->
| Function | What it does | Where | Keys |
| --- | --- | --- | --- |
| Command palette | One list holds every command of the app, from import to freeze. Type a part of its name and run it with Enter, without looking for its button. | Ctrl+K, and the button in the top bar | `Ctrl+K` |
<!-- opengrid:features:end -->

## Where else the keys stand

The same two tables are in the help center of the app (tab **Shortcuts**) and in the manual: [German](https://opengrid.ralle1976.cloud/hilfe.html#shortcuts) and [English](https://opengrid.ralle1976.cloud/help.html#shortcuts). `?help=1#shortcuts` opens the help center on that tab.

The tables are not written by hand. `npm run docs:build` takes them from the command registry of the app, and `npm run docs:check-drift` fails when a page still shows a key the app no longer has.
