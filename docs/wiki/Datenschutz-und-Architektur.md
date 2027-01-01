# Privacy and architecture

<!-- opengrid:nav:start -->
- [Home](Home.md)
- [Quick start](Schnellstart.md)
- [Formulas and data analysis](Formeln-und-Datenanalyse.md)
- [Excel Pro features (G4)](Excel-Pro-Features-G4.md)
- [Import and export: XLSX and ODS](Import-Export-XLSX-ODS.md)
- [Shortcuts](Tastenkuerzel.md)
- [Privacy and architecture](Datenschutz-und-Architektur.md)
<!-- opengrid:nav:end -->

OpenGrid is local-first: the app, its files and its formulas work in your browser, and no server takes part after the page has loaded.

## Privacy

- **Nothing is kept unless you ask.** The "Keep local copy" switch (German: "Lokal speichern") is off at every start. With it off, no workbook data is written to the browser's storage. Remains of an older version are thrown away at the first start. The same goes for custom sort lists, which can be taken from the cells of a sheet: with the switch off they last as long as the page is open — in the memory of the page and nowhere else; `Delete all` takes them with the workbook.
- **With the switch on**, the browser keeps the workbook under the name `opengrid:workbook:v1`, in its IndexedDB, or in its local storage where IndexedDB is not at hand. It is this browser on this device; another browser or another device does not see it. Your own sort lists are kept beside it, under `opengrid:sortLists`.
- **Always kept** are three small settings in local storage: the language, whether the local copy is on, and that the first tour was seen. Your own sort lists are not among them: a list can be taken from the cells of a sheet, so it counts as content. Turning the switch off takes the lists with the workbook, and a start that finds the switch off throws away any list left behind.
- **One click deletes everything.** The "Delete all" button (German: "Alles löschen") resets the workbook and removes everything the browser keeps of it.
- **Zero upload.** After the page has loaded the app makes no network call. Files are parsed in the tab. The CSV export neutralises formula injection, and a refused import leaves the open workbook untouched.
- **The help makes no call either.** The help center, the manual pages and the walkthrough videos come from the same site as the app and load nothing from another site.

## Functions of this page

<!-- opengrid:features:start -->
| Function | What it does | Where | Keys |
| --- | --- | --- | --- |
| German and English | One button in the top bar switches the whole interface. Formulas speak both languages at once: =SUMME(A1:A3) and =SUM(A1:A3) are the same formula, whichever language the interface has. | The language button in the top bar | — |
| Local first: no network | The app calls no server. Files, formulas and charts are worked on this device, in this browser. Keep local copy saves the workbook in this browser and restores it at the next start; Delete all removes it. A saved session that is broken opens a blank workbook with a message. | Keep local copy and Delete all in the top bar | — |
<!-- opengrid:features:end -->

## Questions

<!-- opengrid:faq:start -->
**Where is my workbook stored?**  
In this browser, and only there. With Keep local copy on, the browser keeps the workbook and restores it at the next start. To have the file somewhere else, export it as XLSX, ODS or CSV.
**Does OpenGrid send anything to a server?**  
No. The app, its help and its videos come from the same site, and after that the app makes no request. Files are read and written on this device.
**Why does my formula show #NAME??**  
The formula names something the engine does not know: a misspelt function, a name that is not defined, or a name a file could not deliver. The function catalogue shows the right spelling in both languages.
**German or English function names?**  
Both, at the same time. =SUMME(A1:A3) and =SUM(A1:A3) are the same formula, whichever language the interface has.
**Can I open my Excel files?**  
Files in .xlsx and .ods open, and .csv and delimited text as well. A file is read by its bytes, not by its name. Macros do not run, external links are not followed, and a formula that could act as a command is kept as text.
**A file is refused. Why?**  
The message names the limit: more than 16 MiB in a file, more than 100 sheets, more than 10,000 rows or 256 columns in a sheet, more than 100,000 cells, or an archive that claims to grow beyond 64 MiB. The open workbook stays as it was.
**How do I undo a step?**  
Ctrl+Z takes the last step back, Ctrl+Y or Ctrl+Shift+Z brings it again. A sort, a pivot and a paste are one step each.
**Does OpenGrid work on a phone?**  
Yes, down to a width of 320 pixels. The top bar stays one row, the lesser buttons move into More, and the buttons keep a size a finger can hit.
**How do I get back to a blank sheet?**  
Examples & Demos in the top bar offers a blank workbook. Delete all in the top bar also removes what the browser keeps of the open workbook.
**The videos have no voice. Is that intended?**  
Yes. The walkthroughs are silent recordings with captions in German and English; they need no sound to be followed. A spoken track can be added to the same files later.
**Where are data validation, comments, hyperlinks and sheet protection?**  
In the Data, Insert and Home tabs of the ribbon, in the cell context menu and in the command palette (Ctrl+K): Shift+F2 edits a comment, Ctrl+Shift+K opens hyperlinks, and Alt+Down opens a validation dropdown.
**Where do I report a mistake?**  
In the issues of the repository on GitHub. A security problem goes the way SECURITY.md describes, so that it is not public before it is fixed.
<!-- opengrid:faq:end -->

## How it is built

- **Calculation:** [HyperFormula](https://hyperformula.handsontable.com/) holds the cells and the formulas and recalculates what a change touches, along its dependency graph.
- **The interface:** React and TypeScript draw the grid, the ribbon and the dialogs. The workbook lives in the memory of the tab.
- **Files:** [SheetJS](https://sheetjs.com/) reads and writes `.xlsx` and `.ods`. A layer of OpenGrid's own carries what SheetJS does not, such as conditional rules, charts, pivot tables, notes and links. A file is parsed in a web worker, so the sheet stays responsive.
- **Help:** the help center, the manual pages and the generated parts of this wiki come from the same source files. `npm run docs:check-drift` fails when a page is out of date.
- **Served:** a static bundle under a strict Content-Security-Policy. The headers are listed in [SECURITY.md](https://github.com/Ralle1976/opengrid/blob/main/SECURITY.md).

The design in depth is in [DESIGN.md](https://github.com/Ralle1976/opengrid/blob/main/DESIGN.md), the threat model and the import hardening in [SECURITY.md](https://github.com/Ralle1976/opengrid/blob/main/SECURITY.md), and the clean-room contract in the [acceptance tests](https://github.com/Ralle1976/opengrid/blob/main/docs/ACCEPTANCE_TESTS.md) and the [specification wall](https://github.com/Ralle1976/opengrid/blob/main/docs/SPEC_WALL.md).
