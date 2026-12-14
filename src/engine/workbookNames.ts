import type { HyperFormula } from 'hyperformula';
import type { DefinedName } from '../types/grid';
import { formatEvaluatedValue } from './address';
import { toCanonicalFormula, type FormulaLocale } from './formulaLocale';
import {
  keyOf,
  renameNameInFormula,
  usesName,
  type NameInput,
  type NameKey,
  type NameRefusal,
} from './nameRules';
import {
  prepareName,
  readNames,
  referenceOf,
  refusalOf,
  optionsOf,
  sameNames,
  scopeOf,
  type NameReference,
} from './names';
import type { SheetBook } from './sheetBook';
import type { Scope } from './workbookHistory';

/**
 * The defined names of the workbook, as the rest of the app talks to them: a name is
 * defined, changed, taken away or looked up, and every change is one step of the history.
 */

export type NameResult = { ok: true; name: DefinedName } | { ok: false; refused: NameRefusal };

/** A name as the interface shows it: where its sheet stands, what it stands for, what it works out to. */
export interface DefinedNameView extends DefinedName {
  /** Where the sheet of a name that belongs to one sheet stands in the workbook. */
  sheetIndex?: number;
  /** The cells the name stands for, when its expression is a range and nothing more. */
  refersTo?: NameReference;
  /** What the name works out to, the way a cell would show it; empty for a span of cells. */
  value: string;
}

// What the engine answers when asked for the value of a name that stands for a span of cells.
const RANGE = 'Cell range not allowed.';

/** What the names need from the workbook that holds them. */
export interface NamesHost {
  hf: () => HyperFormula;
  book: SheetBook;
  locale: () => FormulaLocale;
  record: (scope: Scope, mutate: () => void) => void;
}

export class WorkbookNames {
  constructor(private readonly host: NamesHost) {}

  /** Every name of the workbook. */
  public list(): DefinedNameView[] {
    const hf = this.host.hf();
    const sheets = this.host.book.live();
    return readNames(hf, sheets).map((name) => {
      const sheetIndex = sheets.findIndex((sheet) => sheet.id === name.sheetId);
      return {
        ...name,
        sheetIndex: sheetIndex >= 0 ? sheetIndex : undefined,
        refersTo: referenceOf(hf, sheets, name) ?? undefined,
        value: shownValue(
          hf.getNamedExpressionValue(name.name, scopeOf(hf, sheets, name)),
          this.host.locale()
        ),
      };
    });
  }

  /** Gives cells, a value or a formula a name. A name the rules refuse costs the workbook nothing. */
  public define(input: NameInput): NameResult {
    const hf = this.host.hf();
    const sheets = this.host.book.live();
    const before = readNames(hf, sheets);
    const prepared = prepareName(hf, sheets, input);
    if (!prepared.name) return { ok: false, refused: prepared.refused };
    const name = prepared.name;
    return this.commit({ kind: 'names' }, before, () => {
      hf.addNamedExpression(name.name, name.expression, scopeOf(hf, sheets, name), optionsOf(name));
    }, name);
  }

  /**
   * Changes a name: its letters, what it stands for, its comment or its sheet. A name
   * that is really renamed takes every formula that read it along.
   */
  public update(key: NameKey, input: NameInput): NameResult {
    const hf = this.host.hf();
    const sheets = this.host.book.live();
    const before = readNames(hf, sheets);
    const current = before.find((name) => keyOf(name) === keyOf(key));
    if (!current) return { ok: false, refused: 'name.missing' };
    const prepared = prepareName(hf, sheets, input, current);
    if (!prepared.name) return { ok: false, refused: prepared.refused };
    const next = prepared.name;
    const options = optionsOf(next);
    const sameLetters = next.name.toLowerCase() === current.name.toLowerCase();
    const sameSheet = next.sheetId === current.sheetId;

    if (sameLetters && sameSheet && next.name === current.name) {
      // Only what the name stands for, or its comment, changes: the engine takes that in place.
      return this.commit({ kind: 'names' }, before, () => {
        hf.changeNamedExpression(next.name, next.expression, scopeOf(hf, sheets, next), options);
      }, next);
    }
    return this.commit({ kind: 'workbook' }, before, () => {
      hf.batch(() => {
        if (sameLetters && sameSheet) {
          // Only the case changed. The engine tells names apart by their letters and not by
          // their case, and keeps the spelling a name was first given, so it has to go first.
          const scope = scopeOf(hf, sheets, current);
          hf.removeNamedExpression(current.name, scope);
          hf.addNamedExpression(next.name, next.expression, scope, options);
        } else {
          // The new name goes in first: when the engine refuses it, nothing has changed yet.
          hf.addNamedExpression(next.name, next.expression, scopeOf(hf, sheets, next), options);
          hf.removeNamedExpression(current.name, scopeOf(hf, sheets, current));
        }
        if (next.name !== current.name) this.rewriteReads(current, next);
      });
    }, next);
  }

  /** Takes a name away; the cells that read it show a broken name from then on. */
  public remove(key: NameKey): NameResult {
    const hf = this.host.hf();
    const sheets = this.host.book.live();
    const before = readNames(hf, sheets);
    const current = before.find((name) => keyOf(name) === keyOf(key));
    if (!current) return { ok: false, refused: 'name.missing' };
    return this.commit({ kind: 'names' }, before, () => {
      hf.removeNamedExpression(current.name, scopeOf(hf, sheets, current));
    }, current);
  }

  /** How many formulas read a name; said before it is taken away, since they break from then on. */
  public readers(key: NameKey): number {
    const current = readNames(this.host.hf(), this.host.book.live()).find(
      (name) => keyOf(name) === keyOf(key)
    );
    if (!current) return 0;
    let count = 0;
    this.eachRead(current, () => {
      count += 1;
    });
    return count;
  }

  /** The cells a name stands for on a sheet: a name of the sheet itself comes before one of the workbook. */
  public resolve(name: string, sheetIndex?: number): NameReference | null {
    const hf = this.host.hf();
    const sheets = this.host.book.live();
    const sheet = sheetIndex === undefined ? undefined : sheets[sheetIndex];
    const folded = name.trim().toLowerCase();
    const names = readNames(hf, sheets);
    const hit =
      names.find(
        (entry) => entry.sheetId !== undefined && entry.sheetId === sheet?.id && entry.name.toLowerCase() === folded
      ) ?? names.find((entry) => entry.sheetId === undefined && entry.name.toLowerCase() === folded);
    return hit ? referenceOf(hf, sheets, hit) : null;
  }

  /**
   * Points every formula that read the old name at the new one. It writes cell after cell
   * and leaves the batching to its caller: the engine cannot keep one batch inside another.
   */
  private rewriteReads(from: DefinedName, to: DefinedName): void {
    const hf = this.host.hf();
    this.eachRead(from, (id, row, col, formula) =>
      hf.setCellContents(
        { sheet: id, row, col },
        [[toCanonicalFormula(renameNameInFormula(formula, from.name, to.name))]]
      )
    );
  }

  /**
   * Visits every formula that reads a name where it stands on its own. A name of one sheet
   * is read by that sheet alone. A name of the workbook is not read by a sheet that carries
   * one of the same letters of its own: its formulas read that one.
   */
  private eachRead(name: DefinedName, read: (id: number, row: number, col: number, formula: string) => void): void {
    const hf = this.host.hf();
    const sheets = this.host.book.live();
    const folded = name.name.toLowerCase();
    const own = new Set(
      readNames(hf, sheets)
        .filter((entry) => entry.sheetId !== undefined && entry.name.toLowerCase() === folded)
        .map((entry) => entry.sheetId)
    );
    for (const sheet of sheets) {
      const reads = name.sheetId === undefined ? !own.has(sheet.id) : sheet.id === name.sheetId;
      if (!reads) continue;
      const id = hf.getSheetId(sheet.name);
      if (id === undefined) continue;
      for (const [row, line] of hf.getSheetFormulas(id).entries()) {
        for (const [col, formula] of line.entries()) {
          if (formula && usesName(formula, name.name)) read(id, row, col, formula);
        }
      }
    }
  }

  /**
   * Runs a change as one step of the history. When the engine throws, it is a refusal only
   * if it left the names as they were; an error that came after a change was made is passed
   * on, because the workbook is no longer what the history says it is.
   */
  private commit(scope: Scope, before: DefinedName[], mutate: () => void, name: DefinedName): NameResult {
    try {
      this.host.record(scope, mutate);
    } catch (error) {
      if (!sameNames(readNames(this.host.hf(), this.host.book.live()), before)) throw error;
      return { ok: false, refused: refusalOf(error) };
    }
    return { ok: true, name };
  }
}

/** What a name works out to, the way a cell would show it; a span of cells has no single value. */
function shownValue(value: unknown, locale: FormulaLocale): string {
  if (value === undefined || value === null) return '';
  // A name that stands for a span of cells has no single value to show.
  if (typeof value === 'object' && value !== null && 'message' in value && value.message === RANGE) {
    return '';
  }
  return formatEvaluatedValue(value, 'general', locale).display;
}
