import { describe, expect, it } from 'vitest';
import { WorkbookEngine } from '../workbookEngine';
import { buildXlsxBytes, buildOdsBytes } from './export';
import { parseWorkbookBuffer } from './workbookImport';
import { parseXlsxPageSetup, parseXlsxPrintAreas, pageSetupXml, printAreaDefinition } from './xlsxPageSetup';
import type { PageSetup } from '../../types/grid';

const SETUP: PageSetup = {
  orientation: 'portrait',
  size: 'letter',
  top: 18,
  bottom: 18,
  left: 22,
  right: 22,
  scale: 75,
  area: { minRow: 1, maxRow: 8, minCol: 0, maxCol: 4 },
};

function engineWithPage(): WorkbookEngine {
  const engine = new WorkbookEngine();
  engine.initEmpty('Ledger');
  engine.setCellInput(0, 0, 0, 'Item');
  engine.setCellInput(0, 1, 0, 'Hardware');
  engine.setPageSetup(0, SETUP);
  return engine;
}

describe('the page of a sheet in a file', () => {
  it('travels through an .xlsx with its margins, paper, scale and print area', () => {
    const engine = engineWithPage();
    const bytes = buildXlsxBytes(engine, ['Ledger']);
    const parsed = parseWorkbookBuffer(new Uint8Array(bytes).buffer, 'ledger.xlsx');
    expect(parsed[0].pageSetup).toEqual(SETUP);
    engine.destroy();
  });

  it('comes back into a sheet that keeps it after the load', () => {
    const engine = engineWithPage();
    const bytes = buildXlsxBytes(engine, ['Ledger']);
    const parsed = parseWorkbookBuffer(new Uint8Array(bytes).buffer, 'ledger.xlsx');
    const fromFile = new WorkbookEngine();
    fromFile.loadSheets(parsed);
    expect(fromFile.getSheets()[0].pageSetup).toEqual(SETUP);
    engine.destroy();
    fromFile.destroy();
  });

  it('carries a fit instead of a scale', () => {
    const engine = new WorkbookEngine();
    engine.initEmpty('Fit');
    engine.setPageSetup(0, { ...SETUP, scale: undefined, fit: 'width', area: undefined });
    const bytes = buildXlsxBytes(engine, ['Fit']);
    const parsed = parseWorkbookBuffer(new Uint8Array(bytes).buffer, 'fit.xlsx');
    expect(parsed[0].pageSetup?.fit).toBe('width');
    expect(parsed[0].pageSetup?.scale).toBeUndefined();
    engine.destroy();
  });

  it('is not carried by an .ods yet: the honest limit of the ODS export', () => {
    const engine = engineWithPage();
    const bytes = buildOdsBytes(engine, ['Ledger']);
    const parsed = parseWorkbookBuffer(new Uint8Array(bytes).buffer, 'ledger.ods');
    expect(parsed[0].pageSetup).toBeUndefined();
    engine.destroy();
  });
});

describe('the page setup parts of an .xlsx', () => {
  it('writes the margins and the paper the schema names', () => {
    const xml = pageSetupXml(SETUP);
    expect(xml).toContain('<pageMargins left="0.8661" right="0.8661" top="0.7087" bottom="0.7087"');
    expect(xml).toContain('<pageSetup paperSize="1" orientation="portrait" scale="75"/>');
  });

  it('reads back what it wrote', () => {
    const setup = parseXlsxPageSetup(pageSetupXml(SETUP));
    expect(setup).toEqual({ ...SETUP, area: undefined });
  });

  it('writes the print area as the defined name Excel keeps', () => {
    expect(printAreaDefinition('Ledger', SETUP.area)).toBe("'Ledger'!$A$2:$E$9");
    const areas = parseXlsxPrintAreas(
      '<definedNames><definedName name="_xlnm.Print_Area" localSheetId="0">\'Ledger\'!$A$2:$E$9</definedName></definedNames>'
    );
    expect(areas.get(0)).toEqual({ minRow: 1, maxRow: 8, minCol: 0, maxCol: 4 });
  });

  it('escapes a quote in the sheet name of the area', () => {
    expect(printAreaDefinition("O'Brien", { minRow: 0, maxRow: 0, minCol: 0, maxCol: 0 })).toBe(
      "'O''Brien'!$A$1:$A$1"
    );
  });

  it('defaults an omitted or default orientation to portrait like Excel', () => {
    const marginsOnly = parseXlsxPageSetup(
      '<pageMargins left="0.75" right="0.75" top="1" bottom="1" header="0.5" footer="0.5"/>'
    );
    expect(marginsOnly?.orientation).toBe('portrait');
    expect(parseXlsxPageSetup('<pageSetup paperSize="9"/>')?.orientation).toBe('portrait');
    expect(parseXlsxPageSetup('<pageSetup paperSize="9" orientation="default"/>')?.orientation).toBe('portrait');
    expect(parseXlsxPageSetup('<pageSetup paperSize="9" orientation="landscape"/>')?.orientation).toBe('landscape');
  });
});
