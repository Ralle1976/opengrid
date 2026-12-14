// A pivot beside what shares its sheet: the charts and the sheet-scoped names that
// stand in the same part of the package, and the kept local copy that brings the
// pivot back or leaves it out.

import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { setKeepEnabled } from '../../core/keepSetting';
import { createWorkbookSessionStore } from '../../core/sessionStore';
import { openAtStart, restoreSnapshot, snapshotOfWorkbook } from '../../hooks/sessionRestore';
import { WorkbookEngine } from '../workbookEngine';
import { parseWorkbookFile } from './workbookImport';
import { toBuffer } from './testFixtures';
import type { FileFormat } from './pivotRoundtripFixture';
import { BOUNDS, CHART_EXT, FILES, PIVOT_EXT, REFRESHED, STORED, TABLE, cursor, engines, grid, withPivot } from './pivotRoundtripFixture';
import { readZipEntry } from './testFixtures';

describe('a pivot beside the charts and the names of its sheet', () => {
  it.each<FileFormat>(FILES)(
    'stands in the same part of an .$format file, and each comes back',
    ({ build, file, part, format }) => {
      const engine = withPivot();
      const range = { kind: 'bar' as const, title: 'The table', minRow: 0, maxRow: 2, minCol: 0, maxCol: 2 };
      engine.addChart(1, range);
      engine.addChart(0, { ...range, title: 'The source' });
      const pivotSheet = engine.getSheets()[1];
      engine.names.define({ name: 'Grand', expression: 'D5', sheetId: pivotSheet.id, contextSheetId: pivotSheet.id });
      const parsed = parseWorkbookFile(toBuffer(build(engine, ['Data', 'Pivot'])), file);

      const xml = readZipEntry(build(engine, ['Data', 'Pivot']), part);
      if (format === 'xlsx') {
        // One list of extensions on the worksheet: the chart's entry, then the pivot's.
        expect(xml.match(/<extLst>/g)).toHaveLength(1);
        expect(xml.indexOf(CHART_EXT)).toBeLessThan(xml.indexOf(PIVOT_EXT));
        expect(xml.indexOf(PIVOT_EXT)).toBeLessThan(xml.indexOf('</extLst></worksheet>'));
      } else {
        // Inside the table of the sheet, behind its rows: the charts, then the name, then the pivot.
        expect(xml.indexOf('<og:charts')).toBeLessThan(xml.indexOf('table:named-expressions'));
        expect(xml.indexOf('table:named-expressions')).toBeLessThan(xml.indexOf('<og:pivots'));
      }

      const reopened = new WorkbookEngine();
      engines.push(reopened);
      reopened.loadWorkbook(parsed.sheets, parsed.definedNames);
      expect(reopened.getSheets()[1].pivot).toEqual(STORED);
      expect(reopened.chartsOf(1).map((chart) => chart.title)).toEqual(['The table']);
      expect(reopened.chartsOf(0).map((chart) => chart.title)).toEqual(['The source']);
      expect(reopened.names.list()).toEqual(
        expect.arrayContaining([expect.objectContaining({ name: 'Grand', sheetIndex: 1 })])
      );
      expect(grid(reopened, 1, 5, 4)).toEqual(TABLE);
    }
  );
});

describe('a pivot in the kept local copy', () => {
  beforeEach(() => {
    window.localStorage.clear();
    setKeepEnabled(true);
  });

  afterEach(() => {
    window.localStorage.clear();
  });

  it('is back when the grid opens the next time, and its table is built again from its source', async () => {
    const engine = withPivot();
    const store = createWorkbookSessionStore();
    await store.save('Pivot', snapshotOfWorkbook(engine, cursor));

    const start = openAtStart(store, 'en');
    engines.push(start.engine);

    expect(start.notice).toBeNull();
    expect(start.engine.getSheets().map((sheet) => sheet.pivot)).toEqual([undefined, STORED]);
    expect(grid(start.engine, 1, 5, 4)).toEqual(TABLE);
    start.engine.setCellInput(0, 1, 2, '70');
    start.engine.pivots.refresh(1);
    expect(grid(start.engine, 1, 5, 4)).toEqual(REFRESHED);
  });

  it('is left out of a copy an earlier version saved, and the sheet comes back as plain values', () => {
    const snapshot = snapshotOfWorkbook(withPivot(), cursor);
    // The copy this build's forerunner wrote: the table of the pivot, and nothing that says so.
    for (const sheet of snapshot.sheets) delete sheet.pivot;
    const engine = new WorkbookEngine();
    engines.push(engine);
    restoreSnapshot(engine, JSON.parse(JSON.stringify(snapshot)));

    expect(engine.getSheets()[1].pivot).toBeUndefined();
    expect(grid(engine, 1, 5, 4)).toEqual(TABLE);
    expect(() => engine.pivots.refresh(1)).toThrow('is not the target of a pivot');
  });

  it('is left out when the copy spells it wrong, and the sheet comes back as it is', () => {
    const snapshot = snapshotOfWorkbook(withPivot(), cursor);
    const wrong: unknown[] = [
      { ...STORED, version: 2 },
      { ...STORED, values: [] },
      { ...STORED, columns: [0, 1] },
      { ...STORED, rows: [], columns: [] },
      { ...STORED, source: { ...STORED.source, sheetName: '' } },
      { ...STORED, source: { ...STORED.source, bounds: { ...BOUNDS, maxRow: 'many' } } },
      { ...STORED, values: [{ col: 2, agg: 'median' }] },
      'not a pivot',
    ];

    for (const pivot of wrong) {
      const kept = { ...snapshot, sheets: [snapshot.sheets[0], { ...snapshot.sheets[1], pivot }] };
      const engine = new WorkbookEngine();
      engines.push(engine);
      restoreSnapshot(engine, JSON.parse(JSON.stringify(kept)));

      expect(engine.getSheets()[1].pivot).toBeUndefined();
      expect(grid(engine, 1, 5, 4)).toEqual(TABLE);
      // Nothing stands on the sheet to refresh: the grid tells so, and no cell is touched.
      expect(() => engine.pivots.refresh(1)).toThrow('is not the target of a pivot');
      expect(engine.canUndo()).toBe(false);
    }
  });
});