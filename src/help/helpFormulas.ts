import type { ExampleWorkbookId } from '../engine/exampleWorkbooks';
import type { Localized } from './helpTypes';

/** A formula to try: it goes into the active cell, or its example workbook opens. */
export interface FormulaRecipe {
  /** The formula as the engine reads it, whatever the language of the interface. */
  canonical: string;
  label: Localized;
  exampleId: ExampleWorkbookId;
}

export const FORMULA_RECIPES: readonly FormulaRecipe[] = [
  {
    canonical: '=PMT(0.05/12,60,-20000)',
    label: { en: 'Monthly loan payment (PMT)', de: 'Monatliche Kreditrate (RMZ / PMT)' },
    exampleId: 'loan-amortization',
  },
  {
    canonical: '=SUMIFS(E3:E14,A3:A14,"IT & Cloud",B3:B14,"Q1")',
    label: {
      en: 'Sum with several criteria (SUMIFS)',
      de: 'Summe mit mehreren Kriterien (SUMMEWENNS)',
    },
    exampleId: 'quarterly-budget',
  },
  {
    canonical: '=XLOOKUP("SKU-104",A3:A10,E3:E10,0)',
    label: {
      en: 'Lookup in both directions (XLOOKUP)',
      de: 'Verweis in beide Richtungen (XVERWEIS / XLOOKUP)',
    },
    exampleId: 'product-catalog',
  },
  {
    canonical: '=STDEV(B3:B14)',
    label: {
      en: 'Spread of a sample (STDEV)',
      de: 'Streuung einer Stichprobe (STABW)',
    },
    exampleId: 'revenue-kpis',
  },
  {
    canonical: '=DAYS(DATE(2026,12,31),TODAY())',
    label: {
      en: 'Days between two dates (DAYS)',
      de: 'Tage zwischen zwei Daten (TAGE)',
    },
    exampleId: 'project-schedule',
  },
];
