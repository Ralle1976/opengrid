import { describe, expect, it } from 'vitest';
import { cellAuditRoleOf } from './formulaAudit';
import { WorkbookEngine } from './workbookEngine';

describe('formulaAudit engine', () => {
  it('traces single-sheet precedents and dependents across hops', () => {
    const engine = new WorkbookEngine('en');
    engine.loadSheets([
      {
        name: 'Sheet1',
        data: [
          [10, '=A1*2', '=B1+5'],
        ],
      },
    ]);

    const trace = engine.traceCell(0, 0, 1); // B1
    expect(trace.origin.address).toBe('B1');
    expect(trace.localizedFormula).toBe('=A1*2');
    expect(trace.evaluatedDisplay).toBe('20');
    expect(trace.precedents.map((n) => `${n.address}@${n.depth}`)).toEqual(['A1@1']);
    expect(trace.dependents.map((n) => `${n.address}@${n.depth}`)).toEqual(['C1@1']);

    const deep = engine.traceCell(0, 0, 2); // C1
    expect(deep.precedents.map((n) => `${n.address}@${n.depth}`)).toEqual(['B1@1', 'A1@2']);
    expect(cellAuditRoleOf(deep, 0, 0, 2)).toBe('origin');
    expect(cellAuditRoleOf(deep, 0, 0, 1)).toBe('precedent');
    expect(cellAuditRoleOf(trace, 0, 0, 2)).toBe('dependent');
  });

  it('traces cross-sheet precedents and dependents with qualified labels', () => {
    const engine = new WorkbookEngine('en');
    engine.loadSheets([
      { name: 'Inputs', data: [[100, 20]] },
      { name: 'Summary', data: [['=Inputs!A1+Inputs!B1'], ['=A1*1.1']] },
    ]);

    const summaryTrace = engine.traceCell(1, 0, 0); // Summary!A1
    expect(summaryTrace.precedents).toHaveLength(2);
    expect(summaryTrace.precedents.map((n) => n.label)).toEqual(['Inputs!A1', 'Inputs!B1']);
    expect(summaryTrace.precedents.every((n) => n.isCrossSheet)).toBe(true);
    expect(summaryTrace.dependents.map((n) => n.label)).toEqual(['A2']);

    const inputTrace = engine.traceCell(0, 0, 0); // Inputs!A1
    expect(inputTrace.dependents.map((n) => n.label)).toEqual(['Summary!A1', 'Summary!A2']);
    expect(cellAuditRoleOf(summaryTrace, 0, 0, 0)).toBe('precedent');
    expect(cellAuditRoleOf(summaryTrace, 1, 1, 0)).toBe('dependent');
  });

  it('expands range references and resolves overlay roles inside ranges', () => {
    const engine = new WorkbookEngine('en');
    engine.loadSheets([
      {
        name: 'Ledger',
        data: [[5], [15], [25], ['=SUM(A1:A3)']],
      },
    ]);

    const trace = engine.traceCell(0, 3, 0); // A4
    expect(trace.precedentRanges).toHaveLength(1);
    expect(trace.precedentRanges[0].label).toBe('A1:A3');
    expect(trace.precedents.map((n) => n.address)).toEqual(['A1', 'A2', 'A3']);
    expect(cellAuditRoleOf(trace, 0, 1, 0)).toBe('precedent');
    expect(cellAuditRoleOf(trace, 0, 3, 0)).toBe('origin');
  });

  it('handles circular references (#CYCLE!) safely without infinite recursion', () => {
    const engine = new WorkbookEngine('en');
    engine.loadSheets([
      {
        name: 'Loop',
        data: [['=B1+1', '=A1+1'], ['=C1+1']],
      },
    ]);

    const trace = engine.traceCell(0, 0, 0);
    expect(trace.errorCode).toBe('#CYCLE!');
    expect(trace.precedents.map((n) => n.address)).toEqual(['B1']);
    expect(trace.dependents.map((n) => n.address)).toEqual(['B1']);
    expect(cellAuditRoleOf(trace, 0, 0, 1)).toBe('both');

    const selfTrace = engine.traceCell(0, 1, 0); // A2 = C1+1 (no self loop)
    expect(selfTrace.precedents.map((n) => n.address)).toEqual(['C1']);
  });

  it('audits all sheets for core error codes with diagnostic keys', () => {
    const engine = new WorkbookEngine('en');
    engine.loadSheets([
      {
        name: 'Errors',
        data: [
          ['=1/0'],
          ['=UNKNOWNFN(1)'],
          ['=1+"abc"'],
          ['=SQRT(-4)'],
          ['=VLOOKUP(99, B1:B2, 1, FALSE())'],
          ['=MissingSheet!A1'],
          ['=B7', '=A7'],
        ],
      },
      {
        name: 'Secondary',
        data: [['=Errors!A1*2']],
      },
    ]);

    const audit = engine.auditWorkbook();
    const codes = new Set(audit.errors.map((e) => e.code));
    expect(codes.has('#DIV/0!')).toBe(true);
    expect(codes.has('#NAME?')).toBe(true);
    expect(codes.has('#VALUE!')).toBe(true);
    expect(codes.has('#NUM!')).toBe(true);
    expect(codes.has('#N/A')).toBe(true);
    expect(codes.has('#REF!')).toBe(true);
    expect(codes.has('#CYCLE!')).toBe(true);
    expect(audit.errors.some((e) => e.sheetIndex === 1 && e.address === 'A1')).toBe(true);
    for (const err of audit.errors) {
      expect(err.reasonKey).toMatch(/^formulaAudit\.error\./);
      expect(err.hintKey).toMatch(/^formulaAudit\.error\./);
    }
  });

  it('localizes formula previews and normalizes German error strings', () => {
    const engine = new WorkbookEngine('de');
    engine.loadSheets([
      {
        name: 'Daten',
        data: [
          [10, 20, '=SUM(A1:B1)'],
          ['=SQRT(-1)', '=Missing!A1', '=VLOOKUP(9, A1:B1, 1, FALSE())'],
        ],
      },
    ]);

    const trace = engine.traceCell(0, 0, 2);
    expect(trace.localizedFormula).toBe('=SUMME(A1:B1)');
    expect(trace.canonicalFormula).toBe('=SUM(A1:B1)');

    const audit = engine.auditWorkbook();
    const codes = audit.errors.map((e) => e.code);
    expect(codes).toContain('#NUM!');
    expect(codes).toContain('#REF!');
    expect(codes).toContain('#N/A');
  });

  it("traces quoted sheet-qualified ranges ('Revenue Q1'!B2:B10) and defined names", () => {
    const engine = new WorkbookEngine('en');
    const revRows = Array.from({ length: 10 }, (_, r) => [r + 1, (r + 1) * 10]);
    engine.loadWorkbook(
      [
        { name: 'Revenue Q1', data: revRows },
        {
          name: 'Summary',
          data: [
            ["=SUM('Revenue Q1'!B2:B10)", '=TaxRate*10', '=SUM(TaxRange)'],
          ],
        },
      ],
      [
        { name: 'TaxRate', expression: "='Revenue Q1'!$A$1" },
        { name: 'TaxRange', expression: "='Revenue Q1'!$A$1:$B$2" },
      ]
    );

    const sumTrace = engine.traceCell(1, 0, 0); // Summary!A1
    expect(sumTrace.precedentRanges[0].label).toBe("'Revenue Q1'!B2:B10");
    expect(sumTrace.precedents).toHaveLength(9);
    expect(sumTrace.precedents[0].label).toBe("'Revenue Q1'!B2");
    expect(cellAuditRoleOf(sumTrace, 0, 4, 1)).toBe('precedent'); // Revenue Q1!B5

    // Tracing Revenue Q1!B5 finds Summary!A1 as dependent without marking sibling inputs in B2:B10
    const b5Trace = engine.traceCell(0, 4, 1);
    expect(b5Trace.dependents.map((d) => d.label)).toEqual(['Summary!A1']);
    expect(cellAuditRoleOf(b5Trace, 0, 1, 1)).toBeUndefined();

    // Defined name single cell & range resolution
    const rateTrace = engine.traceCell(1, 0, 1); // Summary!B1 -> TaxRate -> 'Revenue Q1'!A1
    expect(rateTrace.precedents.map((p) => `${p.label}:${p.viaName}`)).toEqual(["'Revenue Q1'!A1:TaxRate"]);

    const rangeNameTrace = engine.traceCell(1, 0, 2); // Summary!C1 -> TaxRange
    expect(rangeNameTrace.precedents).toHaveLength(4);
    expect(rangeNameTrace.precedents.every((p) => p.viaName === 'TaxRange')).toBe(true);
  });

  it('truncates oversized ranges safely while keeping overlay role lookup and #NULL! diagnostics', () => {
    const engine = new WorkbookEngine('en');
    engine.loadSheets([
      {
        name: 'Big',
        data: [['=SUM(A2:Z30)', '#NULL!']],
      },
    ]);

    const trace = engine.traceCell(0, 0, 0);
    expect(trace.truncated).toBe(true);
    expect(trace.precedentRanges).toHaveLength(1);
    expect(cellAuditRoleOf(trace, 0, 15, 5)).toBe('precedent');

    const audit = engine.auditWorkbook();
    expect(audit.errors.some((e) => e.code === '#NULL!' && e.hintKey === 'formulaAudit.error.null.hint')).toBe(true);
    expect(cellAuditRoleOf(null, 0, 0, 1, audit.errors)).toBe('error');
  });
});
