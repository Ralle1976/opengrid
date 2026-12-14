import type { WorkbookEngine } from '../engine/workbookEngine';
import type { Messages } from '../i18n/messages';
import { colIndexToLabel, decodeRange } from '../engine/address';
import { MAX_SHEETS } from '../engine/limits';
import { fieldNamesOf } from '../engine/pivot/pivotRules';
import { fieldNameOf } from '../engine/pivot/pivotKeys';
import type { PivotDefinition, PivotRefusal, PivotTexts } from '../types/pivot';
import type { useWorkbookState } from './useWorkbookState';

/** The form that builds a pivot, as the state keeps it between two of its edits. */
export type PivotDialogState = NonNullable<ReturnType<typeof useWorkbookState>['pivotDialog']>;

/**
 * The definition the form stands for, or null when its source cannot be read: the sheet
 * of the source must be one the workbook holds, and the range must spell a bounds.
 */
export function definitionFromDialog(
  pivot: PivotDialogState,
  sheetNames: string[]
): PivotDefinition | null {
  const match = pivot.source.match(/^(.+?)!(.+)$/);
  if (!match) return null;
  const [, sheetPart, rangePart] = match;
  const sheetName = sheetNames.find((name) => name.toLowerCase() === sheetPart.trim().toLowerCase());
  if (!sheetName) return null;
  return {
    version: 1,
    source: { sheetName, bounds: decodeRange(rangePart.trim()), hasHeader: pivot.hasHeader },
    rows: pivot.rowFields.map((field) => field.col),
    columns: pivot.columnFields.map((field) => field.col),
    values: pivot.valueFields,
    totals: { rows: pivot.totalsRows, columns: pivot.totalsColumns },
    ...(pivot.valueFormat !== 'auto' ? { valueFormat: pivot.valueFormat } : {}),
  };
}

/**
 * The sentence a refusal is said in: the words of the interface, not of the engine.
 * `definition` is absent only for a refusal of a refresh, where the sheet is gone or
 * its definition cannot be read — there the engine's own sentence stands.
 */
export function refusalSentence(
  why: PivotRefusal,
  target: string,
  definition: PivotDefinition | null,
  engine: WorkbookEngine,
  t: (key: keyof Messages, vars?: Record<string, string | number>) => string
): string {
  switch (why.code) {
    case 'target-name':
    case 'target-taken':
      return t(`pivot.refuse.${why.code}` as keyof Messages, { target: target.trim() });
    case 'workbook-full':
      return t('pivot.refuse.workbook-full' as keyof Messages, { max: MAX_SHEETS });
    case 'source-missing':
      return definition
        ? t('pivot.refuse.source-missing' as keyof Messages, { sheet: definition.source.sheetName })
        : why.message;
    case 'field-outside': {
      if (!definition) return why.message;
      const { minCol, maxCol } = definition.source.bounds;
      const outside = [
        ...definition.rows,
        ...definition.columns,
        ...definition.values.map((field) => field.col),
      ].find((col) => col < minCol || col > maxCol);
      return t('pivot.refuse.field-outside' as keyof Messages, {
        col: colIndexToLabel(outside ?? minCol),
      });
    }
    case 'header-changed': {
      if (!definition?.fieldNames) return why.message;
      const cells = engine.pivots.read(definition.source.sheetName, definition.source.bounds);
      if (!cells) return why.message;
      const names = fieldNamesOf(cells, definition) ?? [];
      const used = [
        ...definition.rows,
        ...definition.columns,
        ...definition.values.map((field) => field.col),
      ];
      const at = definition.fieldNames.findIndex((expected, index) => names[index] !== expected);
      if (at === -1) return why.message;
      return t('pivot.refuse.header-changed' as keyof Messages, {
        col: colIndexToLabel(used[at]),
        current: names[at] ?? '',
        expected: definition.fieldNames[at],
      });
    }
    default:
      return t(`pivot.refuse.${why.code}` as keyof Messages);
  }
}

/** The words of a pivot table that no cell of the source spells, in the language of the interface. */
export function pivotTextsOf(
  t: (key: keyof Messages, vars?: Record<string, string | number>) => string
): PivotTexts {
  return {
    aggregateOf: (aggregation, field) =>
      t('pivot.header.aggregateOf', { agg: t(`pivot.agg.${aggregation}` as keyof Messages), field }),
    empty: t('pivot.empty'),
    total: t('pivot.total'),
  };
}

/**
 * The fields the form can offer for its source and the sentence it refuses with, kept in step
 * with what the source holds now.
 */
export function describePivotForm(
  pivot: PivotDialogState,
  engine: WorkbookEngine,
  sheetNames: string[],
  t: (key: keyof Messages, vars?: Record<string, string | number>) => string
): { availableFields: PivotDialogState['availableFields']; refusal: string | null } {
  const definition = definitionFromDialog(pivot, sheetNames);
  if (!definition) return { availableFields: [], refusal: t('pivot.refuse.invalidSource') };
  const cells = engine.pivots.read(definition.source.sheetName, definition.source.bounds);
  const { minCol } = definition.source.bounds;
  // The read returns the rows of the bounds alone, so the header row is already the columns
  // of the range — the field of each of them sits at the range's first column plus its place.
  const availableFields =
    cells && pivot.hasHeader
      ? cells[0].map((cell, at) => ({ col: minCol + at, name: fieldNameOf(cell, minCol + at) }))
      : [];
  const why = engine.pivots.refusal(pivot.target, definition);
  return { availableFields, refusal: why ? refusalSentence(why, pivot.target, definition, engine, t) : null };
}
