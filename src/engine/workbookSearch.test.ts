import { describe, expect, it } from 'vitest';
import { WorkbookEngine } from './workbookEngine';
import { estimateSearchCellCount, searchWorkbook, searchWorkbookAsync } from './workbookSearch';

function buildMultiSheetWorkbook(): WorkbookEngine {
  const engine = new WorkbookEngine('en');
  engine.loadSheets([
    {
      name: 'Ledger',
      data: [
        ['Item', 'Amount', 'Taxed'],
        ['Cloud Hosting', 1000, '=B2*0.19'],
        ['Hidden Row Item', 500, '=B3*0.19'],
        ['Support Plan', 200, '=SUM(B2:B3)'],
      ],
    },
    {
      name: 'Summary',
      data: [
        ['Metric', 'Value'],
        ['Total Revenue', '=SUM(Ledger!B2:B4)'],
        ['Cloud Notes', 'Quarterly Audit'],
      ],
    },
  ]);
  engine.setRowsHidden(0, [2], true);
  const res = engine.names.define({
    name: 'RevenueTotal',
    expression: '=Summary!$B$2',
    contextSheetId: engine.getSheets()[0].id,
  });
  if (!res.ok) throw new Error(`Failed to define name: ${res.refused}`);
  return engine;
}

describe('workbookSearch', () => {
  it('searches display values and formulas within the active sheet only when scope is sheet', () => {
    const engine = buildMultiSheetWorkbook();
    const valueHits = searchWorkbook(engine, 'Cloud', {
      scope: 'sheet',
      activeSheetIndex: 0,
    });
    expect(valueHits.matches).toHaveLength(1);
    expect(valueHits.matches[0]).toMatchObject({
      kind: 'value',
      sheetIndex: 0,
      row: 1,
      col: 0,
      locationLabel: 'A2',
    });

    const formulaHits = searchWorkbook(engine, 'SUM(', {
      scope: 'sheet',
      activeSheetIndex: 0,
      searchInFormulas: true,
    });
    expect(formulaHits.matches).toHaveLength(1);
    expect(formulaHits.matches[0]).toMatchObject({
      kind: 'formula',
      sheetIndex: 0,
      row: 3,
      col: 2,
      preview: '=SUM(B2:B3)',
    });
  });

  it('skips hidden/filtered rows during search', () => {
    const engine = buildMultiSheetWorkbook();
    const hiddenHit = searchWorkbook(engine, 'Hidden Row Item', {
      scope: 'workbook',
      activeSheetIndex: 0,
    });
    expect(hiddenHit.matches).toHaveLength(0);
  });

  it('searches across all sheets for values, formulas, and defined names in workbook scope', () => {
    const engine = buildMultiSheetWorkbook();
    const cloudAcross = searchWorkbook(engine, 'Cloud', {
      scope: 'workbook',
      activeSheetIndex: 0,
    });
    expect(cloudAcross.matches.map((m) => `${m.sheetName}!${m.row}:${m.col}`)).toEqual([
      'Ledger!1:0',
      'Summary!2:0',
    ]);

    const nameHits = searchWorkbook(engine, 'RevenueTotal', {
      scope: 'workbook',
      activeSheetIndex: 0,
    });
    expect(nameHits.matches).toHaveLength(1);
    expect(nameHits.matches[0]).toMatchObject({
      kind: 'name',
      name: 'RevenueTotal',
      sheetIndex: 1,
      row: 1,
      col: 1,
      locationLabel: 'Summary!B2',
    });
  });

  it('excludes formula expressions when searchInFormulas is false while keeping value matches', () => {
    const engine = buildMultiSheetWorkbook();
    const disabled = searchWorkbook(engine, 'SUM', {
      scope: 'workbook',
      activeSheetIndex: 0,
      searchInFormulas: false,
    });
    expect(disabled.matches).toHaveLength(0);

    const enabled = searchWorkbook(engine, 'SUM', {
      scope: 'workbook',
      activeSheetIndex: 0,
      searchInFormulas: true,
    });
    expect(enabled.matches.some((m) => m.kind === 'formula' && m.sheetIndex === 1)).toBe(true);
  });

  it('matches localized German formula names when locale is de', () => {
    const engine = buildMultiSheetWorkbook();
    const deHits = searchWorkbook(engine, 'SUMME', {
      scope: 'workbook',
      activeSheetIndex: 0,
      locale: 'de',
      searchInFormulas: true,
    });
    expect(deHits.matches.length).toBe(2);
    expect(deHits.matches.every((m) => m.kind === 'formula' && m.preview.includes('SUMME'))).toBe(true);
  });

  it('supports matchCase and maxMatches truncation safely', () => {
    const engine = buildMultiSheetWorkbook();
    const sensitive = searchWorkbook(engine, 'cloud', {
      scope: 'workbook',
      activeSheetIndex: 0,
      matchCase: true,
    });
    expect(sensitive.matches).toHaveLength(0);

    const capped = searchWorkbook(engine, 'o', {
      scope: 'workbook',
      activeSheetIndex: 0,
      maxMatches: 2,
    });
    expect(capped.matches).toHaveLength(2);
    expect(capped.truncated).toBe(true);
  });

  it('runs chunked async search without blocking and honors cancellation', async () => {
    const engine = buildMultiSheetWorkbook();
    expect(estimateSearchCellCount(engine, 'workbook', 0)).toBeGreaterThan(0);

    const asyncResult = await searchWorkbookAsync(engine, 'Audit', {
      scope: 'workbook',
      activeSheetIndex: 0,
    });
    expect(asyncResult.matches).toHaveLength(1);
    expect(asyncResult.matches[0]).toMatchObject({
      sheetIndex: 1,
      row: 2,
      col: 1,
    });

    const cancelled = await searchWorkbookAsync(
      engine,
      'Cloud',
      { scope: 'workbook', activeSheetIndex: 0 },
      () => true
    );
    expect(cancelled.matches).toHaveLength(0);
  });
});
