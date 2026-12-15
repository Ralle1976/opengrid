// What a sheet carries for its cells one cell at a time, set from the ribbon and a menu:
// the rules that hold a value given to a cell, the notes, the links, and the lock of the
// sheet. The book hands them out the way it hands out the rest of what belongs to a sheet.

import { moveKeyedLines, type LineBlock } from './cellMeta';
import { setComment } from './comments';
import { setHyperlink } from './hyperlinks';
import { setProtection } from './protection';
import type {
  CellComment,
  CellHyperlink,
  SheetMeta,
  SheetProtection,
  ValidationRule,
} from '../types/grid';

/**
 * What the cells of a block carry - a note, a link - travels with its lines when they
 * change places, the way the look of a line does.
 */
export function moveLineExtras(sheet: SheetMeta, block: LineBlock, order: readonly number[], across = false): void {
  sheet.comments = moveKeyedLines(sheet.comments, block, order, across);
  sheet.hyperlinks = moveKeyedLines(sheet.hyperlinks, block, order, across);
}

export class SheetExtras {
  constructor(private sheets: () => SheetMeta[]) {}

  private at(index: number): SheetMeta | undefined {
    return this.sheets()[index];
  }

  /** Sets the rules of a sheet; a sheet without rules keeps none. */
  public setValidations(index: number, rules: readonly ValidationRule[]): void {
    const sheet = this.at(index);
    if (!sheet) return;
    sheet.validations = rules.length > 0 ? rules.map((rule) => ({ ...rule })) : undefined;
  }

  /** Puts a note on a cell, or takes it off. */
  public setComment(index: number, row: number, col: number, note: CellComment | undefined): void {
    const sheet = this.at(index);
    if (sheet) setComment(sheet, row, col, note);
  }

  /** Puts a link on a cell, or takes it off. */
  public setHyperlink(index: number, row: number, col: number, link: CellHyperlink | undefined): void {
    const sheet = this.at(index);
    if (sheet) setHyperlink(sheet, row, col, link);
  }

  /** Locks the sheet, or opens it again. */
  public setProtection(index: number, protection: SheetProtection | undefined): void {
    const sheet = this.at(index);
    if (sheet) setProtection(sheet, protection);
  }
}
