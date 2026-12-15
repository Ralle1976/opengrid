# Import and export: XLSX and ODS

<!-- opengrid:nav:start -->
- [Home](Home.md)
- [Quick start](Schnellstart.md)
- [Formulas and data analysis](Formeln-und-Datenanalyse.md)
- [Excel Pro features (G4)](Excel-Pro-Features-G4.md)
- [Import and export: XLSX and ODS](Import-Export-XLSX-ODS.md)
- [Shortcuts](Tastenkuerzel.md)
- [Privacy and architecture](Datenschutz-und-Architektur.md)
<!-- opengrid:nav:end -->

OpenGrid reads and writes spreadsheet files in the browser tab. A file is parsed on your device; nothing is uploaded.

## Formats

| Direction | Formats |
| :--- | :--- |
| Open | `.xlsx`, `.ods`, `.csv`, and delimited text such as `.tsv` and `.txt` |
| Save | `.xlsx` and `.ods` for the workbook, `.csv` for the active sheet |

A text file needs no setting: the separator and the encoding are found on their own. A file is read by its bytes, not by its name.

## What travels

Formulas arrive with their results, and with them the formats, the conditional rules, the charts and the frozen rows and columns. On export the same goes back into the file: formulas with their result, formats and rules as they were. A cell whose text could act as a command in another program is written as plain text.

Charts travel in OpenGrid's own namespace inside `.xlsx` and `.ods`. An Excel-native chart object from a foreign file is not read back, and OpenGrid charts do not appear as chart objects in Excel or Calc. The definition of a pivot table travels the same way, in the `og:pivot` namespace.

Rules, notes, links and protection that a file brings along are kept and written back on export. No dialog of the app edits them yet; see [Excel Pro features (G4)](Excel-Pro-Features-G4.md).

## What is refused

- A workbook beyond a limit of the table below: the message names the limit, and the open workbook stays as it was.
- Macros do not run, external links are not followed, and a formula that would run a command, open another file or call the network is made harmless.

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

## Functions of this page

<!-- opengrid:features:start -->
| Function | What it does | Where | Keys |
| --- | --- | --- | --- |
| Print and page setup | A form sets the orientation, the paper, the margins, the scaling and the print area of the active sheet, and then opens the print dialog of the browser. | Ctrl+P, and the printer button in the top bar | `Ctrl+P` |
| Import a file | The top bar opens .xlsx, .ods, .csv and delimited text. The file is read in this browser and goes no further; nothing is uploaded. A file is read by its bytes, not by its name, and one that is too large or unsafe is refused with a message that names the reason, before the open workbook changes. | Import in the top bar, and Ctrl+K | — |
| Export as XLSX, ODS or CSV | The top bar writes the workbook as an Excel file or an OpenDocument file, or the active sheet as CSV. Formulas travel with their result, formats and rules stay as they were, and a cell whose text could act as a command in another program is written as plain text. | Export in the top bar | — |
<!-- opengrid:features:end -->

## Shown in the walkthrough

[Export as XLSX and ODS, offline](https://opengrid.ralle1976.cloud/help.html#video-offline-export): the workbook as an Excel file and as an OpenDocument file, written on this device. All six walkthroughs are on [Home](Home.md#walkthroughs).

The import hardening and the threat model are in [SECURITY.md](https://github.com/Ralle1976/opengrid/blob/main/SECURITY.md).
