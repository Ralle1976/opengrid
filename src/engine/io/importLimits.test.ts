import { describe, expect, it } from 'vitest';
import { parseWorkbookBuffer } from './index';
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
});
