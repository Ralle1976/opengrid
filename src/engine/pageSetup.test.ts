import { describe, expect, it } from 'vitest';
import { WorkbookEngine } from './workbookEngine';
import {
  DEFAULT_PAGE_SETUP,
  MAX_MARGIN_MM,
  MAX_SCALE,
  MIN_SCALE,
  pageSetupCss,
  paperSizeMm,
  printScalePercent,
  sanitizePageSetup,
} from './pageSetup';
import type { PageSetup } from '../types/grid';

const sheet = (engine: WorkbookEngine) => engine.getSheets()[0];

describe('the page a sheet prints on', () => {
  it('clamps margins, scale and the print area to what a sheet can hold', () => {
    const clean = sanitizePageSetup(
      {
        orientation: 'portrait',
        size: 'letter',
        top: -5,
        bottom: MAX_MARGIN_MM + 20,
        left: 10.4,
        right: 9.6,
        scale: 900,
        area: { minRow: -4, maxRow: 9_999, minCol: 2, maxCol: -1 },
      },
      { rows: 60, cols: 20 }
    );
    expect(clean).toBeDefined();
    expect(clean!.top).toBe(0);
    expect(clean!.bottom).toBe(MAX_MARGIN_MM);
    expect(clean!.left).toBe(10);
    expect(clean!.right).toBe(10);
    expect(clean!.scale).toBe(MAX_SCALE);
    expect(clean!.area).toEqual({ minRow: 0, maxRow: 59, minCol: 0, maxCol: 2 });
  });

  it('keeps a fit over a scale the same setup names', () => {
    const clean = sanitizePageSetup(
      { orientation: 'portrait', size: 'a4', top: 12, bottom: 12, left: 10, right: 10, fit: 'width', scale: 40 },
      { rows: 60, cols: 20 }
    );
    expect(clean!.fit).toBe('width');
    expect(clean!.scale).toBeUndefined();
  });

  it('turns the paper for a landscape page', () => {
    expect(paperSizeMm({ ...DEFAULT_PAGE_SETUP, orientation: 'landscape' })).toEqual({ width: 297, height: 210 });
    expect(paperSizeMm({ ...DEFAULT_PAGE_SETUP, orientation: 'portrait' })).toEqual({ width: 210, height: 297 });
  });

  it('writes the @page rule and scales the table for a fit', () => {
    const engine = new WorkbookEngine();
    engine.initEmpty('Print');
    const target = sheet(engine);
    const setup: PageSetup = { orientation: 'portrait', size: 'a4', top: 20, bottom: 20, left: 15, right: 15, fit: 'width' };
    const css = pageSetupCss(setup, target);
    expect(css).toContain('@media print');
    expect(css).toContain('@page { size: 210mm 297mm; margin: 20mm 15mm 20mm 15mm; }');
    expect(css).toContain('.og-grid-table { zoom: ');

    const plain = pageSetupCss({ ...DEFAULT_PAGE_SETUP, scale: 100 }, target);
    expect(plain).not.toContain('zoom');
    expect(plain).toContain('size: 297mm 210mm');
    engine.destroy();
  });

  it('fits a wide sheet to the width with a smaller scale than to a whole page', () => {
    const engine = new WorkbookEngine();
    engine.initEmpty('Wide');
    const target = sheet(engine);
    // Twenty columns of 112px are wider than a portrait A4 page, so fitting the width shrinks.
    const portrait: PageSetup = { ...DEFAULT_PAGE_SETUP, orientation: 'portrait' };
    const width = printScalePercent({ ...portrait, fit: 'width' }, target);
    expect(width).toBeGreaterThanOrEqual(MIN_SCALE);
    expect(width).toBeLessThan(100);
    const page = printScalePercent({ ...portrait, fit: 'page' }, target);
    expect(page).toBeLessThanOrEqual(width);
    engine.destroy();
  });
});

describe('the page setup of a sheet in the engine', () => {
  it('is one step of the history and comes back with an undo', () => {
    const engine = new WorkbookEngine();
    engine.initEmpty('Print');
    const setup: PageSetup = { orientation: 'portrait', size: 'letter', top: 8, bottom: 8, left: 8, right: 8, scale: 80 };
    const sheets = engine.setPageSetup(0, setup);
    expect(sheets[0].pageSetup).toEqual(setup);
    engine.undo();
    expect(engine.getSheets()[0].pageSetup).toBeUndefined();
    engine.destroy();
  });

  it('hands out a copy: a change of it by a caller does not reach the sheet', () => {
    const engine = new WorkbookEngine();
    engine.initEmpty('Print');
    const sheets = engine.setPageSetup(0, { ...DEFAULT_PAGE_SETUP, area: { minRow: 0, maxRow: 3, minCol: 0, maxCol: 2 } });
    sheets[0].pageSetup!.area!.maxRow = 99;
    expect(engine.getSheets()[0].pageSetup!.area!.maxRow).toBe(3);
    engine.destroy();
  });
});
