// Five deep showcase workbooks for the Examples & Demo Lab.
// Every formula is stored in canonical English spelling; the workbook engine
// displays localized names (e.g. =RMZ, =XVERWEIS) when the UI runs in German.
// The builders live in the per-workbook parts beside this file; this file keeps
// the spec types, the registry and the lookup.

import type { CellAddress, ParsedSheetData } from '../types/grid';
import type { FormulaLocale } from './formulaLocale';
import { buildLoanAmortization } from './exampleWorkbookLoan';
import { buildQuarterlyBudget } from './exampleWorkbookBudget';
import { buildRevenueKpis } from './exampleWorkbookRevenue';
import { buildProductCatalog } from './exampleWorkbookCatalog';
import { buildProjectSchedule } from './exampleWorkbookSchedule';

export type ExampleWorkbookId =
  | 'loan-amortization'
  | 'quarterly-budget'
  | 'revenue-kpis'
  | 'product-catalog'
  | 'project-schedule';

export interface ExampleWorkbookSpec {
  id: ExampleWorkbookId;
  title: { en: string; de: string };
  subtitle: { en: string; de: string };
  formulas: string[];
  focusCell: CellAddress;
  build: (locale: FormulaLocale) => ParsedSheetData[];
}

export const EXAMPLE_WORKBOOKS: readonly ExampleWorkbookSpec[] = [
  {
    id: 'loan-amortization',
    title: {
      en: 'Loan & Amortization Schedule',
      de: 'Finanz- & Tilgungsplan',
    },
    subtitle: {
      en: 'Annuity schedule, interest/principal split, savings FV, and multi-year NPV/IRR/XIRR.',
      de: 'Annuitätendarlehen mit Monatsplan, Zins-/Tilgungsanteil, Sparplan sowie NPV/IRR/XIRR.',
    },
    formulas: ['PMT', 'IPMT', 'PPMT', 'FV', 'NPV', 'IRR', 'XIRR'],
    focusCell: { row: 2, col: 4 },
    build: buildLoanAmortization,
  },
  {
    id: 'quarterly-budget',
    title: {
      en: 'Quarterly Budget & Variance Analysis',
      de: 'Quartalsbudget & Soll-Ist-Analyse',
    },
    subtitle: {
      en: 'Multi-sheet plan vs. actual with SUMIFS matrix, IFERROR % variance, and conditional rules.',
      de: 'Mehrblatt-Soll-Ist-Abgleich mit SUMIFS-Matrix, IFERROR-Abweichung & bedingter Formatierung.',
    },
    formulas: ['SUMIFS', 'IFERROR', 'IF', 'SUM'],
    focusCell: { row: 2, col: 6 },
    build: buildQuarterlyBudget,
  },
  {
    id: 'revenue-kpis',
    title: {
      en: 'Revenue Statistics & KPI Analysis',
      de: 'Umsatz-Statistik & KPI-Auswertung',
    },
    subtitle: {
      en: '12-month sales ledger with AVERAGEIF, MEDIAN, STDEV, VAR, PERCENTILE, and embedded combo chart.',
      de: '12-Monats-Umsatz mit AVERAGEIF, MEDIAN, STDEV, VAR, PERCENTILE und integriertem Kombi-Diagramm.',
    },
    formulas: ['AVERAGEIF', 'MEDIAN', 'STDEV', 'VAR', 'PERCENTILE'],
    focusCell: { row: 19, col: 1 },
    build: buildRevenueKpis,
  },
  {
    id: 'product-catalog',
    title: {
      en: 'Product & Price Catalog',
      de: 'Artikel- & Preiskatalog',
    },
    subtitle: {
      en: 'Interactive SKU lookup calculator powered by XLOOKUP, VLOOKUP, INDEX/MATCH, and SUMIF.',
      de: 'Interaktiver SKU-Kalkulator mit XLOOKUP, VLOOKUP, INDEX/MATCH und Kategorie-Summen.',
    },
    formulas: ['XLOOKUP', 'VLOOKUP', 'INDEX', 'MATCH'],
    focusCell: { row: 13, col: 1 },
    build: buildProductCatalog,
  },
  {
    id: 'project-schedule',
    title: {
      en: 'Project & Shift Schedule',
      de: 'Projekt- & Schichtkalender',
    },
    subtitle: {
      en: 'Timeline with calendar/working day duration (DAYS, NETWORKDAYS), status IF, and team SUMIF.',
      de: 'Einsatzplan mit Kalender- & Arbeitstagen (DAYS, NETWORKDAYS), Status-IF und Team-SUMIF.',
    },
    formulas: ['DAYS', 'NETWORKDAYS', 'IF', 'SUMIF'],
    focusCell: { row: 2, col: 4 },
    build: buildProjectSchedule,
  },
];

export function findExampleWorkbook(id: ExampleWorkbookId): ExampleWorkbookSpec {
  const found = EXAMPLE_WORKBOOKS.find((item) => item.id === id);
  if (!found) throw new Error(`Unknown example workbook: ${id}`);
  return found;
}
