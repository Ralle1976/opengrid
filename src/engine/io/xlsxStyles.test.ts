import { describe, expect, it } from 'vitest';
import type { CellStyle } from '../../types/grid';
import { WorkbookEngine } from '../workbookEngine';
import { buildXlsxBytes } from './export';
import { parseWorkbookBuffer } from './index';
import { readZipEntry, toBuffer, zipWith } from './testFixtures';

/** A workbook with one sheet, so the styles have a place to go. */
function styledWorkbook(): WorkbookEngine {
  const engine = new WorkbookEngine();
  engine.loadSheets([{ name: 'Sheet1', data: [['Head', 'x'], ['y', 3]] }]);
  engine.updateRangeStyle(
    0,
    { start: { row: 0, col: 0 }, end: { row: 0, col: 0 } },
    { bold: true, fontColor: 'C00000', fillColor: 'FFF2CC' }
  );
  engine.updateRangeStyle(
    0,
    { start: { row: 1, col: 1 }, end: { row: 1, col: 1 } },
    { numFmt: 'currency', align: 'right', wrap: true, borders: { bottom: '595959' } }
  );
  return engine;
}

describe('XLSX cell styles (T-31)', () => {
  it('writes the fonts, fills, borders and alignments into the file', () => {
    const engine = styledWorkbook();
    const bytes = buildXlsxBytes(engine, ['Sheet1']);
    engine.destroy();

    const styles = readZipEntry(bytes, 'xl/styles.xml');
    // The bold header wears a font of its own and the colour of the grid.
    expect(styles).toContain('<b/>');
    expect(styles).toContain('<color rgb="FFC00000"/>');
    // The fill of the header.
    expect(styles).toContain('<fgColor rgb="FFFFF2CC"/>');
    // The border and the alignment of the second cell.
    expect(styles).toContain('<bottom style="thin"><color rgb="FF595959"/></bottom>');
    expect(styles).toContain('<alignment horizontal="right" wrapText="1"/>');
    // The number format is declared, not only named by a number.
    expect(styles).toContain('formatCode="$#,##0.00"');
  });

  it('names the style of every cell that wears one', () => {
    const engine = styledWorkbook();
    const bytes = buildXlsxBytes(engine, ['Sheet1']);
    engine.destroy();

    const sheet = readZipEntry(bytes, 'xl/worksheets/sheet1.xml');
    const styled = [...sheet.matchAll(/<c r="([A-Z]+\d+)"[^>]*s="(\d+)"/g)].map((m) => m[1]);
    expect(styled).toEqual(['A1', 'B2']);
  });

  it('gives a cell that only wears a style an element of its own', () => {
    const engine = new WorkbookEngine();
    engine.loadSheets([{ name: 'Sheet1', data: [['Head']] }]);
    engine.updateRangeStyle(
      0,
      { start: { row: 2, col: 2 }, end: { row: 2, col: 2 } },
      { fillColor: 'FFF2CC' }
    );
    const bytes = buildXlsxBytes(engine, ['Sheet1']);
    engine.destroy();

    const sheet = readZipEntry(bytes, 'xl/worksheets/sheet1.xml');
    // The cell has no value, but its colour has to survive.
    expect(sheet).toMatch(/<c r="C3"[^>]*s="\d+"/);
    // The used range reaches the cell the style covers.
    expect(sheet).toContain('<dimension ref="A1:C3"');
  });

  it('carries the styles through a round trip', () => {
    const engine = styledWorkbook();
    const bytes = buildXlsxBytes(engine, ['Sheet1']);
    const [sheet] = parseWorkbookBuffer(toBuffer(bytes), 'styles.xlsx');
    engine.destroy();

    const styles = sheet.styles ?? {};
    expect(styles['0:0']).toMatchObject({
      bold: true,
      fontColor: 'C00000',
      fillColor: 'FFF2CC',
    });
    expect(styles['1:1']).toMatchObject({
      numFmt: 'currency',
      align: 'right',
      wrap: true,
      borders: { bottom: '595959' },
    });
    // The values are untouched by the styles.
    expect(sheet.data).toEqual([['Head', 'x'], ['y', 3]]);
  });

  it('keeps the values and the formulas of a styled workbook', () => {
    const engine = new WorkbookEngine();
    engine.loadSheets([{ name: 'Sheet1', data: [['=1+1', 'x']] }]);
    engine.updateRangeStyle(
      0,
      { start: { row: 0, col: 0 }, end: { row: 0, col: 0 } },
      { bold: true }
    );
    const bytes = buildXlsxBytes(engine, ['Sheet1']);
    const [sheet] = parseWorkbookBuffer(toBuffer(bytes), 'formula.xlsx');
    engine.destroy();

    expect(sheet.data).toEqual([['=1+1', 'x']]);
    expect(sheet.styles?.['0:0']).toMatchObject({ bold: true });
  });

  it('leaves a workbook without styles as the library wrote it', () => {
    const engine = new WorkbookEngine();
    engine.loadSheets([{ name: 'Sheet1', data: [['Head', 'x']] }]);
    const bytes = buildXlsxBytes(engine, ['Sheet1']);
    engine.destroy();

    const styles = readZipEntry(bytes, 'xl/styles.xml');
    // The library's own entries and nothing more.
    expect(styles).not.toContain('<b/>');
    expect(styles).not.toContain('fgColor rgb="FF');
  });

  it('reads the styles of a file another program wrote', () => {
    const file = zipWith([
      [
        '[Content_Types].xml',
        '<?xml version="1.0"?><Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/><Override PartName="/xl/worksheets/sheet1.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/><Override PartName="/xl/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml"/></Types>',
      ],
      [
        '_rels/.rels',
        '<?xml version="1.0"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="xl/workbook.xml"/></Relationships>',
      ],
      [
        'xl/workbook.xml',
        `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"><sheets><sheet name="Ledger" sheetId="1" r:id="rId1"/></sheets></workbook>`,
      ],
      [
        'xl/_rels/workbook.xml.rels',
        `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet1.xml"/></Relationships>`,
      ],
      [
        'xl/styles.xml',
        `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<styleSheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">
<numFmts count="1"><numFmt numFmtId="164" formatCode="0.0%"/></numFmts>
<fonts count="2"><font><sz val="11"/></font><font><b/><sz val="11"/><color rgb="FF00FF00"/></font></fonts>
<fills count="2"><fill><patternFill patternType="none"/></fill><fill><patternFill patternType="solid"><fgColor rgb="FFFFFF00"/></patternFill></fill></fills>
<borders count="2"><border><left/><right/><top/><bottom/><diagonal/></border><border><left/><right/><top/><bottom style="thin"><color rgb="FF000000"/></bottom><diagonal/></border></borders>
<cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs>
<cellXfs count="2"><xf numFmtId="0" fontId="0" fillId="0" borderId="0" xfId="0"/><xf numFmtId="164" fontId="1" fillId="1" borderId="1" xfId="0" applyFont="1" applyFill="1" applyBorder="1" applyNumberFormat="1"/></cellXfs>
</styleSheet>`,
      ],
      [
        'xl/worksheets/sheet1.xml',
        `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"><sheetData><row r="1"><c r="A1" s="1" t="inlineStr"><is><t>Head</t></is></c></row></sheetData></worksheet>`,
      ],
    ]);
    const [sheet] = parseWorkbookBuffer(toBuffer(file), 'foreign.xlsx');

    expect(sheet.name).toBe('Ledger');
    expect(sheet.styles?.['0:0']).toMatchObject({
      bold: true,
      fontColor: '00FF00',
      fillColor: 'FFFF00',
      numFmt: 'percent',
      borders: { bottom: '000000' },
    });
  });

  it('keeps the file readable when a style names a colour the grid does not know', () => {
    const engine = new WorkbookEngine();
    engine.loadSheets([{ name: 'Sheet1', data: [['Head']] }]);
    engine.updateRangeStyle(
      0,
      { start: { row: 0, col: 0 }, end: { row: 0, col: 0 } },
      { fontColor: 'ZZZZZZ' } as CellStyle
    );
    const bytes = buildXlsxBytes(engine, ['Sheet1']);
    engine.destroy();

    // A colour that is not a colour is left out rather than written as rubbish.
    expect(readZipEntry(bytes, 'xl/styles.xml')).not.toContain('ZZZZZZ');
    expect(parseWorkbookBuffer(toBuffer(bytes), 'odd.xlsx')[0].data).toEqual([['Head']]);
  });

  it('round-trips integer number format (decimals: 0) in XLSX', () => {
    const engine = new WorkbookEngine();
    engine.loadSheets([{ name: 'Sheet1', data: [[1234.6]] }]);
    engine.updateRangeStyle(
      0,
      { start: { row: 0, col: 0 }, end: { row: 0, col: 0 } },
      { numFmt: 'number', decimals: 0 }
    );
    const bytes = buildXlsxBytes(engine, ['Sheet1']);
    engine.destroy();

    const [sheet] = parseWorkbookBuffer(toBuffer(bytes), 'int.xlsx');
    expect(sheet.styles?.['0:0']).toMatchObject({ numFmt: 'number', decimals: 0 });
  });
});
