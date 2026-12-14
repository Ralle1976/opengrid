// The function guide: what the autocomplete, parameter hints, and the function
// catalog say about a function. Curated entries carry full bilingual descriptions
// and tested examples; the remaining HyperFormula runtime functions are discovered
// dynamically so the full engine depth (400+ functions) is searchable and usable.
// The curated entries themselves live in formulaDocsData.ts beside this file;
// this file re-exports them under the same surface.

import { HyperFormula } from 'hyperformula';
import { localizedFunctionName, type FormulaLocale } from './formulaLocale';
import { FUNCTION_DOCS, type FunctionCategory, type FunctionDoc } from './formulaDocsData';

export type { FunctionCategory, FunctionDoc } from './formulaDocsData';
export { FUNCTION_DOCS } from './formulaDocsData';

/** Total functions registered in the HyperFormula runtime kernel (including operators). */
export const ENGINE_FUNCTION_COUNT: number = HyperFormula.getRegisteredFunctionNames('enGB').length;

export interface CatalogEntry {
  /** The canonical name, for insertion and lookup. */
  canonical: string;
  /** The name the locale writes, e.g. SUMME for SUM. */
  displayName: string;
  doc: FunctionDoc;
  curated?: boolean;
}

const CURATED_BY_NAME = new Map<string, FunctionDoc>(
  FUNCTION_DOCS.map((doc) => [doc.name, doc])
);

function mapEngineCategory(hfCategory: string): FunctionCategory {
  switch (hfCategory) {
    case 'Financial':
      return 'finance';
    case 'Statistical':
      return 'stats';
    case 'Logical':
      return 'logic';
    case 'Text':
      return 'text';
    case 'Date and time':
      return 'date';
    case 'Lookup and reference':
    case 'Array manipulation':
      return 'lookup';
    case 'Information':
      return 'info';
    case 'Engineering':
      return 'engineering';
    case 'Database':
      return 'database';
    default:
      return 'math';
  }
}

let cachedExtraDocs: FunctionDoc[] | null = null;

function runtimeExtraDocs(): FunctionDoc[] {
  if (cachedExtraDocs) return cachedExtraDocs;
  const hf = HyperFormula.buildEmpty({ licenseKey: 'gpl-v3' });
  try {
    const extras: FunctionDoc[] = [];
    for (const meta of hf.getAvailableFunctions()) {
      const name = meta.canonicalName;
      if (CURATED_BY_NAME.has(name)) continue;
      // Internal parser operators (`HF.*`) and `HYPERLINK` (blocked by import safety guard) stay out of user suggestions.
      if (meta.category === 'Operator' || name === 'HYPERLINK') continue;
      const details = hf.getFunctionDetails(name);
      const params = (details?.parameters ?? []).map((p) => p.name);
      if (details && details.repeatLastArgs > 0) params.push('');
      const rawExample = details?.examples?.[0] ?? `=${name}()`;
      const example = rawExample.startsWith('=') ? rawExample.slice(1) : rawExample;
      const enDesc = details?.shortDescription || meta.shortDescription || `${name} function.`;
      extras.push({
        name,
        category: mapEngineCategory(details?.category ?? meta.category),
        args: params,
        description: {
          en: enDesc,
          de: enDesc,
        },
        example,
      });
    }
    extras.sort((a, b) => a.name.localeCompare(b.name));
    cachedExtraDocs = extras;
    return extras;
  } finally {
    hf.destroy();
  }
}

/** Curated catalog functions in the spelling of the locale (with tested DE/EN examples). */
export function catalogEntries(locale: FormulaLocale): CatalogEntry[] {
  return FUNCTION_DOCS.map((doc) => ({
    canonical: doc.name,
    displayName: localizedFunctionName(doc.name, locale),
    doc,
    curated: true,
  }));
}

/**
 * Full runtime catalog: curated functions first, followed by all remaining safe
 * HyperFormula worksheet functions with parameter metadata and examples.
 */
export function allEngineCatalogEntries(locale: FormulaLocale): CatalogEntry[] {
  const curated = catalogEntries(locale);
  const extras: CatalogEntry[] = runtimeExtraDocs().map((doc) => ({
    canonical: doc.name,
    displayName: localizedFunctionName(doc.name, locale),
    doc,
    curated: false,
  }));
  return [...curated, ...extras];
}

/** A signature such as SUMME(Zahl1; …) in the locale's spelling. */
export function signatureText(doc: FunctionDoc, locale: FormulaLocale): string {
  const open = locale === 'de' ? ';' : ',';
  const args = doc.args.map((arg) => (arg === '' ? '…' : argName(arg, locale))).join(open + ' ');
  return `${localizedFunctionName(doc.name, locale)}(${args})`;
}

/** The words an argument placeholder is built from, in both languages. */
const ARG_WORDS: Record<string, { de: string }> = {
  number: { de: 'Zahl' },
  range: { de: 'Bereich' },
  criteria: { de: 'Kriterien' },
  sum: { de: 'Summe' },
  average: { de: 'Mittel' },
  array: { de: 'Matrix' },
  digits: { de: 'Stellen' },
  divisor: { de: 'Divisor' },
  exponent: { de: 'Potenz' },
  significance: { de: 'Schritt' },
  base: { de: 'Basis' },
  condition: { de: 'Bedingung' },
  value: { de: 'Wert' },
  then: { de: 'Dann' },
  else: { de: 'Sonst' },
  fallback: { de: 'Ersatz' },
  text: { de: 'Text' },
  count: { de: 'Anzahl' },
  start: { de: 'Anfang' },
  old: { de: 'Alt' },
  new: { de: 'Neu' },
  format: { de: 'Format' },
  date: { de: 'Datum' },
  year: { de: 'Jahr' },
  month: { de: 'Monat' },
  day: { de: 'Tag' },
  end: { de: 'Ende' },
  searchKey: { de: 'Suchkriterium' },
  lookupRange: { de: 'Suchbereich' },
  resultRange: { de: 'Ergebnisbereich' },
  column: { de: 'Spalte' },
  row: { de: 'Zeile' },
  isApproximate: { de: 'Näherung' },
  reference: { de: 'Bezug' },
  matchType: { de: 'Vergleichstyp' },
  expression: { de: 'Ausdruck' },
  case: { de: 'Fall' },
  result: { de: 'Ergebnis' },
  rate: { de: 'Zins' },
  nper: { de: 'Zzr' },
  pmt: { de: 'Rmz' },
  pv: { de: 'Bw' },
  fv: { de: 'Zw' },
  type: { de: 'F' },
  guess: { de: 'Schätzwert' },
  values: { de: 'Werte' },
  dates: { de: 'Termine' },
  cost: { de: 'Ansch_Wert' },
  salvage: { de: 'Restwert' },
  life: { de: 'Nutzungsdauer' },
  period: { de: 'Zr' },
  per: { de: 'Zr' },
  factor: { de: 'Faktor' },
  nominal: { de: 'Nominalzins' },
  effect: { de: 'Effektivzins' },
  npery: { de: 'Perioden' },
  fractional: { de: 'Bruch' },
  decimal: { de: 'Dezimal' },
  fraction: { de: 'Bruchteil' },
  reinvestRate: { de: 'Wiederanlage' },
  schedule: { de: 'Zinsplan' },
  settlement: { de: 'Abrechnung' },
  maturity: { de: 'Fälligkeit' },
  discount: { de: 'Disagio' },
  price: { de: 'Kurs' },
  startDate: { de: 'Ausgangsdatum' },
  endDate: { de: 'Enddatum' },
  days: { de: 'Tage' },
  holidays: { de: 'Freie_Tage' },
  weekend: { de: 'Wochenende' },
  months: { de: 'Monate' },
  unit: { de: 'Einheit' },
  basis: { de: 'Basis' },
  hour: { de: 'Stunde' },
  minute: { de: 'Minute' },
  second: { de: 'Sekunde' },
  time: { de: 'Uhrzeit' },
  k: { de: 'k' },
  quart: { de: 'Quartal' },
  min: { de: 'Min' },
  max: { de: 'Max' },
  delimiter: { de: 'Trennzeichen' },
  ignoreEmpty: { de: 'Leer_ignorieren' },
  searchText: { de: 'Suchtext' },
  include: { de: 'Einschließen' },
  byCol: { de: 'Nach_Spalte' },
  sortIndex: { de: 'Sortierindex' },
  sortOrder: { de: 'Sortierrichtung' },
  rows: { de: 'Zeilen' },
  cols: { de: 'Spalten' },
  step: { de: 'Schritt' },
  height: { de: 'Höhe' },
  width: { de: 'Breite' },
  absNum: { de: 'Abs' },
  functionNum: { de: 'Funktion' },
  index: { de: 'Index' },
  method: { de: 'Methode' },
};

/** `sumRange` becomes `Summe_Bereich`, `number1` becomes `Zahl1`; unknown names stay as they are. */
function argName(arg: string, locale: FormulaLocale): string {
  if (locale !== 'de') return arg;
  const known = ARG_WORDS[arg];
  if (known) return known.de;
  const parts = arg.match(/[A-Z]?[a-z]+|\d+/g) ?? [arg];
  let out = '';
  for (const part of parts) {
    const translated = ARG_WORDS[part.toLowerCase()]?.de ?? part;
    out = /^\d/.test(part) ? out + translated : out ? `${out}_${translated}` : translated;
  }
  return out;
}
