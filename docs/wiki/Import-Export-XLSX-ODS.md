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

A text file needs no delimiter or encoding prompt: the separator and the encoding (UTF-8, UTF-16, Windows-1252) are detected automatically. A file is read by its bytes, not by its name.

## What travels

Formulas arrive with their results, and with them the formats, the conditional rules and the charts. Frozen rows and columns travel in both formats on export and return on both `.xlsx` and `.ods` import. On export, formulas travel with their evaluated result, formats and rules stay as they were within OpenGrid's supported kinds, and a cell whose text could act as a command in another program is prefixed with an apostrophe in CSV, which OpenGrid strips again on re-import.

Charts travel in OpenGrid's own namespace inside `.xlsx` and `.ods`. An Excel-native chart object from a foreign file is not read back, and OpenGrid charts do not appear as chart objects in Excel or Calc. The definition of a pivot table travels the same way, in the `og:pivot` namespace.

Validation rules, comments, hyperlinks and sheet protection that a file brings along are kept and written back on export, and can be edited in the **Data** and **Insert** ribbon tabs; see [Excel Pro features (G4)](Excel-Pro-Features-G4.md).

## What is refused

- A workbook beyond a limit of the table below, or a password-protected workbook: the message names the reason (and asks you to remove the password in another program for encrypted files), and the open workbook stays as it was.
- Macros do not run, external links are not followed, and a formula that would run a command, open another file or call the network is made harmless.

## Known limits

- **Workbook replacement & undo:** A successful import replaces the open workbook without a confirmation prompt and resets the undo history (`Undo` is disabled afterwards). A refused import leaves the open workbook and its undo history unchanged.
- **Sheet renaming on import:** Sheet names longer than 31 characters, with leading or trailing spaces, or containing `\ / ? * [ ] :` are sanitized on import; the defined names, the formulas, the rules and the validations of the file follow the sheet under its new name.
- **CSV & delimited text:** Delimited text imports detect separator and encoding automatically, including German decimal commas, thousands dots (also a single group such as `10.000`, where the file is German throughout; a percentage without a decimal separator such as `19%` is written alike in both languages and does not turn the file English), percentages, ISO dates/times, and German `DD.MM.YYYY` text dates (parsed into Excel date serials with date formatting). CSV export writes the active sheet's formatted display text; it prepends an apostrophe to formatted values starting with `=`, `+`, `@` (with optional leading whitespace), tab, carriage return, or newline — and to leading `-` unless the cell is a number formatted as a safe negative number, currency, percentage or scientific value — and it quotes a field that holds a comma, a quote, a line break or another separator candidate, so a sheet of one column comes back as one column. Re-importing such a CSV inside OpenGrid removes that leading apostrophe for ordinary text while keeping unsafe formulas neutralized as literal text.
- **XLSX & ODS round-trip differences:**
  - `.ods` export does not write page setup (`pageMargins` / `pageSetup`).
  - In an `.ods` file, number formats are mapped to OpenGrid's built-in format kinds and a custom format string outside those kinds is simplified; an `.xlsx` file keeps the format code it brought.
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
| Export as XLSX, ODS or CSV | The top bar writes the workbook as an Excel file or an OpenDocument file, or the active sheet as CSV. Formulas travel with their result, formats and rules stay as they were, and a cell whose text could act as a command in another program is prefixed with an apostrophe in CSV (which OpenGrid strips again on re-import). | Export in the top bar | — |
<!-- opengrid:features:end -->

## Shown in the walkthrough

[Export as XLSX and ODS, offline](https://opengrid.ralle1976.cloud/help.html#video-offline-export): the workbook as an Excel file and as an OpenDocument file, written on this device. All six walkthroughs are on [Home](Home.md#walkthroughs).

The import hardening and the threat model are in [SECURITY.md](https://github.com/Ralle1976/opengrid/blob/main/SECURITY.md).
