# QA Batch 11 — #94 and #95

- **Base:** `main` @ `85f66e2` ("docs(qa): record post-change cross-audit for b5f17bf")
- **Scope:** #95 (C2 screening misses external workbook references behind a doubled quote or a blank) and the four follow-ups of #94 (silent text on reload, rules past the grid, ODS validation cap, self-closing `filterColumn`), with a cross-cutting sibling scan over the same causes.
- **Method:** every item reproduced first as a failing regression test on the base (Red), then fixed at its root (Green), then proven in a real browser against the production build, then documented.

## Red → Green

26 regression tests were added to existing test files and one new hook test file. The 20 that target behaviour the base already had were red there; the other six test the new notice function and its wiring, and the joining of an in-file repeated band, none of which existed before.

| Item | Red on the base | Green after |
| --- | --- | --- |
| #95 quoted sheet name ends at a doubled quote | `=[Book.xlsx]'Sheet''1'!A1`, `'Bob''s Data'`, `=[1]'A''B'!A1` → `{ safe: true }` | `external` at the bracket |
| #95 blank before `!` or `#` | `='[Book.xlsx]Sheet1' !A1`, `='http://evil/x.ods' #$Sheet1.A1`, `"[Book.xlsx]Sheet1" !A1` → `{ safe: true }` | `external` at the literal |
| #95 sibling: blank behind `]` or behind a quoted sheet | `=[1]'My Sheet' !A1`, `=[Data.xlsx] Sheet1!A1` → `{ safe: true }` | `external` at the bracket |
| #95 end to end | formula cells of an `.xlsx`/`.ods` and formulas typed into the grid went in and out as formulas | kept as text with `risk: 'external'`, no `<f>`/`table:formula` in the file |
| #94 reload notice | a typed `=HYPERLINK(...)` came back as text on reload, `view.keptCells` undefined, no notice | `keptCells` is 1, the start shows `restore.keptOne` (EN and DE), the copy read at once and the newer one in IndexedDB both |
| #94 rules past the grid | a rule at row 10000 was clamped to row 9999; a 1-row sheet grew to 10,000 rows | rule left out, sheet stays at 50 rows; a rule on the last row is kept and the sheet reaches it |
| #94 ODS validation cap | 15 whole-column rules wrote 6,666 row elements and stopped at row 6667 | 2 row elements (`table:number-rows-repeated`), every rule read back to row 10000 |
| #94 self-closing `filterColumn` | `<filterColumn colId="0" hiddenButton="1"/>` made column 1's filter land on column 0 | column 0 stays open, column 1 reads its values |

Safe neighbours stay safe: `='It''s'!A1`, `='Bob''s Data'!A1`, table columns, named ranges in brackets, a pipe inside a string.

## Cross-Cutting Sibling Scan (Gate S)

`subq-snap-latest` read the 201 non-test sources of `src/engine`, `src/engine/io` and `src/hooks` (≈ 299k tokens) and answered seven calibrated yes/no questions; every answer above 0.5 was verified by hand.

| Question | noul | Verified |
| --- | --- | --- |
| Another sanitizer clamps a rectangle's minimum into the sheet and derives its maximum from it | 0.95 | **Yes.** `sanitizeConditionalRules` and `sanitizeFilter` carry the same idiom as `sanitizeRules`; both now cut the rectangle to the sheet and leave out one that lies past it. `sanitizeCharts` is unchanged on purpose: a chart is placed, it holds no cells. |
| Another regex swallows a self-closing element | 0.53 | **Yes.** `parseOdsAutoFilter` read `<table:database-range …/>` — the form LibreOffice writes for a filter without conditions — not at all, or as the opening of the next range: a probe lost the filter of the first sheet and gave the second sheet's conditions to the first. Fixed with the same non-greedy shape as `customFilters` and `filterColumn`. Not hardened here: the `<table:table>` patterns (issue #97 names them), the number-style regex of `odsStyles.ts` and the `calcext:conditional-format` container (no realistic self-closing form, no reproduction). |
| Coalescing repeated marked rows can differ from the file's rows | 0.64 | **No counter-example.** `bandRows` runs once per repeated band of the file with that band's one template, so every row it joins was identical in the file; pinned by a test with an in-file repeated band (`odsValidationRoundtrip.test.ts`). |
| Own external-reference logic beside `inspectFormula` | 0.10 | No. Names, validation bounds and cell formulas all go through `inspectFormula`. |
| Another path turns a cell into text without a notice | 0.29 | No. File import reports through `countKept`; start and IndexedDB restore report now; sample and examples load the app's own data. |
| Another silent export cap at a constant | 0.20 | No. |
| A blank still hides a link somewhere in `formulaSafety.ts` | 0.02 | No. |

## End to End (Playwright, production preview, Chromium, 1366×768)

Five scenarios against `vite preview` of the built app, 0 console errors, 0 page errors each.

| Scenario | Result |
| --- | --- |
| Reload notice, English | Keep on, `=HYPERLINK("https://example.invalid","x")` in A1 and `=A1&"!"` in B1 (`x!`), reload: A1 is text, B1 shows the formula text with `!`, the banner says *1 cell of the saved copy held a formula that reaches out of the workbook…*; said again on the next start while the copy held the cell as a formula; quiet after a change wrote the copy with the cell as text. |
| Reload notice, German | The same with `;` as the separator; the banner says *1 Zelle der gesicherten Mappe hielt eine Formel…*. |
| Import of four links (#95) | An `.xlsx` with `<f>` cells for the three slipping forms and `[1]Sheet1!A1`: notice *4 cells were kept as text…*, the four cells show their formula as text, `=1+1` beside them evaluates to 2. |
| Self-closing `filterColumn` (#94) | A second sheet with `<filterColumn colId="0" hiddenButton="1"/>` and a value filter on column 1: column B narrows on `beta`, the status bar says *4 of 9 rows shown*, column A stays open. |
| ODS validation bands (#94) | An `.ods` with fifteen whole-column rules imported, exported through the toolbar: the download holds 15 definitions, every rule marked to row 10000, in 2 row elements; the export re-imports without a refusal. |

Screenshots under `docs/qa/qa-batch-11-94-95/`:

- `en-reload-notice.png`, `de-reload-notice.png` — the start over a kept copy that held a typed link.
- `en-import-links-kept-as-text.png` — the import notice and the four kept cells.
- `en-import-self-closing-filter-column.png` — column B narrowed, column A open.
- `en-ods-fifteen-bands-reimported.png` — the exported file opened again.

## Visual Proof (context-blind)

A multimodal model that had not seen this batch judged the five screenshots: banner legible and not cut off (EN 0.999, DE 0.998, import 0.997), A1 and B1 showing the kept text (0.994), status bar and first shown row of the filter (0.999), the re-imported file with no alert (0.999), any clipping or overlap 0.03. No style, layout or copy of the interface was changed in this batch; the notice uses the banner that already exists.

## Semantics decided along the way

- **The reload notice is not said once.** The first browser run showed the notice again on the second start: a kept copy is written only after a change (SECURITY.md, "Session data"), so it goes on holding the cell as a formula until then. The privacy contract was left alone; the notice is truthful at every such start and stops with the first change that writes the copy. Acceptance text, help, security note and changelog say so.
- **Charts keep their clamp.** A chart that lies past the sheet is moved onto it as before: it holds no cells, so nothing is claimed that was never named.

## Verification Matrix

| Check | Command | Outcome | Notes |
| --- | --- | --- | --- |
| Unit & UI Tests | `npm test` | PASS | 217 files, 2007 tests, 0 failures (base: 216 files, 1981 tests) |
| Production Build | `npm run build` | PASS | `tsc -b && vite build` clean |
| Zero-Leak Hygiene | `npm run hygiene` | PASS | self-test, worktree, published history |
| DCO Sign-Off | `npm run dco` | PASS | 47 commits, 2 in baseline |
| Docs Drift | `npm run docs:check-drift` | PASS | walkthroughs, features, wiki, manual, help, paths and secrets in step |
| Wiki Sync | `npm run docs:check-wiki` | PASS (note) | names the unpublished GitHub wiki (#65 open) |
| Dependency Audit | `npm audit --audit-level=low` | PASS | 0 vulnerabilities |
| Screenshot Hygiene | string scan of the five PNGs | PASS | no path, host or job identifier |

## Code-Guard Review (this batch's source diff)

- **Scorecard:** Comments 🟢 · Abstraction 🟢 · Error Handling 🟢 · Naming 🟢 · Complexity 🟢 · Idiom 🟢
- **Verdict:** Handwerklich (0 red). Every comment states an invariant the code cannot show; the new regexes repeat the shape `customFilters` already has in the same file; `restoreSaid` sits beside `importSaid` and `exportSaid`; the rectangle cut replaces four lines with four lines in each of three sanitizers.

## Neighbouring Batches

- `odsFilterRead.ts`: this batch changes the `database-range` regex and the read of its body near the top of `parseOdsAutoFilter`; issue #97 names two other lines of the same file (a double decode). The hunks do not overlap.
- `conditionalFormatRules.ts`: this batch changes the rectangle cut; issue #104 names the `bold` handling further down. The hunks do not overlap.
