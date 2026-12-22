// The rules of validation as the open workbook reads them. A rule that spells a bound
// or a list is read by the rule alone; a rule that names a range of cells, or a bound
// that is a formula, needs the workbook to look into. This is the place that looks.

import type { CellValue } from 'hyperformula';
import type { CellBounds, RawCellValue, SheetMeta } from '../types/grid';
import type { ValidationRule } from '../types/validation';
import { normalizeRange, styleKey } from './address';
import { inputContent } from './cellInput';
import type { ClipboardPayload } from './clipboard';
import type { FormulaLocale } from './formulaLocale';
import { planPlacements, type PasteRequest } from './paste';
import {
  checkCell,
  listValues,
  literalReader,
  ruleOn,
  ValidationRejectedError,
  type ListSource,
  type RuleReader,
  type ValidationVerdict,
} from './validation';

/** The most cells a list reads from the range it names; a range that runs down the whole sheet is cut here. */
export const MAX_LIST_CELLS = 2000;

/** What the gate reads of the workbook to judge a value. */
export interface RuleSource {
  /** The sheets as they stand; the gate only looks at them. */
  sheets: () => readonly SheetMeta[];
  /** The cell the way the grid shows it. */
  display: (sheetIndex: number, row: number, col: number) => string;
  /** What a formula comes to on a sheet, without writing anything. */
  evaluate: (sheetIndex: number, formula: string) => CellValue;
  locale: () => FormulaLocale;
}

export class ValidationGate {
  constructor(private source: RuleSource) {}

  /** The rule that holds a cell, if the sheet set one there. */
  public ruleAt(sheetIndex: number, row: number, col: number): ValidationRule | undefined {
    return ruleOn(this.source.sheets()[sheetIndex]?.validations, row, col);
  }

  /** The entries a list rule offers, read from the cells it names when it names any. */
  public listFor(sheetIndex: number, rule: ValidationRule): string[] {
    return listValues(rule, this.readerOn(sheetIndex));
  }

  /**
   * Holds what a user typed up to the rule of the cell, before anything is written.
   * The value is the one the cell would hold after the write. A blank is never held,
   * so a cell can always be emptied, and neither is a formula: the rule judges what
   * is given by hand, not what a formula makes of it.
   */
  public checkInput(sheetIndex: number, row: number, col: number, raw: string): ValidationVerdict {
    const sheet = this.source.sheets()[sheetIndex];
    const rule = ruleOn(sheet?.validations, row, col);
    if (!sheet || !rule) return { ok: true };
    const cellStyle = sheet.styles?.[styleKey(row, col)];
    const value = inputContent(raw, cellStyle?.numFmt, this.source.locale(), cellStyle?.formatCode);
    return checkCell(sheet.validations, row, col, value, raw, this.readerOn(sheetIndex));
  }

  /** Judges a value already resolved by a paste or data tool against the cell's rule. */
  public checkValue(
    sheetIndex: number,
    row: number,
    col: number,
    value: RawCellValue,
    text: string
  ): ValidationVerdict {
    const sheet = this.source.sheets()[sheetIndex];
    const rule = ruleOn(sheet?.validations, row, col);
    if (!sheet || !rule) return { ok: true };
    return checkCell(sheet.validations, row, col, value, text, this.readerOn(sheetIndex));
  }

  /** Refuses raw typed or pasted text if the target cell carries a "stop" rule that rejects it. */
  public assertAllowedInput(sheetIndex: number, row: number, col: number, raw: string): void {
    const verdict = this.checkInput(sheetIndex, row, col, raw);
    if (!verdict.ok && (verdict.rule.errorStyle ?? 'stop') === 'stop') {
      throw new ValidationRejectedError(verdict.rule);
    }
  }

  /** Refuses a resolved value if the target cell carries a "stop" rule that rejects it. */
  public assertAllowedValue(
    sheetIndex: number,
    row: number,
    col: number,
    value: RawCellValue,
    text: string
  ): void {
    const verdict = this.checkValue(sheetIndex, row, col, value, text);
    if (!verdict.ok && (verdict.rule.errorStyle ?? 'stop') === 'stop') {
      throw new ValidationRejectedError(verdict.rule);
    }
  }

  /** Refuses a clipboard payload paste or move before writing if any target cell rejects its value. */
  public assertAllowedPayload(
    sheetIndex: number,
    target: CellBounds,
    payload: ClipboardPayload,
    request: PasteRequest = { mode: 'all', transpose: false }
  ): void {
    if (request.mode === 'formats') return;
    const sheet = this.source.sheets()[sheetIndex];
    if (!sheet?.validations || sheet.validations.length === 0) return;
    for (const placement of planPlacements(payload, target, request.transpose)) {
      const source = payload.cells[placement.sourceRow]?.[placement.sourceCol];
      if (!source) continue;
      const isFormula = typeof source.raw === 'string' && source.raw.startsWith('=');
      if (isFormula && request.mode !== 'values') continue;
      const rawOrValue = isFormula ? (source.value ?? null) : source.raw;
      if (rawOrValue === null || rawOrValue === undefined || rawOrValue === '') continue;
      const cleanValue =
        typeof rawOrValue === 'string' && rawOrValue.startsWith("'")
          ? rawOrValue.slice(1)
          : rawOrValue;
      this.assertAllowedValue(
        sheetIndex,
        placement.targetRow,
        placement.targetCol,
        cleanValue as RawCellValue,
        String(cleanValue)
      );
    }
  }

  /**
   * The reader for the rules of one sheet. A range without a sheet of its own lies on
   * the rule's sheet, as it does for the user who wrote it.
   */
  private readerOn(sheetIndex: number): RuleReader {
    const literal = literalReader(this.source.locale());
    return {
      entriesOf: (source: ListSource): string[] => {
        const sheets = this.source.sheets();
        const wanted = source.sheet?.toLowerCase();
        const index = source.sheet === undefined ? sheetIndex : sheets.findIndex((sheet) => sheet.name.toLowerCase() === wanted);
        if (index < 0) return [];
        const { minRow, maxRow, minCol, maxCol } = normalizeRange(source.range);
        const entries: string[] = [];
        for (let row = minRow; row <= maxRow && entries.length < MAX_LIST_CELLS; row++) {
          for (let col = minCol; col <= maxCol && entries.length < MAX_LIST_CELLS; col++) {
            const text = this.source.display(index, row, col);
            if (text !== '') entries.push(text);
          }
        }
        return entries;
      },
      boundOf: (text: string, type): number | null => {
        const formula = text.trim();
        if (!formula.startsWith('=')) return literal.boundOf(text, type);
        const value = this.source.evaluate(sheetIndex, formula);
        return typeof value === 'number' && Number.isFinite(value) ? value : null;
      },
    };
  }
}
