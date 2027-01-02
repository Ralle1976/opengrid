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

## The Live Demo

[opengrid.ralle1976.cloud](https://opengrid.ralle1976.cloud/) serves the current `main` as static files. The response headers, read from the live target on 2027-01-02:

| Header | Value |
| :--- | :--- |
| `Content-Security-Policy` | `default-src 'self'; script-src 'self'; worker-src 'self' blob:; style-src 'self' 'unsafe-inline'; img-src 'self' data: blob:; font-src 'self' data:; connect-src 'self' blob: data:; media-src 'self'; object-src 'none'; base-uri 'self'; frame-ancestors 'none';` |
| `Strict-Transport-Security` | `max-age=31536000; includeSubDomains` |
| `X-Frame-Options` | `DENY` |
| `X-Content-Type-Options` | `nosniff` |
| `Referrer-Policy` | `no-referrer` |
| `Permissions-Policy` | `camera=(), microphone=(), geolocation=()` |

The policy is sent by the web server, and `index.html` carries the same policy in a `<meta>` element, so a page served elsewhere does not start without one. `frame-ancestors` stands in the server header alone: a `<meta>` element cannot hold it, and a browser complains about one that tries. The widths the app uses: inline style attributes (the grid, like most React pages, writes them directly on the elements) need `style-src 'unsafe-inline'`, and the favicon in `index.html` is a `data:` URL, so `img-src` takes `data:` and `blob:`. The `build-meta.json` beside the page names the commit the bundle was built from; the status bar shows the same badge.

The transport of the live target terminates at nginx: the plain port answers with a redirect to the encrypted one, and the encrypted port carries the header of the strict transport. `deploy/nginx.conf` says the same thing — it serves the app on the encrypted port with TLS 1.2 and TLS 1.3, sends the plain port to the encrypted one, and sends the header of the strict transport — and adds two things the live target does not have yet: a dotfile of the docroot is refused with a 404, and a file of the site that is not there is answered with a 404 and not with the page of the app in a 200. The policy of the template is stricter than the one of the live target in two places: `connect-src 'self'` without `blob:` and `data:`, and `form-action 'none'`. The app makes no network call of its own (AT-14), so the two widths are not needed; the template keeps the narrower ones.

Two things have to be true before nginx starts with the template: the certificate of the host has to exist at the path the template names, or nginx refuses to start and takes every other site of the machine down with it; and the default site of the distribution (`/etc/nginx/sites-enabled/default`) has to be disabled, or it answers first and neither the redirect nor the certificate comes into play. The challenge of the certificate authority stays on the plain port, or the renewal of the certificate fails and the certificate expires.

Storage on the demo follows the privacy gate below: with the "Keep local copy" switch off — its state at every start — nothing of a workbook is written to the browser's storage, and the "Delete all" button removes the open workbook and everything the browser keeps of it. Custom sort lists count as workbook content, since they can be taken from the cells of a sheet: they are written only while the switch is on, removed when it is turned off, and discarded at a start that finds it off. A list made with the switch off lives only in the memory of the page, for as long as the page is open; turning the switch off or pressing "Delete all" takes it as well.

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
- Custom sort lists (`opengrid:sortLists`) can be taken from the cells of a sheet, so they are treated as content and not as a setting: written only while "Keep local copy" is on, removed by `discardStoredWorkbookCopy()` when the switch goes off, and removed at a start that finds the switch off (`App.privacy.test.tsx` and `scripts/privacy-proof.mjs` hold no content key of the workbench to that allowlist). A list made while the switch is off, or that the storage refused, is held in the memory of the page alone — `readOwnLists()` offers it for as long as the page is open — and is dropped by `discardOwnLists()`, which `wipeAllSuiteLocalState()` calls as well, so "Delete all" takes it with the workbook (`SortDialog.test.tsx`, `App.privacy.test.tsx` and `scripts/privacy-proof.mjs` open the dialog again).
- Saved snapshots preserve explicit text-literal cells (`textCells`), and `fillWorkbook` screens cell formulas through `inspectFormula` on restore so C2-neutralized formulas and literal `'=...'` text cannot re-arm across browser reloads.

### Dependencies

- The bundle is built from nine packages, listed with their licences in [THIRD_PARTY_NOTICES.md](THIRD_PARTY_NOTICES.md). A test compares that list with the lockfile, so a version bump that leaves it behind fails the suite.
- Files are parsed by `xlsx` 0.20.3 (since 2026-12-05; 0.18.5 before). Its changelog names the fix for a prototype pollution in its parsing functions (CVE-2023-30533) and for regular expressions a crafted file could make slow (CVE-2024-22363). Both `npm audit --omit=dev` (production bundle) and `npm audit --audit-level=low` (including `devDependencies`) report 0 known vulnerabilities, and CI runs both of them on every push: an advisory in the bundle stops the build, and an advisory in the toolchain stops it as well.
- The dependency tree is watched by a machine and not by a person: `.github/dependabot.yml` watches the packages of the registry and the actions of the workflows, and opens a change for every version that is newer.
- The spreadsheet library is not on the npm registry in the version OpenGrid uses: the registry still carries the old release with the advisories above in it, so the lockfile points at a tarball on the host of the vendor (`cdn.sheetjs.com`). A package that is not on the registry is seen by neither Dependabot nor `npm audit`, so `scripts/sheetjs-version-check.mjs` reads the version out of the tarball of the latest release of the vendor and names the release that is newer; a workflow runs it once a week. The host of the vendor is a dependency of the build as well: if it does not answer, `npm ci` fails and every build fails with it.

## Known Limitations

- **The grid is not virtualised.** Sheets up to the limits import and calculate; rendering a sheet with tens of thousands of cells is slow. Virtualisation is a non-goal for now ([docs/SPEC_WALL.md](docs/SPEC_WALL.md)).
- **The archive check trusts the directory.** The 64 MiB bound is computed from the sizes an archive declares about itself. It is a pre-check, not a measurement, and archives without a plain ZIP32 directory are not pre-checked.
- **HTML imports are bounded by their tags.** Markup just below the limits still costs as much to parse as the 16 MiB file cap allows.
- **A false refusal is possible.** A CSV whose header starts with `ID;P…` and whose first column holds only SYLK record names is taken for a SYLK file. Renaming the header makes it importable.
- **Structure has no undo.** Adding, renaming and deleting sheets and loading a workbook cannot be undone, by design.
- **Excel 5.0 and 95 workbooks lose characters beyond Latin-1.** Such a file keeps its strings in its code page, and the code page tables of the parsing library are not loaded. `€`, typographic quotes and dashes and every non-Latin script come out wrong; Latin-1 text, numbers and formulas are kept. Loading the tables is not the fix it looks like: measured with 0.20.3, they make the library read the UTF-16 text of an ordinary Excel 97-2003 file byte by byte (`src/engine/io/legacyExcel.test.ts` keeps that case). Open and re-save such a file in a current spreadsheet program first.
- **Encrypted workbooks are not supported.** The import says so instead of failing.
- **Saving is best-effort and silent.** If the browser's storage is blocked or full, the session is not saved and the app does not say so. Export the workbook to keep it.
- **XLSX export carries values, formulas, cell styles, number formats and column widths.** The styles part of the package is written by hand, because the spreadsheet library writes the number format alone; a file that resists the rewrite keeps the bytes the library wrote, so a workbook with more styles than Excel can hold is exported without its look.
