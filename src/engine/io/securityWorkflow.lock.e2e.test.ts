// Guided end-to-end security workflow for the lock of a sheet, the bound of the history, the request
// limit of the deploy and the app without an account (#112-#114). The import, restore and export
// workflow of the batches before stands in securityWorkflow.e2e.test.ts.

import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { setKeepEnabled } from '../../core/keepSetting';
import { createLocalSessionStore, type WorkbookSnapshot } from '../../core/sessionStore';
import type { CellRange } from '../../types/grid';
import { MAX_UNDO_STEPS } from '../limits';
import { DATA, definition, grid } from '../pivot/pivotSheetFixture';
import { ProtectedSheetError } from '../protection';
import { WorkbookEngine } from '../workbookEngine';

const range = (minRow: number, minCol: number, maxRow: number, maxCol: number): CellRange => ({
  start: { row: minRow, col: minCol },
  end: { row: maxRow, col: maxCol },
});
const place = (row: number, col: number) => ({ minRow: row, maxRow: row, minCol: col, maxCol: col });
/** A copy of one cell that holds the given look. */
const copy = (style: Record<string, unknown>) => ({
  rows: 1,
  cols: 1,
  origin: { row: 0, col: 0 },
  cells: [[{ raw: 'x', style }]],
});
const FORMATS = { mode: 'formats', transpose: false } as const;

describe('guided E2E security workflow (#112-#114)', () => {
  it('holds the lock against every way around it, bounds the history, and keeps the app without an account', async () => {
    // 1. A workbook with a pivot and an open cell; its source sheet and the pivot sheet are locked (#112).
    const engine = new WorkbookEngine('en');
    engine.loadSheets([{ name: 'Data', data: DATA }, { name: 'Notes', data: [['free']] }]);
    engine.pivots.insert('Pivot', definition());
    engine.mergeRange(0, range(5, 0, 5, 1));
    engine.updateRangeStyle(0, range(1, 1, 1, 1), { locked: false });
    engine.setSheetProtection(0, { enabled: true });
    engine.setSheetProtection(2, { enabled: true });
    const pivotBefore = grid(engine, 2, 4, 3);

    // 2. Every way around the lock is refused before anything is written.
    const refused = [
      () => engine.pivots.refresh(2),
      () => engine.deleteSheet(0),
      () => engine.unmergeRange(0, range(5, 0, 5, 1)),
      () => engine.setCellInput(0, 0, 0, 'x'),
    ];
    for (const write of refused) expect(write).toThrow(ProtectedSheetError);
    expect(engine.getSheets().map((sheet) => sheet.name)).toEqual(['Data', 'Notes', 'Pivot']);
    expect(grid(engine, 2, 4, 3)).toEqual(pivotBefore);
    expect(engine.getSheets()[0].merges).toHaveLength(1);

    // 3. A paste of the look lands on the locked sheet and leaves the lock of each cell as it was.
    engine.pastePayload(0, place(0, 0), copy({ locked: false, fillColor: 'FFEEAA' }), FORMATS);
    engine.pastePayload(0, place(1, 1), copy({ bold: true }), FORMATS);
    expect(engine.getSheets()[0].styles['0:0']).toEqual({ fillColor: 'FFEEAA' });
    expect(() => engine.setCellInput(0, 0, 0, 'x')).toThrow(ProtectedSheetError);
    engine.setCellInput(0, 1, 1, '90');
    expect(engine.getEvaluatedValue(0, 1, 1)).toBe(90);

    // 4. Opened again, the sheet takes the refresh and the deletion it refused.
    engine.setSheetProtection(0);
    engine.setSheetProtection(2);
    engine.pivots.refresh(2);
    engine.unmergeRange(0, range(5, 0, 5, 1));
    engine.deleteSheet(1);
    expect(engine.getSheets().map((sheet) => sheet.name)).toEqual(['Data', 'Pivot']);
    expect(engine.getSheets()[0].merges).toHaveLength(0);

    // 5. Rapid steps do not grow the history without end: the last hundred are kept, no more (#113).
    for (let step = 0; step < MAX_UNDO_STEPS + 30; step += 1) engine.setCellInput(0, 0, 0, String(step));
    let undone = 0;
    while (engine.canUndo()) {
      engine.undo();
      undone += 1;
    }
    expect(undone).toBe(MAX_UNDO_STEPS);
    engine.destroy();

    // 6. The deploy answers a flood with 429, and the page talks to no host but itself (#113, #114).
    const read = (file: string): string =>
      readFileSync(join(process.cwd(), file), 'utf8').replace(/\r\n/g, '\n');
    const nginx = read('deploy/nginx.conf');
    expect(nginx).toMatch(/^limit_req_zone \$binary_remote_addr zone=([\w-]+):\d+[mk] rate=\d+r\/s;$/m);
    expect(nginx).toMatch(/^\s*limit_req zone=\w+ burst=\d+ nodelay;$/m);
    expect(nginx).toContain('limit_req_status 429;');
    for (const policy of [read('index.html'), nginx]) {
      expect((policy.match(/connect-src ([^;]*);/)?.[1] ?? '').split(/\s+/).filter(Boolean)).toEqual([
        "'self'",
      ]);
    }

    // 7. The app has no account: the only session it keeps is the local copy, and that is not written
    //    without the user's go-ahead (#114).
    const written: string[] = [];
    const held = new Map<string, string>();
    const storage = {
      getItem: (key: string) => held.get(key) ?? null,
      setItem: (key: string, value: string) => {
        written.push(key);
        held.set(key, value);
      },
      removeItem: (key: string) => {
        held.delete(key);
      },
    } as unknown as Storage;
    const original = Object.getOwnPropertyDescriptor(globalThis, 'localStorage');
    const storageKey = 'opengrid:e2e:no-account';
    try {
      Object.defineProperty(globalThis, 'localStorage', { value: storage, configurable: true });
      setKeepEnabled(false);
      const store = createLocalSessionStore<WorkbookSnapshot>({
        app: 'opengrid',
        schemaVersion: 1,
        storageKey,
      });
      await store.save('kept?', { sheets: [] } as unknown as WorkbookSnapshot);
      expect(written).toEqual([]);
      setKeepEnabled(true);
      await store.save('kept', { sheets: [] } as unknown as WorkbookSnapshot);
      expect(written).toEqual(['opengrid:keepLocalCopy', storageKey]);
    } finally {
      if (original) Object.defineProperty(globalThis, 'localStorage', original);
      else Reflect.deleteProperty(globalThis, 'localStorage');
    }
  });
});
