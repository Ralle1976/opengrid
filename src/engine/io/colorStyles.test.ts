import { describe, expect, it } from 'vitest';
import { styleKey } from '../address';
import { WorkbookEngine } from '../workbookEngine';
import { buildOdsBytes, parseWorkbookBuffer } from './index';
import { readZipEntry, toBuffer, zipWith } from './testFixtures';
import { fillColorFromXlsxStyle } from './xlsxStyle';
import { rgbFromOdfColor } from './xml';
import { bordersFromOdfCellProps } from './odsStyles';

describe('fill colour from a foreign xlsx cell style', () => {
  it('reads a 6-digit rgb from a solid fill', () => {
    expect(fillColorFromXlsxStyle({ patternType: 'solid', fgColor: { rgb: '00FF00' } })).toBe('00FF00');
  });
  it('drops the alpha half of an 8-digit rgb', () => {
    expect(fillColorFromXlsxStyle({ patternType: 'solid', fgColor: { rgb: '80FF00AA' } })).toBe('FF00AA');
  });
  it('reads a lowercase rgb and normalizes it to upper case', () => {
    expect(fillColorFromXlsxStyle({ patternType: 'solid', fgColor: { rgb: 'ff00ff' } })).toBe('FF00FF');
  });
  it('refuses a non-solid pattern and a non-rgb colour', () => {
    expect(fillColorFromXlsxStyle({ patternType: 'none' })).toBeUndefined();
    expect(fillColorFromXlsxStyle({ patternType: 'solid', fgColor: { theme: 8 } })).toBeUndefined();
  });
  it('refuses anything that is not a style object', () => {
    expect(fillColorFromXlsxStyle(undefined)).toBeUndefined();
    expect(fillColorFromXlsxStyle('solid')).toBeUndefined();
  });
});

describe('odf colour attributes', () => {
  it('reads #RRGGBB and #RRGGBBAA into the 6-digit rgb', () => {
    expect(rgbFromOdfColor('#C00000')).toBe('C00000');
    expect(rgbFromOdfColor('#c00000')).toBe('C00000');
    expect(rgbFromOdfColor('#C0000080')).toBe('C00000');
  });
  it('refuses named colours and broken values', () => {
    expect(rgbFromOdfColor('red')).toBeUndefined();
    expect(rgbFromOdfColor('#12345')).toBeUndefined();
    expect(rgbFromOdfColor(undefined)).toBeUndefined();
  });
});


describe('colours and wrap in the ods round trip', () => {
  it('keeps font colour, fill colour and wrap from export to import', () => {
    const engine = new WorkbookEngine();
    engine.initEmpty('Sheet1');
    engine.setCellInput(0, 0, 0, 'red');
    engine.setCellInput(0, 0, 1, 'filled');
    engine.setCellInput(0, 0, 2, 'both');
    engine.updateRangeStyle(0, { start: { row: 0, col: 0 }, end: { row: 0, col: 0 } }, { fontColor: 'C00000', wrap: true });
    engine.updateRangeStyle(0, { start: { row: 0, col: 1 }, end: { row: 0, col: 1 } }, { fillColor: 'FFF2CC' });
    engine.updateRangeStyle(0, { start: { row: 0, col: 2 }, end: { row: 0, col: 2 } }, { numFmt: 'currency', fillColor: 'E2EFDA' });
    const names = engine.getSheets().map((sheet) => sheet.name);
    const xml = readZipEntry(buildOdsBytes(engine, names), 'content.xml');
    engine.destroy();
    expect(xml).toContain('fo:color="#C00000"');
    expect(xml).toContain('fo:background-color="#FFF2CC"');
    expect(xml).toContain('fo:wrap-option="wrap"');
  });
});

describe('colours in the ods parse', () => {
  it('brings the colours and wrap back through parseWorkbookBuffer', () => {
    const engine = new WorkbookEngine();
    engine.initEmpty('Sheet1');
    engine.setCellInput(0, 0, 0, 'red');
    engine.setCellInput(0, 0, 1, 'filled');
    const cell = (row: number, col: number) => ({ start: { row, col }, end: { row, col } });
    engine.updateRangeStyle(0, cell(0, 0), { fontColor: 'C00000', wrap: true });
    engine.updateRangeStyle(0, cell(0, 1), { fillColor: 'FFF2CC' });
    engine.updateRangeStyle(0, cell(0, 2), { numFmt: 'currency', fillColor: 'E2EFDA' });
    const names = engine.getSheets().map((sheet) => sheet.name);
    const bytes = buildOdsBytes(engine, names);
    engine.destroy();
    const [sheet] = parseWorkbookBuffer(toBuffer(bytes), 'colors.ods');
    const styles = sheet.styles ?? {};
    expect(styles[styleKey(0, 0)]).toEqual({ fontColor: 'C00000', wrap: true });
    expect(styles[styleKey(0, 1)]).toEqual({ fillColor: 'FFF2CC' });
    // The dollar of the interface language travels named; the file keeps its money pinned.
    expect(styles[styleKey(0, 2)]).toEqual({ numFmt: 'currency', currencyCode: 'USD', fillColor: 'E2EFDA' });
  });
  it('clears a colour again', () => {
    const engine = new WorkbookEngine();
    engine.initEmpty('L1');
    engine.setCellInput(0, 0, 0, 'x');
    const cell = { start: { row: 0, col: 0 }, end: { row: 0, col: 0 } };
    engine.updateRangeStyle(0, cell, { fontColor: 'C00000' });
    engine.updateRangeStyle(0, cell, { fontColor: undefined });
    const sheets = engine.getSheets();
    engine.destroy();
    expect(sheets[0].styles[styleKey(0, 0)]?.fontColor).toBeUndefined();
  });
});

describe('a foreign xlsx with fills', () => {
  it('reads the fill colour of a styled cell', () => {
    const stylesXml = '<styleSheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">'
      + '<fonts count="1"><font/></fonts>'
      + '<fills count="3"><fill><patternFill patternType="none"/></fill>'
      + '<fill><patternFill patternType="gray125"/></fill>'
      + '<fill><patternFill patternType="solid"><fgColor rgb="FF00FF00"/></patternFill></fill></fills>'
      + '<borders count="1"><border/></borders>'
      + '<cellStyleXfs count="1"><xf/></cellStyleXfs>'
      + '<cellXfs count="2"><xf/><xf numFmtId="0" fontId="0" fillId="2" borderId="0" xfId="0" applyFill="1"/></cellXfs>'
      + '</styleSheet>';
    const sheetXml = '<worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">'
      + '<sheetData><row r="1"><c r="A1" t="inlineStr"><is><t>plain</t></is></c>'
      + '<c r="B1" s="1" t="inlineStr"><is><t>tinted</t></is></c></row></sheetData></worksheet>';
    const bytes = zipWith([
      ['[Content_Types].xml', '<?xml version="1.0"?><Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/><Override PartName="/xl/worksheets/sheet1.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/><Override PartName="/xl/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml"/></Types>'],
      ['_rels/.rels', '<?xml version="1.0"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="xl/workbook.xml"/></Relationships>'],
      ['xl/workbook.xml', '<?xml version="1.0"?><workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"><sheets><sheet name="S1" sheetId="1" r:id="rId1" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"/></sheets></workbook>'],
      ['xl/_rels/workbook.xml.rels', '<?xml version="1.0"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet1.xml"/><Relationship Id="rId2" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/></Relationships>'],
      ['xl/styles.xml', stylesXml],
      ['xl/worksheets/sheet1.xml', sheetXml],
    ]);
    const [sheet] = parseWorkbookBuffer(toBuffer(bytes), 'styled.xlsx');
    const styles = sheet.styles ?? {};
    expect(styles[styleKey(0, 0)]?.fillColor).toBeUndefined();
    expect(styles[styleKey(0, 1)]?.fillColor).toBe('00FF00');
  });
});

describe('cell borders in the ods round trip', () => {
  const cell = (row: number, col: number) => ({ start: { row, col }, end: { row, col } });
  it('writes the edges into the cell properties of the export', () => {
    const engine = new WorkbookEngine();
    engine.initEmpty('Sheet1');
    engine.setCellInput(0, 0, 0, 'boxed');
    engine.setRangeBorders(0, cell(0, 0), 'all');
    const names = engine.getSheets().map((sheet) => sheet.name);
    const xml = readZipEntry(buildOdsBytes(engine, names), 'content.xml');
    engine.destroy();
    expect(xml).toContain('fo:border-top="0.75pt solid #595959"');
    expect(xml).toContain('fo:border-right="0.75pt solid #595959"');
    expect(xml).toContain('fo:border-bottom="0.75pt solid #595959"');
    expect(xml).toContain('fo:border-left="0.75pt solid #595959"');
  });
  it('brings the edges back through parseWorkbookBuffer', () => {
    const engine = new WorkbookEngine();
    engine.initEmpty('Sheet1');
    engine.setCellInput(0, 0, 0, 'boxed');
    engine.setRangeBorders(0, cell(0, 0), 'all');
    const names = engine.getSheets().map((sheet) => sheet.name);
    const bytes = buildOdsBytes(engine, names);
    engine.destroy();
    const [sheet] = parseWorkbookBuffer(toBuffer(bytes), 'borders.ods');
    const styles = sheet.styles ?? {};
    expect(styles[styleKey(0, 0)]?.borders).toEqual({
      top: '595959', right: '595959', bottom: '595959', left: '595959',
    });
  });
});

describe('edges of a foreign ods cell style', () => {
  it('reads each edge of LibreOffice-style border attributes', () => {
    const props = '<style:table-cell-properties fo:border-top="0.0882cm solid #C00000" fo:border-bottom="0.0882cm solid #000000"/>';
    expect(bordersFromOdfCellProps(props)).toEqual({ top: 'C00000', bottom: '000000' });
  });
  it('applies the fo:border shorthand to all four edges', () => {
    const props = '<style:table-cell-properties fo:border="0.5pt solid #1F6FB2"/>';
    expect(bordersFromOdfCellProps(props)).toEqual({
      top: '1F6FB2', right: '1F6FB2', bottom: '1F6FB2', left: '1F6FB2',
    });
  });
  it('keeps none and hidden without edges and reads a colorless line', () => {
    const props = '<style:table-cell-properties fo:border-top="none" fo:border-bottom="0.5pt solid"/>';
    const parsed = bordersFromOdfCellProps(props);
    expect(parsed?.top).toBeUndefined();
    expect(parsed?.bottom).toBe('000000');
    expect(bordersFromOdfCellProps('<style:table-cell-properties fo:background-color="#FFF"/>')).toBeUndefined();
  });
});
