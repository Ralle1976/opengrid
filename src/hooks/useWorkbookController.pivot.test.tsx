import { act, render } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { WorkbookEngine } from '../engine/workbookEngine';
import { I18nProvider, useI18n } from '../i18n/I18nContext';
import { useWorkbookController } from './useWorkbookController';

// The pivot as the workbench wires it: the words the controller hands the engine, and the copy
// of the workbook it keeps for the next start. The form is filled through its state, the way
// its lists fill it.

// Region, Product, Amount
const DATA = [
  ['West', 'Apple', 10],
  ['West', 'Pear', 20],
  ['East', 'Apple', 30],
];

/** The table of the pivot over DATA, with both totals switched on, in German. */
const GERMAN_TABLE = [
  ['Region', 'Summe von Amount', null, null],
  [null, 'Apple', 'Pear', 'Gesamt'],
  ['East', 30, 0, 30],
  ['West', 10, 20, 30],
  ['Gesamt', 40, 20, 60],
];
/** The same table after West's pears grew from 20 to 70. */
const GROWN = [
  ...GERMAN_TABLE.slice(0, 3),
  ['West', 10, 70, 80],
  ['Gesamt', 40, 70, 110],
];

const engines: WorkbookEngine[] = [];
let mounted: ReturnType<typeof render> | null = null;
let ctrl: ReturnType<typeof useWorkbookController> | null = null;

function Probe() {
  const { locale, t } = useI18n();
  ctrl = useWorkbookController({ locale, t });
  return null;
}

/** Mounts the workbench with its interface in German, over the copy it kept or the sample. */
function mountWorkbench(): void {
  window.localStorage.setItem('opengrid:locale', 'de');
  mounted = render(
    <I18nProvider>
      <Probe />
    </I18nProvider>
  );
  engines.push(ctrl!.engine);
}

/** Mounts the workbench over the sample, and types the data over the first block of its first sheet. */
function openWorkbench(): string {
  mountWorkbench();
  const { engine } = ctrl!;
  [['Region', 'Product', 'Amount'], ...DATA].forEach((line, row) =>
    line.forEach((value, col) => engine.setCellInput(0, row, col, String(value)))
  );
  return engine.getSheets()[0].name;
}

/** Fills the form the way its lists do, and builds the pivot with both totals switched on. */
function buildPivot(sheetName: string): void {
  act(() => {
    ctrl!.openPivotDialog();
  });
  act(() => {
    ctrl!.setPivotDialog({
      ...ctrl!.pivotDialog!,
      source: `${sheetName}!A1:C4`,
      rowFields: [{ col: 0, name: 'Region', agg: 'sum' }],
      columnFields: [{ col: 1, name: 'Product', agg: 'sum' }],
      valueFields: [{ col: 2, name: 'Amount', agg: 'sum' }],
      totalsRows: true,
      totalsColumns: true,
    });
  });
  act(() => {
    ctrl!.handleCreatePivot();
  });
}

/** What the cells of a sheet hold, as the grid reads the value of them. */
const table = (engine: WorkbookEngine, sheetIndex: number): unknown[][] =>
  Array.from({ length: 5 }, (_, row) =>
    Array.from({ length: 4 }, (_, col) => engine.getEvaluatedValue(sheetIndex, row, col))
  );

beforeEach(() => {
  window.localStorage.clear();
});

afterEach(() => {
  window.localStorage.clear();
  engines.splice(0).forEach((engine) => engine.destroy());
  ctrl = null;
  mounted = null;
});

describe('the pivot the workbench builds', () => {
  it('speaks the language of the interface, on building the sheet and on building it again', () => {
    buildPivot(openWorkbench());
    // Building the pivot goes to the sheet it made.
    const pivotAt = ctrl!.activeSheetIndex;
    expect(ctrl!.engine.getSheets()[pivotAt].name).toBe('Pivot');

    // The words no cell of the source spells come from the catalogue, not from the engine.
    expect(table(ctrl!.engine, pivotAt)).toEqual(GERMAN_TABLE);

    act(() => {
      ctrl!.engine.setCellInput(0, 2, 2, '70');
      ctrl!.refreshPivot(pivotAt);
    });
    expect(table(ctrl!.engine, pivotAt)).toEqual(GROWN);
  });

  it('keeps the definition in the kept local copy, so the next start offers the refresh', async () => {
    // Keeping a local copy is the user's choice; the test turns it on for the persistence it checks.
    window.localStorage.setItem('opengrid:keepLocalCopy', '1');
    buildPivot(openWorkbench());
    const pivotAt = ctrl!.activeSheetIndex;

    // The copy is written the way the session writes it after a change, and read by the next start.
    await act(async () => {
      await ctrl!.sessionStore.save('Ledger', ctrl!.getSnapshot().workbook);
    });
    mounted!.unmount();
    mountWorkbench();

    // The next start stands on the sheet of the pivot, as the copy says, and offers the refresh.
    expect(ctrl!.activeSheetIndex).toBe(pivotAt);
    expect(ctrl!.getPivotRefreshDisabled()).toBe(false);
    expect(table(ctrl!.engine, pivotAt)).toEqual(GERMAN_TABLE);

    act(() => {
      ctrl!.engine.setCellInput(0, 2, 2, '70');
      ctrl!.refreshPivot(pivotAt);
    });
    expect(table(ctrl!.engine, pivotAt)).toEqual(GROWN);
  });

  it('builds AVG/MIN/MAX pivot with currencyEur format and refreshes directly from the source sheet', () => {
    const sheetName = openWorkbench();
    act(() => {
      ctrl!.openPivotDialog();
    });
    act(() => {
      ctrl!.setPivotDialog({
        ...ctrl!.pivotDialog!,
        source: `${sheetName}!A1:C4`,
        rowFields: [{ col: 0, name: 'Region', agg: 'sum' }],
        columnFields: [],
        valueFields: [
          { col: 2, name: 'Amount', agg: 'average' },
          { col: 2, name: 'Amount', agg: 'min' },
          { col: 2, name: 'Amount', agg: 'max' },
        ],
        totalsRows: true,
        totalsColumns: false,
        valueFormat: 'currencyEur',
      });
    });
    act(() => {
      ctrl!.handleCreatePivot();
    });

    const pivotAt = ctrl!.activeSheetIndex;
    const pivotSheet = ctrl!.engine.getSheets()[pivotAt];
    expect(pivotSheet.pivot?.valueFormat).toBe('currencyEur');
    expect(pivotSheet.styles['1:1']).toEqual({ numFmt: 'currency', currencyCode: 'EUR' });
    expect(ctrl!.engine.getEvaluatedValue(pivotAt, 2, 1)).toBe(15); // West AVG(10, 20)
    expect(ctrl!.engine.getEvaluatedValue(pivotAt, 2, 2)).toBe(10); // West MIN
    expect(ctrl!.engine.getEvaluatedValue(pivotAt, 2, 3)).toBe(20); // West MAX

    // Navigate back to source sheet and edit Pear 20 -> 50; refresh from source sheet index 0
    act(() => {
      ctrl!.handleSelectSheet(0);
      ctrl!.engine.setCellInput(0, 2, 2, '50');
    });
    expect(ctrl!.getPivotRefreshDisabled()).toBe(false);
    act(() => {
      ctrl!.refreshPivot(0);
    });
    expect(ctrl!.engine.getEvaluatedValue(pivotAt, 2, 1)).toBe(30); // West AVG(10, 50)
    expect(ctrl!.engine.getEvaluatedValue(pivotAt, 2, 3)).toBe(50); // West MAX
    expect(ctrl!.engine.getSheets()[pivotAt].styles['2:1']).toEqual({
      numFmt: 'currency',
      currencyCode: 'EUR',
    });
  });
});
