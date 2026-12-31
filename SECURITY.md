# Security Policy

## Reporting a Vulnerability

Please report security issues privately via GitHub Security Advisories for `Ralle1976` instead of opening a public issue.

Include:
- Affected component and version/commit
- Minimal reproduction steps
- Impact assessment

We will acknowledge receipt and coordinate a fix before public disclosure.

## Threat Model

OpenGrid is a static single-page app: once it has loaded it makes no network calls and sends nothing anywhere (AT-14). There is no server, no account and no remote code execution path. What it does handle is untrusted input:

- **Files the user opens** — `.ods`, `.xlsx`, `.xls`, `.csv` and other delimited text. They may be damaged, enormous or crafted.
- **Text the user pastes** into the grid.
- **The stored session** — the browser's own storage, read back at start. It can be truncated or come from an older version.
- **Files OpenGrid writes** — a CSV that another spreadsheet opens. Text in it must not run as a formula there.

The risks are denial of service in the tab (a hang, exhausted memory), losing the open workbook, and formula injection through exported files.

### Accounts, roles and request limits

There is no login and no role, because there is nothing a login could protect: the page has no server, keeps no account and receives nothing from a user to verify. A sign-in the page drew for itself would open with the developer tools of any browser, and a role would divide one user. An audit that looks for an authentication system, a role model or tenant isolation in OpenGrid (issues #112 and #114) finds them missing by design. `authSurface.test.ts` keeps it that way: no source under `src/` names a credential, a token or a login in a storage key, a form field or a request header, none opens a connection with `EventSource`, `sendBeacon` or a cookie, and the policy of the page and of the deploy lets `connect-src` name `'self'` alone.

What stands in their place:

- **Who may open a workbook** is decided by the device and the browser profile, as it is for a file in any desktop program: the login of the operating system, and — when "Keep local copy" is on — the browser profile that holds the stored copy. On a shared device that is the only boundary, and Delete all is the way to take a workbook off it.
- **What may change in a locked sheet** is decided by sheet protection, which guards against accidental changes and is not a lock against a person at the device (see "Sheet protection").
- **How often the page may be asked for** is decided by the web server: `deploy/nginx.conf` counts the requests of one address and answers a flood with `429` (see "The Live Demo").

## The Live Demo

[opengrid.ralle1976.cloud](https://opengrid.ralle1976.cloud/) serves the current `main` as static files. The response headers, read from the live target on 2026-12-10:

| Header | Value |
| :--- | :--- |
| `Content-Security-Policy` | `default-src 'self'; script-src 'self'; worker-src 'self' blob:; style-src 'self' 'unsafe-inline'; img-src 'self' data: blob:; font-src 'self' data:; connect-src 'self' blob: data:; object-src 'none'; base-uri 'self'; frame-ancestors 'none'` |
| `Strict-Transport-Security` | `max-age=31536000; includeSubDomains` |
| `X-Frame-Options` | `DENY` |
| `X-Content-Type-Options` | `nosniff` |
| `Referrer-Policy` | `no-referrer` |
| `Permissions-Policy` | `camera=(), microphone=(), geolocation=()` |

The policy is sent by the web server, and `index.html` carries the same policy in a `<meta>` element, so a page served elsewhere does not start without one. `frame-ancestors` stands in the server header alone: a `<meta>` element cannot hold it, and a browser complains about one that tries. The widths the app uses: inline style attributes (the grid, like most React pages, writes them directly on the elements) need `style-src 'unsafe-inline'`, and the favicon in `index.html` is a `data:` URL, so `img-src` takes `data:` and `blob:`. The `build-meta.json` beside the page names the commit the bundle was built from; the status bar shows the same badge.

Storage on the demo follows the privacy gate below: with the "Keep local copy" switch off — its state at every start — nothing of a workbook is written to the browser's storage, and the "Delete all" button removes the open workbook and everything the browser keeps of it.

The template the demo is served from, `deploy/nginx.conf`, also limits the requests: ten a second from one address, forty at once, and `429` for what comes faster. A page load with its chunks, and a video that seeks through its file, stay under it. The limit is read from the template, not from the live target; it names no header, so the table above does not change.

## Hardening

### Import

- Size is bounded before anything is parsed: 16 MiB per file. An archive whose directory declares more than 64 MiB of uncompressed data is refused before it is inflated.
- Sheet limits apply to imports, pastes and single edits alike: 10,000 rows, 256 columns and 100,000 cells per sheet, 100 sheets per workbook. Only real cells count, so a declared range of `A1:XFD1048576` with a handful of cells is not expanded (K1).
- Files are read by their bytes, not by their names. Empty files, binary data, archives that hold no workbook, encrypted workbooks and broken containers are refused with a plain message (K2).
- The parsing library's SYLK, DIF, RTF and SocialCalc readers trust the coordinates in a file and are never used; such files are refused before they are parsed. HTML tables are bounded by their row and cell tags first.
- Delimited text is measured by walking it once, so a line with millions of fields is refused without parsing it.

### Rollback

- Every refused import ends with "The open workbook was not changed." — nothing is replaced, cleared or pushed onto the undo stack.
- Loading is transactional: the new workbook is built and validated completely, and only then replaces the open one (K3).
- A stored session is validated field by field before it is opened. If it cannot be read, the sample workbook opens with a notice and the stored data is kept until the user changes the workbook.
- Sheets grow with their data, so a pasted block or a cell below the default grid is never cut off silently (K5). Anything beyond the limits is refused before anything is written.

### Export

- CSV export neutralises formula injection: any formatted cell display starting with `=`, `+`, `@`, tab, carriage return or newline — also after leading spaces, including numeric cells with custom number formats — is written with a leading apostrophe. Leading `-` is likewise neutralised unless the underlying value is a number formatted as a strictly safe negative number, currency, percentage or scientific value (K6).
- Sheet names are validated on rename and made valid and unique, 31 characters at most, on import and export, so no format's writer receives a name it cannot store, and XML-significant characters in sheet addresses are escaped in exported packages (K7, K8).
- ODS export declares every column once with a style that is defined, and decodes XML entities exactly once (K9, K10, M1).
- Data validation formulas (list sources and bounds), cell formulas, defined names and conditional formatting rules are screened by the C2 formula safety guard on import, session restore and export; ODS repeat counts are bounded against `MAX_ROWS`, `MAX_COLUMNS` and `MAX_CELLS`.

### Session data

- The workbook is stored only in the browser's own storage, and only after the first change. Nothing is written before the user changes something, so a stored workbook that cannot be opened is not overwritten by merely looking at the sample one.
- Saved snapshots preserve explicit text-literal cells (`textCells`), and `fillWorkbook` screens cell formulas through `inspectFormula` on restore so C2-neutralized formulas and literal `'=...'` text cannot re-arm across browser reloads.

### Sheet protection

A locked sheet keeps what its cells hold and where they stand. Every path that would write a value, move a line or take the sheet away is refused before anything is written, each with the same message:

- a typed value, a paste, a fill, a clear, a merge, and the insertion or deletion of rows and columns — the cases the lock has always refused;
- a pivot refresh, which would overwrite the sheet whole; the deletion of the sheet; and the split of a merged block (`src/engine/protectionBypass.test.ts`, and the workflow of `securityWorkflow.lock.e2e.test.ts`);
- a paste that lands on a locked sheet — a paste of the look alone included — keeps the lock of every cell it lands on, so a copy from an unlocked sheet does not open locked cells as a side effect, and a copy without an open cell does not close an open one.

The lock of a cell changes through Format Cells alone, a step the user takes on purpose. The protection has no password and is not an access-control boundary: whoever sits at the device can take it off with one click, and the format of a cell can be opened while the sheet is locked (see "Known Limitations").

### Work in the tab

- The undo history keeps the last 100 steps (`MAX_UNDO_STEPS`, the number of the reference spreadsheet) and lets the oldest go, so a long session of rapid edits does not grow without end (`src/engine/history.test.ts`).
- Size is bounded before work begins: 16 MiB per file, 64 MiB inflated, 10,000 rows, 256 columns, 100,000 cells and 100 sheets. A pivot and a goal seek stop at their own size and iteration limits.
- The app throttles nothing a user does on purpose: a limit on a person's own keystrokes, in their own browser, would protect nothing and only get in the way. The request limit belongs to the web server (see "The Live Demo").

### Dependencies

- The bundle is built from nine packages, listed with their licences in [THIRD_PARTY_NOTICES.md](THIRD_PARTY_NOTICES.md). A test compares that list with the lockfile, so a version bump that leaves it behind fails the suite.
- Files are parsed by `xlsx` 0.20.3 (since 2026-12-05; 0.18.5 before). Its changelog names the fix for a prototype pollution in its parsing functions (CVE-2023-30533) and for regular expressions a crafted file could make slow (CVE-2024-22363). Both `npm audit --omit=dev` (production bundle) and `npm audit --audit-level=low` (including `devDependencies`) report 0 known vulnerabilities.

## Known Limitations

- **The grid is not virtualised.** Sheets up to the limits import and calculate; rendering a sheet with tens of thousands of cells is slow. Virtualisation is a non-goal for now ([docs/SPEC_WALL.md](docs/SPEC_WALL.md)).
- **The archive check trusts the directory.** The 64 MiB bound is computed from the sizes an archive declares about itself. It is a pre-check, not a measurement, and archives without a plain ZIP32 directory are not pre-checked.
- **HTML imports are bounded by their tags.** Markup just below the limits still costs as much to parse as the 16 MiB file cap allows.
- **A false refusal is possible.** A CSV whose header starts with `ID;P…` and whose first column holds only SYLK record names is taken for a SYLK file. Renaming the header makes it importable.
- **Structure has no undo.** Adding, renaming and deleting sheets and loading a workbook cannot be undone, by design.
- **Excel 5.0 and 95 workbooks lose characters beyond Latin-1.** Such a file keeps its strings in its code page, and the code page tables of the parsing library are not loaded. `€`, typographic quotes and dashes and every non-Latin script come out wrong; Latin-1 text, numbers and formulas are kept. Loading the tables is not the fix it looks like: measured with 0.20.3, they make the library read the UTF-16 text of an ordinary Excel 97-2003 file byte by byte (`src/engine/io/legacyExcel.test.ts` keeps that case). Open and re-save such a file in a current spreadsheet program first.
- **Encrypted workbooks are not supported.** The import says so instead of failing.
- **Saving is best-effort and silent.** If the browser's storage is blocked or full, the session is not saved and the app does not say so. Export the workbook to keep it.
- **Sheet protection is a guard, not a lock.** It has no password, it stops an accidental change, and whoever sits at the device takes it off with one click or opens a cell through Format Cells. A workbook that must stay private relies on the device: the login of the operating system, a locked browser profile, and "Keep local copy" off on a shared device.
- **No account, by design.** Nothing is authenticated and no role is assigned, because the page has no server (see "Accounts, roles and request limits"). On a shared device, whoever opens the browser sees a workbook that "Keep local copy" stored.
- **The request limit is a template.** `deploy/nginx.conf` limits the requests of one address; the limit is held to the template by a test, not read from the live target.
- **The undo history keeps 100 steps.** A step older than that cannot be taken back; export the workbook to keep a state.
- **XLSX export carries values, formulas, cell styles, number formats and column widths.** The styles part of the package is written by hand, because the spreadsheet library writes the number format alone; a file that resists the rewrite keeps the bytes the library wrote, so a workbook with more styles than Excel can hold is exported without its look.
