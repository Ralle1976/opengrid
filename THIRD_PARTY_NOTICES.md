# Third-party notices

OpenGrid is a static bundle, and the bundle carries more than the code of this
repository. These are the packages it is built from: what
`npm ls --omit=dev --all` prints for the versions locked in `package-lock.json`.
The licence is the identifier each package declares in its own `package.json`;
its licence text ships with the package.

| Package | Version | Licence | What it is, and where it comes from |
| :--- | :--- | :--- | :--- |
| `react` | 19.3.1 | MIT | Builds the user interface; a direct dependency |
| `react-dom` | 19.3.1 | MIT | Renders the interface into the page; a direct dependency |
| `scheduler` | 0.28.0 | MIT | React's cooperative scheduler; via `react-dom` |
| `hyperformula` | 3.5.0 | GPL-3.0-only | The formula engine: parsing, dependency graph and calculation; a direct dependency |
| `csstype` | 3.2.4 | MIT | CSS type definitions; via `@types/react` |
| `@types/react` | 19.3.3 | MIT | TypeScript types for React; via `@testing-library/react` and `lucide-react` |
| `chevrotain` | 6.5.0 | Apache-2.0 | The parser toolkit HyperFormula is built on; via `hyperformula` |
| `regexp-to-ast` | 0.4.0 | MIT | Parses a regular expression into a syntax tree; via `chevrotain` |
| `tiny-emitter` | 2.1.0 | MIT | An event emitter; via `hyperformula` |
| `xlsx` | 0.20.3 | Apache-2.0 | SheetJS, the reader and writer of spreadsheet files; a direct dependency |
| `lucide-react` | 1.97.0 | ISC | The icons; a direct dependency |

Until 2026-12-05 the bundle was built from `xlsx` 0.18.5 and the eight packages
it listed: the compound-file reader `cfb`, the number format code `ssf` with
`frac`, the checksums `adler-32` and `crc-32`, the code pages `codepage`, and
`wmf` and `word`. Version 0.20.3 lists no package of its own and carries the
compound-file reader, the number format code and a CRC-32 checksum inside its
own files. It is installed as a tarball from the vendor's registry
`cdn.sheetjs.com`, not from the public npm registry, so installing the
dependencies needs to reach that host.

The packages under `devDependencies` are not in the bundle. They build and test
it; nobody who opens OpenGrid receives them.

`LICENSE` covers the OpenGrid source code (MIT). The bundled web application includes HyperFormula (`GPL-3.0-only`) and SheetJS (`Apache-2.0`), so distributed bundles comply with the GPL-3.0 notice and source-availability obligations.

`src/core/thirdPartyNotices.test.ts` compares this table with
`package-lock.json` and with the installed packages, so a version bump that
leaves the table behind fails the test suite.
