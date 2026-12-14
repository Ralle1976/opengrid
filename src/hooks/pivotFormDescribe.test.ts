import { afterEach, describe, expect, it } from 'vitest';
import { pivotTextsOf, describePivotForm } from './pivotFormDescribe';
import type { PivotDialogState } from './pivotFormDescribe';
import type { WorkbookEngine } from '../engine/workbookEngine';
import { de } from '../i18n/de';
import { en } from '../i18n/en';
import type { Messages } from '../i18n/messages';

// The fields the pivot form offers and the sentences it refuses with. The engine here is a
// stub answering the way a read of the workbook does: its rows already cut to the marked
// bounds — a read of H1:K6 returns a header row of four cells, whatever column it starts at.

const WORDS: Record<string, string> = {
  'pivot.refuse.invalidSource': 'The source cannot be read.',
  'pivot.refuse.target-name': 'The name "{target}" of the sheet is taken.',
};
const t = (key: string): string => WORDS[key] ?? key;

const engineOf = (header: string[]) =>
  ({
    pivots: {
      // The rows of the bounds, as the engine reads them: the header row whole, cut to the range.
      read: () => [header, ['Apple', 'North', 'Jan', 100]],
      refusal: () => null,
    },
  }) as unknown as WorkbookEngine;

const dialog = (over: Partial<PivotDialogState> = {}): PivotDialogState => ({
  open: true,
  source: 'Ledger!H1:K6',
  hasHeader: true,
  rowFields: [],
  columnFields: [],
  valueFields: [],
  totalsRows: false,
  totalsColumns: false,
  valueFormat: 'auto',
  target: 'Pivot',
  availableFields: [],
  refusal: null,
  ...over,
});

describe('describePivotForm', () => {
  it('offers the fields of the marked block at their columns in the sheet', () => {
    const { availableFields, refusal } = describePivotForm(
      dialog(),
      engineOf(['Product', 'Region', 'Month', 'Amount']),
      ['Ledger'],
      t
    );
    expect(refusal).toBeNull();
    // The block starts at H: the fields sit at 7..10, not at the places inside the block.
    expect(availableFields).toEqual([
      { col: 7, name: 'Product' },
      { col: 8, name: 'Region' },
      { col: 9, name: 'Month' },
      { col: 10, name: 'Amount' },
    ]);
  });

  it('offers no fields where the block reads without a row of headers', () => {
    const { availableFields } = describePivotForm(dialog({ hasHeader: false }), engineOf([]), ['Ledger'], t);
    expect(availableFields).toEqual([]);
  });

  it('refuses a source that names no sheet of the workbook', () => {
    const { availableFields, refusal } = describePivotForm(
      dialog({ source: 'Nothing!A1:B2' }),
      engineOf(['Product']),
      ['Ledger'],
      t
    );
    expect(availableFields).toEqual([]);
    expect(refusal).toBe('The source cannot be read.');
  });
});

describe('pivotTextsOf', () => {
  afterEach(() => {
    window.localStorage.clear();
  });

  it('asks the catalogue for each word the pivot does not read from the source', () => {
    const said = (key: keyof Messages, vars?: Record<string, string | number>) =>
      `${key} ${JSON.stringify(vars ?? {})}`;
    const texts = pivotTextsOf(said);
    expect(texts.aggregateOf('average', 'Amount')).toBe(
      'pivot.header.aggregateOf {"agg":"pivot.agg.average {}","field":"Amount"}'
    );
    expect(texts.empty).toBe('pivot.empty {}');
    expect(texts.total).toBe('pivot.total {}');
  });

  it('speaks the language of the catalogue it is given', () => {
    const speak = (words: Messages) => (key: keyof Messages, vars?: Record<string, string | number>) => {
      let text = words[key];
      for (const [name, value] of Object.entries(vars ?? {})) text = text.replaceAll(`{${name}}`, String(value));
      return text;
    };
    // The acceptance ledger names the value header in both languages.
    expect(pivotTextsOf(speak(en)).aggregateOf('sum', 'Amount')).toBe('Sum of Amount');
    expect(pivotTextsOf(speak(de)).aggregateOf('sum', 'Betrag')).toBe('Summe von Betrag');
    expect([pivotTextsOf(speak(de)).total, pivotTextsOf(speak(de)).empty]).toEqual(['Gesamt', '(leer)']);
  });
});
