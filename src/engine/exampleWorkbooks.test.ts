import { describe, expect, it } from 'vitest';
import { EXAMPLE_WORKBOOKS } from './exampleWorkbooks';
import { WorkbookEngine } from './workbookEngine';

describe('Examples & Demo Lab workbooks', () => {
  it('provides exactly 5 showcase workbooks with zero formula evaluation errors in EN and DE', () => {
    expect(EXAMPLE_WORKBOOKS).toHaveLength(5);

    for (const spec of EXAMPLE_WORKBOOKS) {
      for (const locale of ['en', 'de'] as const) {
        const engine = new WorkbookEngine(locale);
        try {
          const sheets = engine.loadSheets(spec.build(locale));
          expect(sheets.length).toBeGreaterThanOrEqual(1);

          sheets.forEach((sheet, sIdx) => {
            const bounds = engine.contentSize(sIdx);
            for (let r = 0; r < bounds.rows; r++) {
              for (let c = 0; c < bounds.cols; c++) {
                const raw = engine.getRawInput(sIdx, r, c);
                if (!raw.startsWith('=')) continue;
                const val = engine.getEvaluatedValue(sIdx, r, c);
                const isErr =
                  typeof val === 'object' &&
                  val !== null &&
                  'value' in val &&
                  String(val.value).startsWith('#');
                expect(
                  isErr,
                  `${spec.id} (${locale}) sheet "${sheet.name}" cell r=${r} c=${c} (${raw}) failed: ${JSON.stringify(val)}`
                ).toBe(false);
              }
            }
          });
        } finally {
          engine.destroy();
        }
      }
    }
  });

  it('computes realistic live results across all 5 showcase workbooks', () => {
    // 1. Loan amortization: PMT(0.042/12, 120, -250000) = 2554.96
    const loan = new WorkbookEngine('en');
    loan.loadSheets(EXAMPLE_WORKBOOKS[0].build('en'));
    expect(loan.getEvaluatedValue(0, 2, 4) as number).toBeCloseTo(2554.96, 2);
    expect(loan.getEvaluatedValue(1, 2, 4) as number).toBeGreaterThan(25000); // positive NPV
    expect(loan.getEvaluatedValue(1, 3, 4) as number).toBeGreaterThan(0.15); // IRR > 15%
    loan.destroy();

    // 2. Quarterly budget: conditional formats + SUMIFS + cross-sheet link
    const budget = new WorkbookEngine('de');
    const budgetSheets = budget.loadSheets(EXAMPLE_WORKBOOKS[1].build('de'));
    expect(budgetSheets[0].conditionalFormats?.length).toBe(3);
    expect(budget.getEvaluatedValue(1, 2, 1)).toBe(budget.getEvaluatedValue(0, 14, 3));
    budget.destroy();

    // 3. Revenue KPIs: embedded chart + STDEV + MEDIAN
    const rev = new WorkbookEngine('en');
    const revSheets = rev.loadSheets(EXAMPLE_WORKBOOKS[2].build('en'));
    expect(revSheets[0].charts?.length).toBe(1);
    expect(rev.getEvaluatedValue(0, 19, 1) as number).toBeGreaterThan(1000);
    rev.destroy();

    // 4. Product catalog: XLOOKUP + INDEX/MATCH + VLOOKUP
    const cat = new WorkbookEngine('en');
    cat.loadSheets(EXAMPLE_WORKBOOKS[3].build('en'));
    expect(cat.getEvaluatedValue(0, 13, 1)).toBe('Studio Microphone X2');
    expect(cat.getEvaluatedValue(0, 14, 1)).toBe(169);
    expect(cat.getEvaluatedValue(0, 15, 1)).toBe(74);
    expect(cat.getEvaluatedValue(0, 16, 1)).toBe(19);
    cat.destroy();

    // 5. Project schedule: DAYS + NETWORKDAYS + SUMIF
    const sched = new WorkbookEngine('de');
    sched.loadSheets(EXAMPLE_WORKBOOKS[4].build('de'));
    expect(sched.getEvaluatedValue(0, 2, 4)).toBe(4);
    expect(sched.getEvaluatedValue(0, 13, 1)).toBe(3); // Anna has 3 tasks
    sched.destroy();
  });
});
