import { describe, expect, it } from 'vitest';
import { dateToSerial } from './dateFormat';
import { WorkbookEngine } from './workbookEngine';

/**
 * Deterministic mathematical parity proof verifying OpenGrid's WorkbookEngine
 * (HyperFormula 3.x DAG) against analytical Excel/Calc reference calculations
 * across Financial, Lookup, Statistical, and Date functions in both EN and DE.
 */

function evalFormula(
  formula: string,
  setup?: (engine: WorkbookEngine) => void,
  locale: 'en' | 'de' = 'en'
): unknown {
  const engine = new WorkbookEngine(locale);
  engine.initEmpty('Proof');
  try {
    if (setup) setup(engine);
    engine.setCellInput(0, 19, 0, formula); // A20
    return engine.getEvaluatedValue(0, 19, 0);
  } finally {
    engine.destroy();
  }
}

describe('Excel/Calc mathematical formula parity proof', () => {
  it('computes exact annuity and loan amortization formulas (PMT, IPMT, PPMT, FV, PV, RATE, NPER)', () => {
    const rate = 0.045 / 12;
    const nper = 360;
    const pv = 200_000;
    const analyticalPmt = -(pv * rate) / (1 - Math.pow(1 + rate, -nper));

    const pmt = evalFormula(`=PMT(0.045/12,360,200000)`) as number;
    expect(pmt).toBeCloseTo(analyticalPmt, 6);

    // Month 1, 12, and 180 interest + principal decomposition: IPMT + PPMT === PMT
    for (const period of [1, 12, 180]) {
      const ipmt = evalFormula(`=IPMT(0.045/12,${period},360,200000)`) as number;
      const ppmt = evalFormula(`=PPMT(0.045/12,${period},360,200000)`) as number;
      expect(ipmt + ppmt).toBeCloseTo(pmt, 6);
    }

    // Period 1 interest must equal -pv * rate
    expect(evalFormula(`=IPMT(0.045/12,1,360,200000)`)).toBeCloseTo(-pv * rate, 6);

    // FV of monthly -500 deposit at 6% APR over 10 years: 500 * ((1+r)^n - 1) / r
    const rSave = 0.06 / 12;
    const nSave = 120;
    const analyticalFv = 500 * ((Math.pow(1 + rSave, nSave) - 1) / rSave);
    expect(evalFormula(`=FV(0.06/12,120,-500)`)).toBeCloseTo(analyticalFv, 6);

    // PV inverse of PMT: PV of receiving |pmt| over 360 months at 4.5% equals 200,000
    expect(evalFormula(`=PV(0.045/12,360,${pmt})`)).toBeCloseTo(pv, 4);

    // RATE & NPER round-trip
    expect(evalFormula(`=RATE(360,${pmt},200000)`)).toBeCloseTo(rate, 7);
    expect(evalFormula(`=NPER(0.045/12,${pmt},200000)`)).toBeCloseTo(360, 5);
  });

  it('computes NPV, IRR, XNPV, XIRR, SLN, DDB, and EFFECT against exact financial math', () => {
    // Periodic NPV: sum_{t=1..4} CF_t / (1 + 0.08)^t
    const flows = [3000, 4000, 5000, 6000];
    const analyticalNpv = flows.reduce((acc, cf, i) => acc + cf / Math.pow(1.08, i + 1), 0);
    expect(evalFormula(`=NPV(0.08,3000,4000,5000,6000)`)).toBeCloseTo(analyticalNpv, 6);

    // IRR check: NPV at returned IRR equals 0
    const irr = evalFormula(`=IRR(A1:A5)`, (engine) => {
      [-10000, 3000, 3500, 4000, 4500].forEach((v, r) => engine.setCellInput(0, r, 0, String(v)));
    }) as number;
    const npvAtIrr = [-10000, 3000, 3500, 4000, 4500].reduce(
      (acc, cf, t) => acc + cf / Math.pow(1 + irr, t),
      0
    );
    expect(npvAtIrr).toBeCloseTo(0, 5);

    // Irregular cash flows: XIRR & XNPV
    const d0 = dateToSerial(new Date(Date.UTC(2026, 0, 1)));
    const d1 = dateToSerial(new Date(Date.UTC(2026, 6, 2))); // +182 days
    const d2 = dateToSerial(new Date(Date.UTC(2027, 0, 1))); // +365 days
    const analyticalXnpv =
      -10000 +
      5500 / Math.pow(1.09, (d1 - d0) / 365) +
      6000 / Math.pow(1.09, (d2 - d0) / 365);

    const xnpv = evalFormula(`=XNPV(0.09,A1:A3,B1:B3)`, (engine) => {
      [-10000, 5500, 6000].forEach((v, r) => engine.setCellInput(0, r, 0, String(v)));
      [d0, d1, d2].forEach((d, r) => engine.setCellInput(0, r, 1, String(d)));
    }) as number;
    expect(xnpv).toBeCloseTo(analyticalXnpv, 6);

    const xirr = evalFormula(`=XIRR(A1:A3,B1:B3)`, (engine) => {
      [-10000, 5500, 6000].forEach((v, r) => engine.setCellInput(0, r, 0, String(v)));
      [d0, d1, d2].forEach((d, r) => engine.setCellInput(0, r, 1, String(d)));
    }) as number;
    const xnpvAtXirr =
      -10000 +
      5500 / Math.pow(1 + xirr, (d1 - d0) / 365) +
      6000 / Math.pow(1 + xirr, (d2 - d0) / 365);
    expect(xnpvAtXirr).toBeCloseTo(0, 5);

    // Depreciation & Interest conversion
    expect(evalFormula(`=SLN(12000,2000,5)`)).toBe(2000);
    expect(evalFormula(`=DDB(10000,1000,5,1)`)).toBe(4000);
    expect(evalFormula(`=EFFECT(0.12,12)`)).toBeCloseTo(Math.pow(1 + 0.12 / 12, 12) - 1, 8);
  });

  it('computes XLOOKUP, SUMIFS, and INDEX/MATCH accurately across structured tables', () => {
    const seedCatalog = (engine: WorkbookEngine) => {
      const rows: [string, string, number, string][] = [
        ['SKU-101', 'Hardware', 1200, 'EU'],
        ['SKU-102', 'Cloud', 850, 'EU'],
        ['SKU-103', 'Hardware', 450, 'US'],
        ['SKU-104', 'Cloud', 1900, 'EU'],
        ['SKU-105', 'Support', 620, 'US'],
      ];
      rows.forEach((row, r) =>
        row.forEach((val, c) => engine.setCellInput(0, r, c, String(val)))
      );
    };

    expect(evalFormula(`=XLOOKUP("SKU-104",A1:A5,C1:C5)`, seedCatalog)).toBe(1900);
    expect(evalFormula(`=XLOOKUP("SKU-999",A1:A5,C1:C5,"Missing")`, seedCatalog)).toBe('Missing');
    expect(evalFormula(`=SUMIFS(C1:C5,B1:B5,"Cloud",D1:D5,"EU")`, seedCatalog)).toBe(2750);
    expect(evalFormula(`=INDEX(B1:C5,MATCH("SKU-103",A1:A5,0),2)`, seedCatalog)).toBe(450);
  });

  it('computes STDEV, VAR, MEDIAN, PERCENTILE, WORKDAY, and DAYS identically to Excel/Calc', () => {
    const sample = [12, 18, 22, 30, 48];
    const mean = sample.reduce((a, b) => a + b, 0) / sample.length;
    const variance = sample.reduce((acc, x) => acc + Math.pow(x - mean, 2), 0) / (sample.length - 1);
    const stdev = Math.sqrt(variance);

    const seedStats = (engine: WorkbookEngine) => {
      sample.forEach((v, r) => engine.setCellInput(0, r, 0, String(v)));
    };

    expect(evalFormula(`=VAR(A1:A5)`, seedStats)).toBeCloseTo(variance, 8);
    expect(evalFormula(`=STDEV(A1:A5)`, seedStats)).toBeCloseTo(stdev, 8);
    expect(evalFormula(`=MEDIAN(A1:A5)`, seedStats)).toBe(22);
    expect(evalFormula(`=PERCENTILE(A1:A5,0.75)`, seedStats)).toBe(30);

    // 2026-12-04 (Fri) + 3 workdays => 2026-12-09 (Wed)
    const fri = dateToSerial(new Date(Date.UTC(2026, 11, 4)));
    const wed = dateToSerial(new Date(Date.UTC(2026, 11, 9)));
    expect(evalFormula(`=WORKDAY(DATE(2026,12,4),3)`)).toBe(wed);
    expect(evalFormula(`=DAYS(DATE(2026,12,31),DATE(2026,12,1))`)).toBe(30);
    expect(evalFormula(`=NETWORKDAYS(DATE(2026,12,4),DATE(2026,12,9))`)).toBe(4);
    expect(wed - fri).toBe(5);
  });

  it('evaluates localized German financial, lookup, and statistical formulas equivalently', () => {
    const pmtDe = evalFormula(`=RMZ(0.05/12;60;-20000)`, undefined, 'de') as number;
    const pmtEn = evalFormula(`=PMT(0.05/12,60,-20000)`, undefined, 'en') as number;
    expect(pmtDe).toBeCloseTo(pmtEn, 8);

    const npvDe = evalFormula(`=NBW(0.1;-1000;300;400;500)`, undefined, 'de') as number;
    const npvEn = evalFormula(`=NPV(0.1,-1000,300,400,500)`, undefined, 'en') as number;
    expect(npvDe).toBeCloseTo(npvEn, 8);

    const seed = (engine: WorkbookEngine) => {
      engine.setCellInput(0, 0, 0, 'Alpha');
      engine.setCellInput(0, 0, 1, '100');
      engine.setCellInput(0, 1, 0, 'Beta');
      engine.setCellInput(0, 1, 1, '250');
    };
    expect(evalFormula(`=XVERWEIS("Beta";A1:A2;B1:B2)`, seed, 'de')).toBe(250);
    expect(evalFormula(`=SUMMEWENNS(B1:B2;A1:A2;"Alpha")`, seed, 'de')).toBe(100);
    expect(evalFormula(`=ARBEITSTAG(DATUM(2026;12;4);3)`, undefined, 'de')).toBe(
      dateToSerial(new Date(Date.UTC(2026, 11, 9)))
    );
  });

  it('matches Excel and LibreOffice Calc on INT, TEXT, ROUND, DATEDIF, and scientific literals (#38)', () => {
    // INT floors toward -Infinity rather than truncating toward 0.
    expect(evalFormula('=INT(-2.5)')).toBe(-3);
    expect(evalFormula('=INT(-2)')).toBe(-2);
    expect(evalFormula('=INT(2.5)')).toBe(2);
    expect(evalFormula('=GANZZAHL(-2.5)', undefined, 'de')).toBe(-3);

    // TEXT honors percentage scaling and Excel number format codes.
    expect(evalFormula('=TEXT(0.5,"0%")')).toBe('50%');
    expect(evalFormula('=TEXT(0.1567,"0.0%")')).toBe('15.7%');
    expect(evalFormula('=TEXT(DATE(2024,3,15),"dd.mm.yyyy")')).toBe('15.03.2024');

    // ROUND uses decimal half-away-from-zero without binary float 1.005 truncation.
    expect(evalFormula('=ROUND(1.005,2)')).toBe(1.01);
    expect(evalFormula('=ROUND(-1.005,2)')).toBe(-1.01);
    expect(evalFormula('=ROUND(2.675,2)')).toBe(2.68);
    expect(evalFormula('=ROUND(125,-1)')).toBe(130);
    expect(evalFormula('=RUNDEN(1.005;2)', undefined, 'de')).toBe(1.01);

    // DATEDIF accepts lowercase unit strings.
    expect(evalFormula('=DATEDIF(DATE(2024,1,31),DATE(2024,3,1),"m")')).toBe(1);
    expect(evalFormula('=DATEDIF(DATE(2024,1,31),DATE(2024,3,1),"d")')).toBe(30);
    expect(evalFormula('=DATEDIF(DATE(2020,1,31),DATE(2024,3,1),"y")')).toBe(4);
    expect(evalFormula('=DATEDIF(DATE(2024,1,15),DATE(2024,3,1),"ym")')).toBe(1);
    expect(evalFormula('=DATEDIF(DATE(2024,1,15),DATE(2024,3,1),"md")')).toBe(15);

    // Scientific notation with uppercase E in formulas (without touching cell refs like E2).
    expect(evalFormula('=1E2')).toBe(100);
    expect(evalFormula('=1.5E2')).toBe(150);
    expect(evalFormula('=1E-2')).toBe(0.01);
    expect(
      evalFormula('=E2+1E2', (engine) => {
        engine.setCellInput(0, 1, 4, '5');
      })
    ).toBe(105);

    // Imported formulas also evaluate with parity.
    const imported = new WorkbookEngine();
    imported.loadSheets([
      {
        name: 'Calc',
        data: [
          ['=INT(-2.5)', '=TEXT(0.5,"0%")', '=ROUND(1.005,2)', '=DATEDIF(DATE(2024,1,31),DATE(2024,3,1),"m")', '=1E2'],
        ],
      },
    ]);
    expect([0, 1, 2, 3, 4].map((c) => imported.getEvaluatedValue(0, 0, c))).toEqual([
      -3,
      '50%',
      1.01,
      1,
      100,
    ]);
    imported.destroy();
  });
});
