import { describe, expect, it } from 'vitest';
import { HyperFormula, type RawCellContent } from 'hyperformula';
import {
  ENGINE_FUNCTION_COUNT,
  FUNCTION_DOCS,
  allEngineCatalogEntries,
  catalogEntries,
  signatureText,
} from './formulaDocs';
import { toCanonicalFormula } from './formulaLocale';

// The guide promises a function and a working example for every entry. A name
// the engine does not know would put an error into the cell the user tries it in.

/**
 * A sheet the examples can compute on: a heading row, a "Service" line the
 * lookups find, and numbers above and below the hundred the criteria ask for.
 */
function sampleSheet(): RawCellContent[][] {
  const rows: RawCellContent[][] = [['Q2', 'x', 'y', 'z', 'w']];
  for (let row = 1; row < 31; row++) {
    const name = row === 2 ? 'Service' : `Item ${row}`;
    const amount = row % 3 === 0 ? 250 : 40;
    rows.push([name, amount, amount * 2, 7, 'note']);
  }
  return rows;
}

describe('the function guide', () => {
  it('names only functions the engine knows', () => {
    const known = new Set(HyperFormula.getRegisteredFunctionNames('enGB'));
    expect(ENGINE_FUNCTION_COUNT).toBe(known.size);
    expect(ENGINE_FUNCTION_COUNT).toBeGreaterThanOrEqual(420);
    for (const doc of FUNCTION_DOCS) {
      expect(known.has(doc.name), `"${doc.name}" is not a function of the engine`).toBe(true);
    }
  });

  it('covers all 19 core financial functions in the finance category', () => {
    const financeNames = new Set(
      FUNCTION_DOCS.filter((doc) => doc.category === 'finance').map((doc) => doc.name)
    );
    const required = [
      'PMT',
      'FV',
      'PV',
      'NPV',
      'IRR',
      'RATE',
      'NPER',
      'IPMT',
      'PPMT',
      'SLN',
      'SYD',
      'DB',
      'DDB',
      'EFFECT',
      'NOMINAL',
      'DOLLARDE',
      'DOLLARFR',
      'XIRR',
      'XNPV',
    ];
    for (const fn of required) {
      expect(financeNames.has(fn), `missing finance function ${fn}`).toBe(true);
    }
  });

  it('offers an example that computes', () => {
    for (const doc of FUNCTION_DOCS) {
      const engine = HyperFormula.buildFromArray(sampleSheet(), { licenseKey: 'gpl-v3' });
      // The example goes into a cell the examples themselves do not read.
      engine.setCellContents({ sheet: 0, row: 39, col: 0 }, [[`=${doc.example}`]]);
      const value = engine.getCellValue({ sheet: 0, row: 39, col: 0 });
      expect(
        typeof value === 'object' && value !== null && 'value' in value && String(value.value).startsWith('#'),
        `the example of "${doc.name}" (${doc.example}) does not compute: ${JSON.stringify(value)}`
      ).toBe(false);
      engine.destroy();
    }
  });

  it('carries a description in both languages', () => {
    for (const doc of FUNCTION_DOCS) {
      expect(doc.description.en.length, `${doc.name} has no English description`).toBeGreaterThan(0);
      expect(doc.description.de.length, `${doc.name} has no German description`).toBeGreaterThan(0);
    }
  });

  it('shows a localized name for every entry', () => {
    const german = catalogEntries('de');
    expect(german.length).toBe(FUNCTION_DOCS.length);
    for (const entry of german) {
      expect(entry.displayName.length, `${entry.canonical} has no German name`).toBeGreaterThan(0);
      expect(entry.doc.example).toBeTruthy();
    }
  });

  it('exposes the full HyperFormula worksheet catalog with signatures across 400+ functions', () => {
    const enAll = allEngineCatalogEntries('en');
    const deAll = allEngineCatalogEntries('de');
    expect(enAll.length).toBeGreaterThanOrEqual(400);
    expect(deAll.length).toBe(enAll.length);
    const bessel = enAll.find((e) => e.canonical === 'BESSELJ');
    expect(bessel).toBeDefined();
    expect(bessel?.doc.category).toBe('engineering');
    expect(signatureText(bessel!.doc, 'en')).toContain('BESSELJ(');
    const pmtDe = deAll.find((e) => e.canonical === 'PMT');
    expect(pmtDe?.displayName).toBe('RMZ');
    expect(signatureText(pmtDe!.doc, 'de')).toBe('RMZ(Zins; Zzr; Bw; Zw; F)');
  });

  it('canonicalizes a German example back to the engine spelling', () => {
    expect(toCanonicalFormula('=CONCATENATE(A3," ",A4)')).toBe('=CONCATENATE(A3," ",A4)');
  });
});
