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

A text file needs no delimiter or encoding prompt: the separator and the encoding (UTF-8, UTF-16, Windows-1252) are detected automatically, subject to the numeric parsing limits noted below. A file is read by its bytes, not by its name.

## What travels

Formulas arrive with their results, and with them the formats, the conditional rules and the charts. Frozen rows and columns travel in both formats on export and return on `.ods` import (`.xlsx` freeze panes are written on export, not yet read back on import). On export, formulas travel with their evaluated result, formats and rules stay as they were within OpenGrid's supported kinds, and a cell whose text could act as a command in another program is written as plain text in CSV.

Charts travel in OpenGrid's own namespace inside `.xlsx` and `.ods`. An Excel-native chart object from a foreign file is not read back, and OpenGrid charts do not appear as chart objects in Excel or Calc. The definition of a pivot table travels the same way, in the `og:pivot` namespace.

Validation rules, comments, hyperlinks and sheet protection that a file brings along are kept and written back on export, and can be edited in the **Data** and **Insert** ribbon tabs; see [Excel Pro features (G4)](Excel-Pro-Features-G4.md).

## What is refused

- A workbook beyond a limit of the table below, or a password-protected workbook: the message names the reason (and asks you to remove the password in another program for encrypted files), and the open workbook stays as it was.
- Macros do not run, external links are not followed, and a formula that would run a command, open another file or call the network is made harmless.

## Known limits

- **Workbook replacement & undo:** A successful import replaces the open workbook without a confirmation prompt and resets the undo history (`Undo` is disabled afterwards). A refused import leaves the open workbook and its undo history unchanged.
- **Sheet renaming on import:** Sheet names longer than 31 characters, with leading or trailing spaces, or containing `\ / ? * [ ] :` are sanitized on import; defined names that point to the original sheet name are not rewritten automatically and evaluate as `#REF!`.
- **CSV & delimited text:** Delimited text imports detect separator and encoding automatically, but locale-formatted numbers with decimal commas (such as German `2,50`) and bare date strings are not automatically localized as German numbers or Excel date serials. CSV export writes the active sheet's raw evaluated values (rather than formatted display strings) and prepends an apostrophe to text starting with `=`, `+`, `-`, `@`, tab or carriage return.
- **XLSX & ODS round-trip differences:**
  - Frozen rows and columns return on `.ods` import; `.xlsx` freeze panes are written on export, not yet restored on import.
  - `.ods` export does not write page setup (`pageMargins` / `pageSetup`).
  - Hidden and very-hidden sheets are shown on import rather than kept hidden.
  - The `.xlsx` 1904 date system (`date1904`) is not converted on import.
  - Number formats are mapped to OpenGrid's built-in format kinds; custom format strings outside those kinds are simplified, and numbers round-tripped through serialization can be rounded around 11 significant digits.
  - Text cells whose content looks numeric or formula-like, error constants (`#DIV/0!`, `#N/A`, etc.), and `.xlsx` formula cells without a cached value may be re-typed or dropped depending on what the file carries.
  - Certain `.xlsx` data-validation list rules from foreign workbooks may keep literal outer quotes or shift column alignment.
  - Legacy Excel 5.0/95 (`.xls`) workbooks lose characters beyond Latin-1 (see [SECURITY.md](https://github.com/Ralle1976/opengrid/blob/main/SECURITY.md)).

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
