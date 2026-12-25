/// <reference types="vite/client" />
import fs from 'node:fs';
import { describe, expect, it } from 'vitest';
import page from '../../docs/wiki/Import-Export-XLSX-ODS.md?raw';
import home from '../../docs/wiki/Home.md?raw';

// A proving test is read from the root the suite runs in; a `file:` URL is none in a browser-like environment.
const source = (file: string) => fs.readFileSync(`${process.cwd()}${file}`, 'utf8');

type Proof = [file: string, test: string];

// What the pages said of a limit, and the test that says the app no longer has it (#59). The
// drift gate reads the generated blocks of a page; these sentences are written by hand.
const NO_LONGER_A_LIMIT: [sentence: string, ...proof: Proof[]][] = [
  ['raw evaluated values', ['/src/engine/io/csv.test.ts', 'writes formatted display text for dates, times, percents, and currencies (#34)']],
  ['are not automatically localized', ['/src/engine/io/csv.test.ts', 'imports German decimal amounts and percentages accurately in both EN and DE locales (#19)']],
  ['bare date strings', ['/src/engine/io/csv.test.ts', 'formats German DMY dates as dates instead of bare serials or raw strings']],
  ['shown on import rather than kept hidden', ['/src/engine/io/hiddenRoundtrip.test.ts', 'preserves hidden and veryHidden sheets across .xlsx and .ods round trips (#32)']],
  ['is not converted on import', ['/src/engine/io/dateRoundtrip.test.ts', 'converts 1904-epoch dates on .xlsx import and preserves plain numbers and pure times (#31)']],
  ['not yet read back on import', ['/src/engine/workbookFreeze.test.ts', 'reads frozen rows and columns back out of an .xlsx pane (#30)']],
  ['freeze-pane import', ['/src/engine/workbookFreeze.test.ts', 'reads frozen rows and columns back out of an .xlsx pane (#30)']],
  ['around 11 significant digits', ['/src/engine/workbookEngine.test.ts', 'preserves 15 significant digits in cell values, displays, and exports (#28)']],
  [
    'may be re-typed or dropped',
    ['/src/engine/io/formatRoundtrip.test.ts', 'keeps leading-zero strings, literal = texts, date-like strings, and booleans as text across XLSX/ODS'],
    ['/src/engine/io/formatRoundtrip.test.ts', 'imports Excel t="e" error constants as errors instead of numeric error codes'],
    ['/src/engine/io/featuresRead.test.ts', 'imports XLSX formula cells that carry no cached value, even outside value cells (#17, #18)'],
  ],
  [
    'literal outer quotes',
    ['/src/engine/io/xlsxValidation.test.ts', 'strips outer quotes from a single-quoted XLSX list literal while keeping comma-containing multi-entry lists intact (#27)'],
  ],
  ['evaluate as `#REF!`', ['/src/engine/io/nameRead.test.ts', 'rewrites defined names when .xlsx import trims, truncates, or deduplicates sheet names']],
];

// The limit that stays on the page, and the test that says it is still one.
const STILL_A_LIMIT: [sentence: string, ...proof: Proof[]][] = [
  ['`.ods` export does not write page setup', ['/src/engine/io/pageSetupRoundtrip.test.ts', 'is not carried by an .ods yet: the honest limit of the ODS export']],
];

describe('the known limits of the import and export pages (#59)', () => {
  it.each(NO_LONGER_A_LIMIT)('no longer calls "%s" a limit', (sentence, ...proof) => {
    expect(`${page}\n${home}`).not.toContain(sentence);
    // The sentence stays out as long as the behaviour is proven; a test renamed or gone is seen here.
    for (const [file, test] of proof) expect(source(file), `"${test}" is gone from ${file}`).toContain(test);
  });

  it.each(STILL_A_LIMIT)('still names "%s", which is a limit', (sentence, ...proof) => {
    expect(page).toContain(sentence);
    for (const [file, test] of proof) expect(source(file), `"${test}" is gone from ${file}`).toContain(test);
  });
});
