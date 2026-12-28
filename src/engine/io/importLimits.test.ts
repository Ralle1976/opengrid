import { describe, expect, it } from 'vitest';
import { ORIGIN, restoreSnapshot, snapshotOfWorkbook } from '../../hooks/sessionRestore';
import { MAX_CELLS, MAX_COLUMNS, MAX_ROWS } from '../limits';
import { WorkbookEngine } from '../workbookEngine';
import { parseWorkbookBuffer } from './index';
import { parseOdsHidden } from './odsFeaturesRead';
import { parseOdsValidations } from './odsValidationRead';
import {
  buildXlsx,
  importError,
  patchZipEntry,
  textBytes,
  toBuffer,
  withClaimedSize,
  workbookBytes,
} from './testFixtures';

const MIB = 1024 * 1024;

function withDimension(rows: string[][], dimension: string): Uint8Array {
  return patchZipEntry(
    buildXlsx(rows),
    '/xl/worksheets/sheet1.xml',
    (xml) => xml.replace(/<dimension ref="[^"]*"\/>/, `<dimension ref="${dimension}"/>`)
  );
}

describe('import limits (K1)', () => {
  it('imports only the real cells when the declared dimension spans the whole grid', () => {
    const huge = withDimension([['only'], ['x']], 'A1:XFD1048576');
    expect(parseWorkbookBuffer(toBuffer(huge), 'huge.xlsx')).toEqual([
      expect.objectContaining({ name: 'Data', data: [['only'], ['x']] }),
    ]);
  });

  it('rejects a single real cell placed in the far corner without expanding it', () => {
    const sparse = patchZipEntry(
      buildXlsx([['only']]),
      '/xl/worksheets/sheet1.xml',
      (xml) => xml.replace('</sheetData>', '<row r="1048576"><c r="XFD1048576"><v>1</v></c></row></sheetData>')
    );
    const error = importError(sparse, 'sparse.xlsx');
    expect(error).toMatchObject({ name: 'ImportError', code: 'limit' });
    expect(error.message).toMatch(/rows|columns/i);
  });

  it('rejects sheets with more than 10,000 rows', () => {
    const csv = textBytes(Array.from({ length: 10001 }, (_, i) => `r${i}`).join('\n'));
    const error = importError(csv, 'many-rows.csv');
    expect(error).toMatchObject({ name: 'ImportError', code: 'limit' });
    expect(error.message).toMatch(/many-rows\.csv/);
    expect(error.message).toMatch(/10001 rows/);
  });

  it('counts blank lines and quoted records the way the parser does', () => {
    const quoted = textBytes(Array.from({ length: 10001 }, (_, i) => `"r${i}","x"`).join('\n'));
    expect(importError(quoted, 'quoted.csv').message).toMatch(/10001 rows/);

    const gaps = textBytes(Array.from({ length: 6000 }, (_, i) => `r${i}\n`).join('\n'));
    expect(importError(gaps, 'gaps.csv').message).toMatch(/11999 rows/);
  });

  it('rejects sheets with more than 256 columns', () => {
    const csv = textBytes(Array.from({ length: 257 }, (_, i) => `c${i}`).join(','));
    const error = importError(csv, 'wide.csv');
    expect(error).toMatchObject({ name: 'ImportError', code: 'limit' });
    expect(error.message).toMatch(/257 columns/);
  });

  it('rejects a line with two million fields without parsing it', () => {
    const line = textBytes(Array.from({ length: 2_000_000 }, () => 'x').join(','));
    const started = Date.now();

    const error = importError(line, 'monster.csv');

    expect(error.message).toMatch(/2000000 columns/);
    // Parsing this line takes seconds and hundreds of megabytes; the pre-check has to stay far below.
    expect(Date.now() - started).toBeLessThan(2000);
  });

  it('rejects sheets whose row and column count multiply beyond 100,000 cells', () => {
    const csv = textBytes(
      Array.from({ length: 1000 }, () => Array.from({ length: 101 }, () => 'x').join(',')).join('\n')
    );
    const error = importError(csv, 'dense.csv');
    expect(error).toMatchObject({ name: 'ImportError', code: 'limit' });
    expect(error.message).toMatch(/cells/);
  });

  it('rejects workbooks with more than 100 sheets', () => {
    const many = workbookBytes(
      'xlsx',
      Array.from({ length: 101 }, (_, i) => [`S${i}`, [[i]]] as [string, (number | string)[][]])
    );
    expect(importError(many, 'sheets.xlsx')).toMatchObject({ name: 'ImportError', code: 'limit' });
  });

  it('rejects files above 16 MiB before reading them', () => {
    const error = importError(new Uint8Array(16 * MIB + 1), 'big.xlsx');
    expect(error).toMatchObject({ name: 'ImportError', code: 'limit' });
    expect(error.message).toMatch(/16 MiB/);
  });

  it('rejects archives that claim to expand far beyond the supported size', () => {
    const bomb = withClaimedSize(buildXlsx([['only']]), 'xl/worksheets/sheet1.xml', 512 * MIB);
    const error = importError(bomb, 'bomb.xlsx');
    expect(error).toMatchObject({ name: 'ImportError', code: 'limit' });
    expect(error.message).toMatch(/64 MiB/);
  });

  it('still imports dense sheets right below every limit', () => {
    const csv = textBytes(
      Array.from({ length: 1000 }, () => Array.from({ length: 100 }, (_, c) => c).join(',')).join('\n')
    );
    const [sheet] = parseWorkbookBuffer(toBuffer(csv), 'edge.csv');
    expect(sheet.data).toHaveLength(1000);
    expect(sheet.data[0]).toHaveLength(100);

    const exact = textBytes(`${Array.from({ length: 10000 }, (_, i) => `r${i}`).join('\n')}\n`);
    expect(parseWorkbookBuffer(toBuffer(exact), 'exact.csv')[0].data).toHaveLength(10000);
  });

  it('rejects crafted ODS style-repeat bombs rapidly without OOM (#84)', () => {
    const repeatedRows = Array.from(
      { length: 20 },
      () =>
        '<table:table-row table:number-rows-repeated="1000">' +
        '<table:table-cell table:style-name="ce1" table:number-columns-repeated="512"/>' +
        '</table:table-row>'
    ).join('');
    const bomb = patchZipEntry(workbookBytes('ods', [['Data', [['ok']]]]), 'content.xml', (xml) =>
      xml
        .replace(
          '</office:automatic-styles>',
          '<style:style style:name="ce1" style:family="table-cell"><style:text-properties fo:font-weight="bold"/></style:style></office:automatic-styles>'
        )
        .replace('</table:table>', `${repeatedRows}</table:table>`)
    );
    const started = Date.now();
    const error = importError(bomb, 'style-bomb.ods');
    expect(error).toMatchObject({ name: 'ImportError', code: 'limit' });
    expect(error.message).toMatch(/cells/i);
    expect(Date.now() - started).toBeLessThan(2000);
  });

  it('normalizes negative ODS repeat attributes so parsers cannot rewind past sheet bounds (#84)', () => {
    const negativeOds = patchZipEntry(workbookBytes('ods', [['Data', [['ok']]]]), 'content.xml', (xml) =>
      xml
        .replace(
          '</office:automatic-styles>',
          '<style:style style:name="ce1" style:family="table-cell"><style:text-properties fo:font-weight="bold"/></style:style></office:automatic-styles>'
        )
        .replace(
          '</table:table>',
          '<table:table-row table:number-rows-repeated="-50000"><table:table-cell table:style-name="ce1" table:number-columns-repeated="-100"/></table:table-row></table:table>'
        )
    );
    const [sheet] = parseWorkbookBuffer(toBuffer(negativeOds), 'negative-repeat.ods');
    expect(sheet.data.length).toBeLessThanOrEqual(MAX_ROWS);
    expect(Object.keys(sheet.styles ?? {}).every((k) => /^\d+:\d+$/.test(k))).toBe(true);

    const hiddenXml =
      '<table:table table:name="S">' +
      '<table:table-column table:number-columns-repeated="-50" table:visibility="collapse"/>' +
      '<table:table-row table:number-rows-repeated="-50" table:visibility="collapse"/>' +
      '</table:table>';
    const hidden = parseOdsHidden(hiddenXml).get('S');
    expect(hidden?.rows).toEqual([0]);
    expect(hidden?.cols).toEqual([0]);

    const valXml =
      '<table:content-validations><table:content-validation table:name="v1" table:condition="of:cell-content-is-in-list(&quot;a&quot;)"/></table:content-validations>' +
      '<table:table table:name="S">' +
      '<table:table-row table:number-rows-repeated="-999"><table:table-cell table:number-columns-repeated="-99" table:content-validation-name="v1"/></table:table-row>' +
      '</table:table>';
    const vals = parseOdsValidations(valXml).get('S');
    expect(vals).toHaveLength(1);
    expect(vals?.[0]).toMatchObject({ minRow: 0, maxRow: 0, minCol: 0, maxCol: 0 });
    expect(vals?.[0].maxCol).toBeLessThan(MAX_COLUMNS);
  });

  it('keeps all whole-column ODS validation rules across large row repeats without silent truncation (#84)', () => {
    const count = 15;
    const defs = Array.from(
      { length: count },
      (_, i) =>
        `<table:content-validation table:name="v${i + 1}" table:condition="of:cell-content-is-in-list(&quot;opt${i + 1}&quot;)"/>`
    ).join('');
    const cells = Array.from(
      { length: count },
      (_, i) => `<table:table-cell table:content-validation-name="v${i + 1}"/>`
    ).join('');
    const rowBand = `<table:table-row table:number-rows-repeated="1048576">${cells}</table:table-row>`;

    const xml =
      `<table:content-validations>${defs}</table:content-validations>` +
      `<table:table table:name="Data">${rowBand}</table:table>`;
    const parsed = parseOdsValidations(xml).get('Data');
    expect(parsed).toHaveLength(count);
    expect(parsed?.[0]).toMatchObject({ minRow: 0, maxRow: MAX_ROWS - 1, minCol: 0, maxCol: 0 });
    expect(parsed?.[count - 1]).toMatchObject({
      minRow: 0,
      maxRow: MAX_ROWS - 1,
      minCol: count - 1,
      maxCol: count - 1,
    });

    const ods = patchZipEntry(workbookBytes('ods', [['Data', [['ok']]]]), 'content.xml', (doc) =>
      doc
        .replace('<table:table ', `<table:content-validations>${defs}</table:content-validations><table:table `)
        .replace('</table:table>', `${rowBand}</table:table>`)
    );
    const [sheet] = parseWorkbookBuffer(toBuffer(ods), 'whole-col-validations.ods');
    expect(sheet.validations).toHaveLength(count);
    expect(sheet.validations?.[count - 1]).toMatchObject({
      minRow: 1,
      maxRow: MAX_ROWS - 1,
      minCol: count - 1,
      maxCol: count - 1,
    });

    // Loading into the engine and reloading a saved session preserves all 15 whole-column bands (#93).
    const engine = new WorkbookEngine('en');
    const loaded = engine.loadWorkbook([sheet]);
    expect(loaded.sheets[0].rows).toBe(50);
    expect(loaded.sheets[0].validations).toHaveLength(count);
    expect(loaded.sheets[0].validations?.[0]).toMatchObject({ minRow: 1, maxRow: MAX_ROWS - 1, minCol: 0 });
    expect(loaded.sheets[0].validations?.[count - 1]).toMatchObject({
      minRow: 1,
      maxRow: MAX_ROWS - 1,
      minCol: count - 1,
    });

    const snap = snapshotOfWorkbook(engine, {
      activeSheetIndex: 0,
      activeCell: ORIGIN,
      selection: { start: ORIGIN, end: ORIGIN },
    });
    engine.destroy();
    const reloaded = new WorkbookEngine('en');
    const view = restoreSnapshot(reloaded, snap);
    expect(view.sheets[0].validations).toHaveLength(count);
    expect(view.sheets[0].validations?.[count - 1].maxRow).toBe(MAX_ROWS - 1);
    reloaded.destroy();
  });

  it('throws an ImportError limit instead of silently dropping rules when distinct ODS validation bands exceed MAX_CELLS (#84)', () => {
    const colsPerRow = 100;
    const rowCount = Math.floor(MAX_CELLS / colsPerRow) + 1;
    const cells = '<table:table-cell table:content-validation-name="v1"/>'.repeat(colsPerRow);
    const rows = `<table:table-row>${cells}</table:table-row>`.repeat(rowCount);
    const xml =
      '<table:content-validations><table:content-validation table:name="v1" table:condition="of:cell-content-is-in-list(&quot;a&quot;)"/></table:content-validations>' +
      `<table:table table:name="Data">${rows}</table:table>`;

    expect(() => parseOdsValidations(xml)).toThrow(/cells/i);

    const ods = patchZipEntry(workbookBytes('ods', [['Data', [['ok']]]]), 'content.xml', (doc) =>
      doc
        .replace(
          '<table:table ',
          '<table:content-validations><table:content-validation table:name="v1" table:condition="of:cell-content-is-in-list(&quot;a&quot;)"/></table:content-validations><table:table '
        )
        .replace('</table:table>', `${rows}</table:table>`)
    );
    const error = importError(ods, 'many-validation-bands.ods');
    expect(error).toMatchObject({ name: 'ImportError', code: 'limit' });
    expect(error.message).toMatch(/cells/i);
  });
});
