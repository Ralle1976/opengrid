import { describe, expect, it } from 'vitest';
import { WorkbookEngine } from './workbookEngine';
import {
  conditionalStyleOf,
  prepareConditionalContext,
} from './conditionalFormat';
import { buildXlsxBytes } from './io/export';
import { parseWorkbookBuffer } from './io/workbookImport';

const toBuffer = (bytes: Uint8Array): ArrayBuffer => bytes.slice().buffer;

describe('Multi-sheet cross-reference formulas, live CF recalculation, and .xlsx roundtrip stress', () => {
  it('recalculates SUM, VLOOKUP, INDEX/MATCH across 50+ rows and multi-hop sheet chains, driving live CF and surviving .xlsx roundtrip', () => {
    const engine = new WorkbookEngine();

    // 50 rows x 3 cols = 150 numeric cells + lookup table
    const sheet2Data: (string | number)[][] = [];
    for (let r = 0; r < 50; r++) {
      sheet2Data.push([r + 1, (r + 1) * 10, (r + 1) * 2]);
    }
    const ratesData: (string | number)[][] = [
      ['Code', 'Label', 'Multiplier'],
      ['NORTH', 'North Region', 1.25],
      ['SOUTH', 'South Region', 0.9],
      ['EAST', 'East Region', 1.1],
      ['WEST', 'West Region', 1.05],
    ];
    const dashboardData: (string | number)[][] = [
      ['Metric', 'Value', 'Target', 'Status'],
      ['Total Block', "=SUM('Data Ledger'!A1:C50)", 18000, '=IF(B2>=C2,"ON TRACK","BELOW")'],
      ['VLOOKUP North', '=VLOOKUP("NORTH",Rates!A2:C5,3,FALSE())*1000', 1100, '=IF(B3>=C3,"PASS","LOW")'],
      ['INDEX/MATCH East', '=INDEX(Rates!C2:C5,MATCH("EAST",Rates!A2:A5,0))*1000', 1000, '=IF(B4>=C4,"PASS","LOW")'],
      ['Cross Sum Chain', '=B2+B3+B4', 20000, '=IF(B5>=C5,"PASS","LOW")'],
      ['Ledger Bonus', "='Data Ledger'!B50*10", 5000, '=IF(B6>=C6,"PASS","LOW")'],
    ];

    engine.loadSheets([
      { name: 'Summary View', data: dashboardData },
      { name: 'Data Ledger', data: sheet2Data },
      { name: 'Rates', data: ratesData },
    ]);

    // Sum of 1..50 = 1275. Col A sum = 1275, Col B = 12750, Col C = 2550 -> Total = 16575.
    expect(engine.getEvaluatedValue(0, 1, 1)).toBe(16575);
    expect(engine.getEvaluatedValue(0, 2, 1)).toBe(1250);
    expect(engine.getEvaluatedValue(0, 3, 1)).toBe(1100);
    expect(engine.getEvaluatedValue(0, 4, 1)).toBe(16575 + 1250 + 1100);
    expect(engine.getEvaluatedValue(0, 5, 1)).toBe(5000);

    // Add conditional rules driven by cross-sheet references + dataBar + between + duplicateValues
    engine.addConditionalRule(0, {
      id: 'cf-cross-ref',
      minRow: 1,
      maxRow: 5,
      minCol: 1,
      maxCol: 1,
      kind: 'cellValue',
      operator: 'greaterOrEqual',
      value: '=Rates!$C$2*10000',
      fillColor: 'C6E0B4',
      bold: true,
    });
    engine.addConditionalRule(0, {
      id: 'cf-between-mid',
      minRow: 1,
      maxRow: 5,
      minCol: 1,
      maxCol: 1,
      kind: 'cellValue',
      operator: 'between',
      value: '1100',
      value2: '5000',
      fillColor: 'FFF2CC',
    });
    engine.addConditionalRule(0, {
      id: 'cf-status-dup',
      minRow: 1,
      maxRow: 5,
      minCol: 3,
      maxCol: 3,
      kind: 'duplicateValues',
      operator: 'equal',
      value: '',
      fillColor: 'FCE4D6',
    });
    engine.addConditionalRule(0, {
      id: 'cf-bar',
      minRow: 1,
      maxRow: 5,
      minCol: 2,
      maxCol: 2,
      kind: 'dataBar',
      operator: 'equal',
      value: '',
      barColor: '1B5E3F',
    });

    const evalContext = () => {
      const rules = engine.getSheets()[0].conditionalFormats ?? [];
      return prepareConditionalContext(
        rules,
        (r, c) => {
          const val = engine.getEvaluatedValue(0, r, c);
          return { value: val, text: val === null || val === undefined ? '' : String(val) };
        },
        (f) => engine.evaluateFormula(0, f)
      );
    };

    // Initially B2 = 16575 >= 12500 -> green + bold
    const ctx1 = evalContext();
    expect(
      conditionalStyleOf(engine.getSheets()[0].conditionalFormats, 1, 1, 16575, '16575', ctx1)
    ).toMatchObject({ fillColor: 'C6E0B4', bold: true });

    // Mutate Rates!C2 on sheet 2 (1.25 -> 2.0): cross-sheet threshold jumps to 20000 & VLOOKUP B3 updates to 2000
    engine.setCellInput(2, 1, 2, '2');
    expect(engine.getEvaluatedValue(0, 2, 1)).toBe(2000);
    expect(engine.getEvaluatedValue(0, 4, 1)).toBe(16575 + 2000 + 1100);

    const ctx2 = evalContext();
    expect(
      conditionalStyleOf(engine.getSheets()[0].conditionalFormats, 1, 1, 16575, '16575', ctx2)
    ).toBeUndefined();
    expect(
      conditionalStyleOf(engine.getSheets()[0].conditionalFormats, 4, 1, 19675, '19675', ctx2)
    ).toBeUndefined();

    // Mutate 'Data Ledger'!C50 (row 49, col 2) from 100 to 500 (+400) -> B5 becomes 20075 >= 20000
    engine.setCellInput(1, 49, 2, '500');
    expect(engine.getEvaluatedValue(0, 1, 1)).toBe(16975);
    expect(engine.getEvaluatedValue(0, 4, 1)).toBe(20075);

    const ctx3 = evalContext();
    expect(
      conditionalStyleOf(engine.getSheets()[0].conditionalFormats, 4, 1, 20075, '20075', ctx3)
    ).toMatchObject({ fillColor: 'C6E0B4', bold: true });
    expect(
      conditionalStyleOf(engine.getSheets()[0].conditionalFormats, 1, 2, 18000, '18000', ctx3)?.dataBar
        ?.percent
    ).toBeCloseTo(90, 4);

    // Rename 'Rates' sheet -> both formulas and conditional rule thresholds update cleanly
    engine.renameSheet(2, 'Multipliers');
    expect(engine.getRawInput(0, 2, 1)).toContain('Multipliers!');
    expect(engine.getSheets()[0].conditionalFormats?.find((r) => r.id === 'cf-cross-ref')?.value).toBe(
      '=Multipliers!$C$2*10000'
    );

    // Export to XLSX and re-import into a brand new WorkbookEngine -> full multi-sheet parity
    const sheetNames = engine.getSheets().map((s) => s.name);
    const xlsxBytes = buildXlsxBytes(engine, sheetNames);
    const parsedSheets = parseWorkbookBuffer(toBuffer(xlsxBytes), 'stress.xlsx');

    const reimported = new WorkbookEngine();
    reimported.loadSheets(parsedSheets);

    expect(reimported.getEvaluatedValue(0, 1, 1)).toBe(16975);
    expect(reimported.getEvaluatedValue(0, 2, 1)).toBe(2000);
    expect(reimported.getEvaluatedValue(0, 3, 1)).toBe(1100);
    expect(reimported.getEvaluatedValue(0, 4, 1)).toBe(20075);
    expect(reimported.getSheets()[0].conditionalFormats).toHaveLength(4);
    expect(
      reimported.getSheets()[0].conditionalFormats?.find((r) => r.operator === 'greaterOrEqual')?.value
    ).toBe('=Multipliers!$C$2*10000');

    // Undo restores sheet name in both formulas and CF rule thresholds, and Redo reapplies it
    expect(engine.canUndo()).toBe(true);
    engine.undo();
    expect(engine.getSheets()[2].name).toBe('Rates');
    expect(engine.getSheets()[0].conditionalFormats?.find((r) => r.id === 'cf-cross-ref')?.value).toBe(
      '=Rates!$C$2*10000'
    );
    expect(engine.canRedo()).toBe(true);
    engine.redo();
    expect(engine.getSheets()[2].name).toBe('Multipliers');
    expect(engine.getSheets()[0].conditionalFormats?.find((r) => r.id === 'cf-cross-ref')?.value).toBe(
      '=Multipliers!$C$2*10000'
    );

    engine.destroy();
    reimported.destroy();
  });
});
