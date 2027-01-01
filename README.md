# OpenGrid

**A fast, offline-private spreadsheet workbench that keeps every formula, `.ods`, `.xlsx`, and `.csv` workbook on your machine.**

OpenGrid is a local-first, clean-room spreadsheet workbench built with React, TypeScript, [HyperFormula](https://hyperformula.handsontable.com/), and [SheetJS](https://sheetjs.com/). No account, no cloud upload, no telemetry, and no subscription lock-in.

> **Try it live:** [opengrid.ralle1976.cloud](https://opengrid.ralle1976.cloud/) — the current `main` as a static bundle, served over HTTPS (HSTS) with a strict Content-Security-Policy (`default-src 'self'`, `script-src 'self'`, `object-src 'none'`, `frame-ancestors 'none'`). Nothing of a workbook is stored in your browser unless you turn on the "Keep local copy" switch, and one click on "Delete all" removes everything again — the privacy gate of [SECURITY.md](SECURITY.md). [`build-meta.json`](https://opengrid.ralle1976.cloud/build-meta.json) names the commit the page was built from, and the status bar shows the same badge.

---

## Why OpenGrid Exists (Product Positioning)

- **Who it is for:** Financial analysts, founders, operators, and developers who inspect budgets, CSV exports, and multi-sheet `.xlsx` ledgers daily — and want keyboard-first speed without uploading sensitive numbers to a cloud drive or waiting for a heavy desktop suite.
- **The Problem:** Cloud spreadsheets require accounts and send confidential data to third-party servers. Heavy desktop suites take seconds to launch for a quick CSV or budget check. Meanwhile, quick browser table scripts break on real Excel formulas (`=SUM`, `=IF`, cross-sheet references) and corrupt `.xlsx` round-trips.
- **Why Faster & Offline-Private:** Everything runs 100% in your browser memory — zero backend, zero network requests after initial load, and incremental recalculation via HyperFormula's dependency graph.

---

## Benchmark & Substitution Comparison

| Capability | **OpenGrid (v0.3)** | **Microsoft Excel** | **LibreOffice Calc** | **Univer** | **Google Sheets** |
| :--- | :--- | :--- | :--- | :--- | :--- |
| **Offline & Local-First Privacy** | 100% browser-local, zero upload | Desktop offline / Cloud default | 100% local desktop | Self-hosted / SDK | Cloud-required (offline extension) |
| **Formula Engine** | HyperFormula 3.5 (400+ functions, DAG) | Native Excel (500+ functions) | Native Calc (500+ functions) | Univer Formula Engine | Google Cloud Engine |
| **ODS, XLSX & CSV Fidelity** | Multi-sheet `.ods` + `.xlsx` + `.csv` round-trip | Native `.xlsx` | `.ods` native, `.xlsx` import/export | Plugin-based `.xlsx` | Cloud import/export |
| **Footprint & Cold Start** | Single-page browser app, fast local load | Heavy desktop / M365 suite | Heavy desktop suite (~300+ MB) | Enterprise SDK | Browser tab + Google Auth |
| **License & Clean-Room Status** | MIT (`LICENSE`), HyperFormula `gpl-v3`, SheetJS `Apache-2.0` | Proprietary | MPL-2.0 | Apache-2.0 (core) / Commercial | Proprietary |

> **15-Minute Prompt Check:** A trivial 15-minute LLM prompt yields a `<table contenteditable>` with `eval()`, no dependency graph, no cross-sheet references, no `.xlsx` formula preservation, no TSV clipboard, and no undo stack. OpenGrid pairs clean-room keyboard UX with HyperFormula's full calculation DAG and SheetJS binary I/O.

---

## Core Capabilities

- **423 Excel-Compatible Formulas:** Real-time dependency graph evaluation (`SUM`, `PMT`, `NPV`, `IRR`, `XIRR`, `XNPV`, `XLOOKUP`, `SUMIFS`, `AVERAGE`, `IF`, cross-sheet references like `=Summary!B2`, and `#DIV/0!` / `#REF!` / `#NAME?` error propagation) with searchable access to all engine functions in the `fx` guide (including Finance, Engineering, and Database categories) and the `?` Help Center.
- **Clean Start & 1-Click Showcase Gallery:** Opens directly to a clean, editable sheet; the top bar **Examples & Demos** dialog loads five interactive workbooks (Loan & Amortization with `NPV`/`IRR`/`XIRR`, Quarterly Budget, Revenue KPIs, Product Catalog, Project Schedule) in one click.
- **ODS, XLSX & CSV Interoperability:** Local in-browser import and export for `.ods` (OpenOffice / LibreOffice Calc), `.xlsx` (multi-sheet, every formula with its result, cell styles, number formats, column widths and row heights), and `.csv` — zero server upload. Delimited text files such as `.tsv` or `.txt` open as a table too, on a sheet named after the file.
- **Reload-Safe Opt-In Session:** When local saving is enabled, the workbook is saved in the browser after every change and comes back on the next start, cursor included. If a saved copy cannot be read, a clean blank workbook opens with a notice and the stored data is kept until you change something.
- **Command Palette (`Ctrl+K`):** Import, export, new sheet, find and replace, fill, freeze, filter, conditional formatting, chart, sort and help in one keyboard-driven list.
- **Help Center, Manual & Walkthroughs:** The `?` button (or `F1` / `Ctrl+/`) opens a help center with four pages — shortcuts, formulas to try, walkthroughs, and a glossary with questions — and one search across all of them. The address `?help=1` opens it directly; `#shortcuts`, `#formulas`, `#videos` or `#glossary` after it choose the page. Six silent walkthroughs show the app at work and carry captions in German and English. The same texts stand as a manual beside the app, as pages without a script and without a single request to another site: [hilfe.html](https://opengrid.ralle1976.cloud/hilfe.html) in German, [help.html](https://opengrid.ralle1976.cloud/help.html) in English.
- **Data Organization — Sort:** The toolbar's `A→Z` / `Z→A` buttons sort the rows around the cursor in one step: the selection, the filtered table, or the block of filled cells the cursor stands in — a title row, the row of headers and a total row stay where they are. A sort dialog sorts any range by up to three columns, with or without a header row — from top to bottom, or **from left to right**, where the columns take the order of rows; it tells the upper case from the lower case where `Case sensitive` is ticked, and it sorts by a **custom list**: the months and the days of the week in the language of the interface, or a list you make in the dialog (kept in your browser only while Keep local copy is on; without it a list lasts as long as the page is open). The dialog opens with `Ctrl+Alt+S`, from the menu of a cell and from the list of a filtered column, which sorts by that column as well. A row travels whole — its values, its formulas (a formula keeps reading its own row) and its look — an already sorted range is not rewritten, a sort that would tear something is refused before anything is written, and one `Ctrl+Z` takes it back. A filtered table sorts as a whole or not at all — from left to right it is not sorted at all, because whole columns would move under the hidden rows — and the message after a sort says when carried formulas now read other rows than before. Rows and columns are inserted above or left of the selection and deleted with it; formulas are rewritten around the change and formats move with their cells.
- **Auto-Fill Handle:** Drag the selection's bottom-right handle in any of the four directions with a live preview — a linear series continues its step (`10, 20` → `30, 40, 50`), `Item 08` counts up to `Item 09` and `Item 10`, anything else cycles, and formulas shift their references (`=B2*2` → `=B3*2`) while `$`-pinned parts stay. `Ctrl+D` / `Ctrl+R` fill the selection from its top row / left column, and a double click on the handle fills down to the neighbouring column's extent.
- **Freeze Panes, Column Auto-Fit & Row Height:** Freeze the first row, the first column or everything above and left of the active cell from the toolbar or the palette — the band stays pinned while the sheet scrolls and survives a reload, an `.xlsx` export and an `.ods` export (in `.ods` the band travels in `settings.xml` and returns with an imported `.ods` file; `.xlsx` freeze panes are written on export, not yet read back on import). A double click on a column's resize handle fits the column to its widest content. A row is sized the same way from its own head: drag the handle on its lower edge to the height it should take, or double-click it to fit the row to its content — a wrapped cell counts the lines its text needs. One drag is one step of the undo history, and the height survives a reload and both file formats.
- **Cell Colour & Wrap:** Font colour and cell fill from a toolbar palette (each with a reset swatch) plus a wrap-text toggle — a wrapped cell grows its row. Colours and the wrap switch survive an `.ods` and an `.xlsx` round trip, and an imported `.xlsx` brings a cell's font, fill, edges, alignment and wrap into the grid.
- **Cell Borders:** Three toolbar buttons draw every edge of the selection's cells, the outer box around the selection, or none of them; bordered neighbours share one line, and the borders survive an `.ods` and an `.xlsx` round trip.
- **Merged Cells:** The merge button joins the selection into one block whose top-left cell keeps the content — covered cells are emptied, a click on a merged block splits it again, row and column edits move the blocks along like Excel, and the blocks survive an `.ods` and an `.xlsx` round trip.
- **Hide Rows & Columns:** The menu of a row head and of a column head takes rows and columns out of view and brings them back; the head beside a hidden run carries a marker that returns it, and the cursor steps over what is hidden. `Ctrl+Alt+H` / `Ctrl+Alt+J` hide the rows / the columns of the selection and `Ctrl+Alt+Shift+H` / `Ctrl+Alt+Shift+J` show the hidden ones the selection touches — the palette reaches the same commands, and `Show Every Row Hidden by Hand` / `Show Every Column Hidden by Hand` bring everything back. A chord that finds nothing hidden beside the selection says so instead of changing the sheet.
- **Auto-Filter:** `Ctrl+Shift+L` or the toolbar's Filter button puts a filter on a table. A button in the head row of every column opens the list of that column's values, each with a box — untick a value and the rows that carry it leave the grid, and the status bar says how many rows are still shown. The hidden rows stay out of the way of `Delete`, copy, cut, the search and `Replace All`. The filter and the values that pass survive a reload, an `.xlsx` export and an `.ods` export, so a file written here and opened again shows the same table and the same rows.
- **Conditional Formatting:** The toolbar's Conditional button opens a rule builder that colours the cells matching a condition — the cell's value (greater than, less than, at least, at most, is, is not) or the text it contains — with a fill, a font colour or bold. The rules of the sheet are listed and can be taken away again, and they survive a reload and both file formats.
- **Keyboard-First Grid:** Arrow/Tab/Enter/Home/End/PageUp/PageDown navigation, `Shift+Arrow` and drag range selection, inline editing (`F2` or double-click), `Ctrl+C`/`X`/`V` TSV clipboard — a cut waits for its paste under a dashed outline and moves its cells when it lands, taking nothing but its own cells, and the formulas around it follow the cells that left, the way a spreadsheet rewrites the sheet around a move — a cut lands on a single cell or on a block of its own size, and a larger selection is refused with the cut standing — and it ends when a sort or a replacement changes the cells under it, so that the next paste is a copy — and Undo/Redo (`Ctrl+Z`/`Ctrl+Y`). `Ctrl` with an arrow key jumps to the far end of the block of data the cursor stands in — and to the next cell that holds something where that block ends — and `Ctrl+A` takes the whole sheet. The keys keep working straight after a click on the toolbar or a sheet tab, and after a choice in one of the toolbar's lists.
- **Paste Special (`Ctrl+Alt+V`):** A copy inside the grid keeps the formulas and the look of the cells, and the paste special asks what of it is written into the sheet: everything, **the values only** (what the formulas have come to, and not the formulas) or **the formatting only** (the look of the source, while the content of the target stays where it is). A fourth choice **mirrors** the copy, so that a row becomes a column and a column becomes a row — the formulas travel with it, a reference into the copied block names the mirrored counterpart of the cell it named, and a reference out of the block keeps its distance to the formula. A paste special moves a cut the same way: the chosen aspects land, the source is left empty and plain, and no cut stands after it. The whole paste is one step of the undo history.
- **Number Formats & Currency:** Bold, italic, underline, strikethrough, vertical alignment (`top`/`middle`/`bottom`), colours, fills and wrap, plus the number formats `general`, `number`, `currency`, `percent`, `date`, `datetime`, `time`, `scientific` (`1.23E+03`) and `accounting` via Home **More Formats…**. A cell formatted as a time takes `14:30` and shows it the way the language of the interface writes it. The currency follows that language — the euro in German, the dollar in English — on the screen and in the file: a German sheet is written in euros, an English one in dollars, and both come back as a currency and not as a plain number.
- **Excel Pro Tools (Wave G4):** Data Validation rules (`List` with in-cell dropdown arrow & `Alt+Down`, whole/decimal/date/text length, input prompts, `stop`/`warning`/`info` commit alerts), Cell Comments (`Shift+F2`, corner indicator, preview popover, comments drawer), Hyperlinks (`Ctrl+Shift+K`, safe web/mail links and internal `#Sheet!A1` jumps), Remove Duplicates, Text to Columns (live delimiter preview), Goal Seek solver, Sheet Protection (per-cell `locked` control & protection badges), and viewport row virtualization (`useVirtualGrid`) for smooth 2,000+ row sheets.
- **Find & Replace (`Ctrl+F` / `Ctrl+H`):** Case-sensitive toggle, match counter, step navigation, single replace, and replace-all in the active sheet.
- **Interactive Charts & Selection Summary (`Ctrl+Shift+C`):** Side rail with eleven SVG chart kinds (bar, stacked bar, line, combo, pie, doughnut, area, stacked area, radar, scatter, bubble), interactive hover/click data-point inspection readout, customizable title/axes/legend/data labels/gridlines/series colours, PNG export, `.xlsx`/`.ods` persistence (`og:chart`), and live `Count`, `Sum`, `Avg`, `Min`, `Max` telemetry (`tabular-nums`).
- **Pivot Tables (Wave 2 Pro):** Single-source pivot builder (`Insert → Pivot Table`) supporting multiple row fields, column fields, and multiple value aggregations (`SUM`, `COUNT`, `AVERAGE`, `MIN`, `MAX`) on the same or different columns, row and column totals, per-pivot numeric/currency/percent formatting (`Auto`, `Integer`, `Decimal 0.00`, `EUR €`, `USD $`, `Percent`), 1-click **Refresh pivot** (from the active pivot bar, sheet-tabs strip, Insert ribbon, or dialog) with full Undo/Redo, and `.xlsx`/`.ods` round-trip persistence via OpenGrid's `og:pivot` extension namespace.
- **Build Version Badge:** The status bar permanently shows the running build as `v<version> · <git sha>` with the build date on hover — baked in at build time, so it never makes a network request.
- **Editorial Ledger Craft:** Crisp `1px` hairlines, forest-emerald (`#1b5e3f`) focus accent, and tabular typography (see [DESIGN.md](DESIGN.md)).

---

## Formulas in German and English

Formulas speak German and English: `=SUMME(...)`, `=WENN(...)`, `=SVERWEIS(...)` and `=MITTELWERT(...)` are the same functions as `=SUM(...)`, `=IF(...)`, `=VLOOKUP(...)` and `=AVERAGE(...)` — the full name table comes from HyperFormula's `deDE` catalog, not a hand-picked few. Input is canonicalized on entry (semicolons become commas, German names become English names, `WAHR`/`FALSCH` become `TRUE()`/`FALSE()`, the form the engine resolves), the workbook stores the canonical English spelling, the UI displays it in the chosen language, and exports (`.xlsx`/`.ods`) carry canonical English names per OpenXML.

While you type, the formula bar completes in the interface language across all 423 HyperFormula functions: type `=summe` or `=rmz` in German and a dropdown offers the localized signature; the `fx` button opens the function guide grouped by category (including Finance), where every function carries a description and a one-click example that lands in the active cell, and the `?` Help Center offers quick-try formulas alongside direct Wiki links.

The `DE | EN` switch sits in the top bar, and the choice persists across sessions (localStorage `opengrid:locale`). A build can pre-select the language and wire footer links through `.env` (see [.env.example](.env.example)):

| Variable | Meaning |
| :--- | :--- |
| `VITE_DEFAULT_LOCALE` | `auto` (follow the browser language), `de` or `en` — forces the locale for every user of this build |
| `VITE_LEGAL_IMPRINT_URL` | Imprint (Impressum) page; the footer link appears only when set |
| `VITE_LEGAL_PRIVACY_URL` | Privacy (Datenschutz) page; the footer link appears only when set |
| `VITE_HUB_URL` | Suite Hub; the footer link appears only when set |

---

## Limits & Data Safety

Every file OpenGrid opens is treated as untrusted, and no import ever trades the open workbook for a broken one.

| What | Limit |
| :--- | :--- |
| Rows / columns / cells per sheet | 10,000 / 256 / 100,000 |
| Sheets per workbook | 100 |
| Size of an imported file | 16 MiB |
| Uncompressed size an archive may declare | 64 MiB |

- **A refused import changes nothing.** Empty, damaged or oversized files are refused with a plain message that ends with "The open workbook was not changed."; the workbook, its values and its undo history stay as they are.
- **Sheets grow with their data.** Pasting 200 lines into a fresh sheet keeps all 200 lines.
- **An export carries every result.** A formula leaves the workbook together with what it evaluates to, so a spreadsheet that does not recalculate on load still has the value.
- **CSV export cannot inject formulas.** Text that starts with `=`, `+`, `-`, `@`, tab or carriage return is exported with a leading apostrophe, so no other spreadsheet runs it as a formula.
- **Sheet names always fit the format.** The characters `\ / ? * [ ] :` and names longer than 31 characters are refused on rename and cleaned up on import and export.
- **Not supported:** encrypted workbooks, and the legacy text formats SYLK, DIF, RTF and SocialCalc — export those as CSV first.
- **Excel 5.0 and 95 workbooks lose characters beyond Latin-1.** `€`, typographic quotes and non-Latin scripts come out wrong in such a file; save it as `.xlsx` before importing it.

The threat model and the remaining risks are in [SECURITY.md](SECURITY.md).

---

## Quick Start

```bash
npm install    # fetches xlsx from the vendor's registry cdn.sheetjs.com
npm run dev
```

## Verification & Quality Gates

```bash
git config core.hooksPath .githooks # arm the hooks once per clone: the zero-leak guard before each commit, the DCO check on commit and push
npm test        # Vitest unit & workbench UI tests
npm run build   # TypeScript strict check + Vite production bundle
npm run proof   # Playwright desktop + mobile screenshots, .xlsx/.ods roundtrip, refused import, CSV guard, filter, rules, every way of a sort, and the cut that waits and moves
npm run veto    # Buyer veto: seventeen objections in a real browser, against the production build (after npm run build)
npm run hygiene # Zero-leak guard over the worktree, the published history, HEAD and the refs being pushed; it tests its own rules first
npm run dco     # DCO sign-off: every commit on a remote, on HEAD and on the refs being pushed carries a Signed-off-by trailer; merge commits are left out
npm run docs:check-drift # The app, the manual, the wiki and the walkthroughs say the same; it fails when a page shows what the app no longer does
npm run docs:check-wiki  # The published wiki says what origin/main says; after a merge that changed a page: npm run docs:publish-wiki
```

The help centre, the manual pages beside the app (`hilfe.html` / `help.html`), the wiki and the walkthroughs are built from the sources of the app. `npm run docs:build` writes them, `npm run docs:check-drift` holds them to the app: every walkthrough, every feature of the waves G2 to G4, every wiki page, every link of the manual and every file the manual loads. The pages of `docs/wiki` are the wiki: `npm run docs:publish-wiki` moves them into the GitHub wiki in a signed commit, and `npm run docs:check-wiki` fails while the published wiki says something else than `origin/main`.

## Documentation & Clean-Room Artifacts

- [docs/SPEC_WALL.md](docs/SPEC_WALL.md) — Clean-room functional specification and non-goals
- [docs/ACCEPTANCE_TESTS.md](docs/ACCEPTANCE_TESTS.md) — Deterministic black-box acceptance criteria
- [SECURITY.md](SECURITY.md) — Threat model, import hardening, and known limits
- [DESIGN.md](DESIGN.md) — Visual tokens, typography, and layout contract
- [docs/RELEASE_CHECKLIST.md](docs/RELEASE_CHECKLIST.md) — Verification gates and release steps
- [THIRD_PARTY_NOTICES.md](THIRD_PARTY_NOTICES.md) — Bundled packages with versions and licences
- [docs/mockups/mockup-workbench.html](docs/mockups/mockup-workbench.html) — Plain semantic HTML product wireframes

## Licence

OpenGrid source files in this repository are MIT-licensed ([LICENSE](LICENSE)). The built browser bundle includes [HyperFormula](https://hyperformula.handsontable.com/) (`GPL-3.0-only`) and [SheetJS](https://sheetjs.com/) (`Apache-2.0`); see [THIRD_PARTY_NOTICES.md](THIRD_PARTY_NOTICES.md) for full details.
