import { WorkbookEngine } from '../workbookEngine';

/**
 * The sheet a feature file is written from: a small table with the filter set to the
 * shown states and two rules that paint the amounts and the states.
 */
export function engineWithFeatures(): WorkbookEngine {
  const engine = new WorkbookEngine();
  engine.loadSheets([
    {
      name: 'Data',
      data: [
        ['Region', 'Amount', 'State'],
        ['North', 120, 'open'],
        ['South', 80, 'closed'],
        ['East', 200, 'open'],
      ],
    },
  ]);
  engine.setAutoFilter(0, { minRow: 0, maxRow: 3, minCol: 0, maxCol: 2 });
  engine.setColumnFilterValues(0, 2, ['open']);
  engine.addConditionalRule(0, {
    id: 'rule-1',
    minRow: 1,
    maxRow: 3,
    minCol: 1,
    maxCol: 1,
    kind: 'cellValue',
    operator: 'greaterThan',
    value: '100',
    fillColor: 'FFC7CE',
    fontColor: '9C0006',
  });
  engine.addConditionalRule(0, {
    id: 'rule-2',
    minRow: 1,
    maxRow: 3,
    minCol: 2,
    maxCol: 2,
    kind: 'textContains',
    operator: 'greaterThan',
    value: 'open',
    fillColor: 'C6EFCE',
  });
  return engine;
}
