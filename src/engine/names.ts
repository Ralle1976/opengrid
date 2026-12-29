import {
  NamedExpressionNameIsAlreadyTakenError,
  NamedExpressionNameIsInvalidError,
  NoRelativeAddressesAllowedError,
  type HyperFormula,
  type NamedExpressionOptions,
} from 'hyperformula';
import type { CellRange, DefinedName, ParsedDefinedName, SheetMeta } from '../types/grid';
import { parseRangeText } from './address';
import { toCanonicalFormula } from './formulaLocale';
import { inspectFormula } from './io/formulaSafety';
import { absolutizeExpression, keyOf, nameProblem, type NameInput, type NameRefusal, usesColumnSpan } from './nameRules';
import { rewriteSheetReferences } from './sheetNames';

/**
 * The defined names of a workbook, as the formula engine keeps them.
 *
 * The engine is the only place that holds them. What stands here reads them out and
 * hands them over. An expression comes back and goes in spelled the way the workbook
 * spells every formula — English, commas, absolute, its sheet in front — whatever
 * language the engine is speaking, because the engine re-spells what it keeps when it
 * changes its language and does not spell it back.
 */

export type PreparedName =
  | { name: DefinedName; refused?: undefined }
  | { name?: undefined; refused: NameRefusal };

/** The cells a name stands for when its expression is a range and nothing more. */
export interface NameReference {
  sheetIndex: number;
  range: CellRange;
}

const PLAIN_REFERENCE =
  /^=('(?:[^']|'')*'|"(?:[^"]|"")*"|[^'"]*)!(\$?[A-Za-z]{1,3}\$?[0-9]+)(?::(\$?[A-Za-z]{1,3}\$?[0-9]+))?$/;

/** Every name of the workbook in the spelling the app keeps. */
export function readNames(hf: HyperFormula, sheets: SheetMeta[]): DefinedName[] {
  const sheetIds = new Map<number, string>();
  for (const sheet of sheets) {
    const scope = hf.getSheetId(sheet.name);
    if (scope !== undefined) sheetIds.set(scope, sheet.id);
  }
  const names: DefinedName[] = [];
  for (const entry of hf.getAllNamedExpressionsSerialized()) {
    if (entry.scope !== undefined && !sheetIds.has(entry.scope)) continue;
    names.push({
      name: entry.name,
      expression: canonicalExpression(String(entry.expression)),
      sheetId: entry.scope === undefined ? undefined : sheetIds.get(entry.scope),
      comment: textOf(entry.options?.comment),
    });
  }
  // The names of the workbook come first, then those of a sheet, each lot by its letters.
  const place = new Map(sheets.map((sheet, index) => [sheet.id, index]));
  return names.sort((a, b) => scopePlace(a, place) - scopePlace(b, place) || keyOf(a).localeCompare(keyOf(b)));
}

// Where the sheet of a name stands in the workbook; the workbook itself before every sheet.
function scopePlace(name: DefinedName, place: Map<string, number>): number {
  return name.sheetId === undefined ? -1 : (place.get(name.sheetId) ?? Number.MAX_SAFE_INTEGER);
}

/** Whether two lists tell of the same names: the same scope, letters, expressions and comments. */
export function sameNames(a: DefinedName[], b: DefinedName[]): boolean {
  return (
    a.length === b.length &&
    a.every(
      (name, index) =>
        name.name === b[index].name &&
        name.expression === b[index].expression &&
        name.sheetId === b[index].sheetId &&
        name.comment === b[index].comment
    )
  );
}

/** The engine's number for the sheet a local name belongs to. */
export function scopeOf(
  hf: HyperFormula,
  sheets: SheetMeta[],
  name: Pick<DefinedName, 'sheetId'>
): number | undefined {
  if (name.sheetId === undefined) return undefined;
  const sheet = sheets.find((candidate) => candidate.id === name.sheetId);
  return sheet ? hf.getSheetId(sheet.name) : undefined;
}

/** Brings the engine's names in line with a list, changing only what differs. */
export function reconcileNames(
  hf: HyperFormula,
  sheets: SheetMeta[],
  target: DefinedName[]
): void {
  const wanted = new Map(target.map((name) => [keyOf(name), name]));
  const kept = new Set<string>();
  hf.batch(() => {
    for (const current of readNames(hf, sheets)) {
      const next = wanted.get(keyOf(current));
      const scope = scopeOf(hf, sheets, current);
      if (!next) {
        hf.removeNamedExpression(current.name, scope);
        continue;
      }
      kept.add(keyOf(current));
      if (current.name !== next.name) {
        // Only the case changed: the engine knows the old letters, so they go and the new ones come.
        hf.removeNamedExpression(current.name, scope);
        hf.addNamedExpression(next.name, next.expression, scope, optionsOf(next));
      } else if (current.expression !== next.expression || current.comment !== next.comment) {
        hf.changeNamedExpression(next.name, next.expression, scope, optionsOf(next));
      }
    }
    for (const name of target) {
      if (kept.has(keyOf(name))) continue;
      // A local name whose sheet is not there stays away until the sheet returns.
      if (name.sheetId !== undefined && scopeOf(hf, sheets, name) === undefined) continue;
      hf.addNamedExpression(name.name, name.expression, scopeOf(hf, sheets, name), optionsOf(name));
    }
  });
}

/** Writes the names back in the app's spelling after the engine changed its language. */
export function forceNames(hf: HyperFormula, sheets: SheetMeta[], target: DefinedName[]): void {
  hf.batch(() => {
    for (const name of target) {
      const scope = scopeOf(hf, sheets, name);
      if (name.sheetId !== undefined && scope === undefined) continue;
      const current = hf.getNamedExpression(name.name, scope);
      if (!current) {
        hf.addNamedExpression(name.name, name.expression, scope, optionsOf(name));
      } else if (current.expression !== name.expression) {
        hf.changeNamedExpression(name.name, name.expression, scope, optionsOf(name));
      }
    }
  });
}

/**
 * Checks a name and its expression before anything is written, the way the engine
 * would: a refused name costs the workbook nothing. `replacing` is the name an edit
 * changes, which does not stand in its own way.
 */
export function prepareName(
  hf: HyperFormula,
  sheets: SheetMeta[],
  input: NameInput,
  replacing?: Pick<DefinedName, 'sheetId' | 'name'>
): PreparedName {
  const name = input.name.trim();
  if (input.sheetId !== undefined && !sheets.some((sheet) => sheet.id === input.sheetId)) {
    return { refused: 'sheet.missing' };
  }
  const problem = nameProblem(name);
  if (problem) return { refused: problem };
  const taken = readNames(hf, sheets).some(
    (other) =>
      keyOf(other) !== (replacing ? keyOf(replacing) : '') &&
      other.sheetId === input.sheetId &&
      other.name.toLowerCase() === name.toLowerCase()
  );
  if (taken) return { refused: 'name.taken' };

  const context = sheets.find((sheet) => sheet.id === (input.contextSheetId ?? input.sheetId));
  // Without a sheet to read against, a bare reference would mean a different cell on every sheet.
  if (!context) return { refused: 'sheet.missing' };
  let expression = input.expression.trim();
  if (!expression) return { refused: 'expression.empty' };
  // The letters under a name are a formula, written with the leading sign or without.
  if (!expression.startsWith('=')) expression = `=${expression}`;
  expression = absolutizeExpression(toCanonicalFormula(expression), context.name);
  // The engine takes a span of whole columns under a name, but cannot work it out.
  if (usesColumnSpan(expression)) return { refused: 'expression.columns' };
  if (!hf.validateFormula(expression)) return { refused: 'expression.parse' };
  return {
    name: {
      name,
      expression,
      sheetId: input.sheetId,
      comment: typeof input.comment === 'string' ? input.comment.trim() || undefined : undefined,
    },
  };
}

/** Gives the engine the names a file or a saved session carried; answers the ones it could not take. */
export function loadNames(
  hf: HyperFormula,
  sheets: SheetMeta[],
  parsed: ParsedDefinedName[],
  renames?: Map<string, string>
): string[] {
  const refused: string[] = [];
  hf.batch(() => {
    for (const entry of parsed) {
      // A saved copy or a file is not trusted to hold a name where it says it holds one.
      if (!entry || typeof entry.name !== 'string' || typeof entry.expression !== 'string') continue;
      const sheet = entry.sheetIndex === undefined ? undefined : sheets[entry.sheetIndex];
      if (entry.sheetIndex !== undefined && !sheet) {
        refused.push(entry.name);
        continue;
      }
      const trimmed = entry.expression.trim();
      const expression =
        renames && renames.size > 0 && trimmed
          ? `=${rewriteSheetReferences(toCanonicalFormula(trimmed.startsWith('=') ? trimmed : `=${trimmed}`).slice(1), renames)}`
          : entry.expression;
      // A name whose expression would make another program act is not given to the engine: a cell
      // that reads it would be armed again. The names of cells are held to the same reading.
      if (!inspectFormula(trimmed.startsWith('=') ? trimmed : `=${trimmed}`).safe) {
        refused.push(entry.name);
        continue;
      }
      const prepared = prepareName(hf, sheets, {
        name: entry.name,
        expression,
        sheetId: sheet?.id,
        contextSheetId: sheet?.id ?? sheets[0]?.id,
        comment: typeof entry.comment === 'string' ? entry.comment : undefined,
      });
      // The engine keeps an expression it cannot parse as an error and loses the text,
      // so the name is taken out again rather than shown broken.
      if (!prepared.name || !takesExpression(hf, sheets, prepared.name)) refused.push(entry.name);
    }
  });
  return refused;
}

/** Whether the engine made something of the name it was just given. */
function takesExpression(hf: HyperFormula, sheets: SheetMeta[], name: DefinedName): boolean {
  const scope = scopeOf(hf, sheets, name);
  try {
    hf.addNamedExpression(name.name, name.expression, scope, optionsOf(name));
    if (hf.getNamedExpressionFormula(name.name, scope) !== '=#ERROR!') return true;
    hf.removeNamedExpression(name.name, scope);
  } catch {
    // Counted as refused either way.
  }
  return false;
}

/** The reason the engine threw, in the words the interface knows. */
export function refusalOf(error: unknown): NameRefusal {
  if (error instanceof NamedExpressionNameIsAlreadyTakenError) return 'name.taken';
  if (error instanceof NamedExpressionNameIsInvalidError) return 'name.characters';
  if (error instanceof NoRelativeAddressesAllowedError) return 'expression.relative';
  return 'expression.parse';
}

/** The cells a name stands for when its expression is a range and nothing more. */
export function referenceOf(
  hf: HyperFormula,
  sheets: SheetMeta[],
  name: DefinedName
): NameReference | null {
  const parts = PLAIN_REFERENCE.exec(name.expression);
  if (!parts) return null;
  const scope = hf.getSheetId(unquote(parts[1]));
  const sheetIndex =
    scope === undefined ? -1 : sheets.findIndex((sheet) => hf.getSheetId(sheet.name) === scope);
  if (sheetIndex < 0) return null;
  const range = parseRangeText(parts[3] ? `${parts[2]}:${parts[3]}` : parts[2]);
  return range ? { sheetIndex, range } : null;
}

/** The options the engine takes with a name; it drops the comment of a name it gets none for. */
export function optionsOf(name: Pick<DefinedName, 'comment'>): NamedExpressionOptions {
  return { comment: name.comment ?? '' };
}

/** The comment the engine kept with a name; it types what it keeps loosely. */
function textOf(value: unknown): string | undefined {
  return typeof value === 'string' && value ? value : undefined;
}

/** A quoted name of a sheet without its quotes, its doubled quote letters back to one. */
function unquote(name: string): string {
  const mark = name[0];
  if (name.length < 2 || (mark !== "'" && mark !== '"') || !name.endsWith(mark)) return name;
  return name.slice(1, -1).split(`${mark}${mark}`).join(mark);
}

/** The engine may hand an expression back in the language it speaks; the app keeps the English. */
function canonicalExpression(raw: string): string {
  return raw.startsWith('=') ? toCanonicalFormula(raw) : raw;
}
