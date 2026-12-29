import type { HyperFormula } from 'hyperformula';
import type { RawCellValue, SheetMeta } from '../types/grid';
import { copyMeta } from './history';
import { DEFAULT_COLS, DEFAULT_ROWS } from './gridDefaults';
import { renameJumps } from './hyperlinks';
import { MAX_SHEETS } from './limits';
import { isProtected, ProtectedSheetError } from './protection';
import { SheetNameError, rewriteSheetReferences, validateSheetName } from './sheetNames';
import { applyStructureOp, type StructureAxis, type StructureOp } from './structure';
import { renameRuleSheets } from './validation';
import type { SheetBook } from './sheetBook';

/**
 * The changes of the sheets themselves: a sheet that is added, renamed, copied,
 * moved, deleted, and the rows and columns that are inserted or taken away.
 *
 * The engine hands these over the way it hands the writes of the cells elsewhere:
 * every method runs its change through the host's history, so each stays one step
 * the user can take back.
 */

/** What the sheet's own changes need from the engine that hosts them. */
export interface SheetHost {
  book: SheetBook;
  hf: () => HyperFormula;
  sheetId: (sheetIndex: number) => number;
  /** Extracts a sheet's cells, so a copy of a sheet can hold them. */
  extractMatrix: (sheetIndex: number, includeFormulas?: boolean) => RawCellValue[][];
  /** Records a change of one whole sheet as one step of the undo history. */
  recordSheet: (sheetIndex: number, mutate: () => void) => SheetMeta[];
  /** Records a change that reaches every sheet of the workbook as one step. */
  recordWorkbook: (mutate: () => void) => SheetMeta[];
}

export class EngineSheets {
  constructor(private host: SheetHost) {}

  private get hf(): HyperFormula {
    return this.host.hf();
  }

  public addSheet(): SheetMeta[] {
    if (this.host.book.length >= MAX_SHEETS) {
      throw new Error(`A workbook can have at most ${MAX_SHEETS} sheets.`);
    }
    return this.host.recordWorkbook(() => {
      // Numbered like in Excel, one more than the sheet count; names that differ only in case still collide.
      const taken = new Set(this.host.book.names().map((name) => name.toLowerCase()));
      let number = this.host.book.length + 1;
      while (taken.has(`sheet${number}`)) number++;

      const added = this.hf.addSheet(`Sheet${number}`);
      this.host.book.add({
        id: `sheet-${Date.now()}-${number}`,
        name: added,
        rows: DEFAULT_ROWS,
        cols: DEFAULT_COLS,
        colWidths: {},
        styles: {},
        frozenRows: 0,
        frozenCols: 0,
        merges: [],
        conditionalFormats: [],
        charts: [],
      });
    });
  }

  public renameSheet(sheetIndex: number, newName: string): SheetMeta[] {
    const sheet = this.host.book.at(sheetIndex);
    if (!sheet) return this.host.book.all();
    const problem = validateSheetName(newName, this.host.book.names(), sheetIndex);
    if (problem) throw new SheetNameError(problem);

    const name = newName.trim();
    if (name === sheet.name) return this.host.book.all();
    const previous = sheet.name;
    // A rename touches the formulas of every sheet that names it.
    return this.host.recordWorkbook(() => {
      this.hf.renameSheet(this.host.sheetId(sheetIndex), name);
      this.host.book.renameAt(sheetIndex, name);
      // A pivot finds its source by the name alone, so the name follows the sheet.
      // Any conditional rule threshold pointing at the renamed sheet follows it too.
      const renames = new Map([[previous, name]]);
      for (const other of this.host.book.live()) {
        if (other.pivot?.source.sheetName === previous) other.pivot.source.sheetName = name;
        // A link that jumps to the renamed sheet follows it, and so does a rule that reads
        // the entries of a list, or a bound, from a range of it.
        other.hyperlinks = renameJumps(other.hyperlinks, renames);
        other.validations = renameRuleSheets(other.validations, renames);
        if (other.conditionalFormats && other.conditionalFormats.length > 0) {
          other.conditionalFormats = other.conditionalFormats.map((rule) => ({
            ...rule,
            value: rule.value.startsWith('=')
              ? `=${rewriteSheetReferences(rule.value.slice(1), renames)}`
              : rule.value,
            ...(rule.value2?.startsWith('=')
              ? { value2: `=${rewriteSheetReferences(rule.value2.slice(1), renames)}` }
              : {}),
          }));
        }
      }
    });
  }

  /**
   * Copies a sheet: its content, its look and its charts travel with it. The formulas
   * that name another sheet keep naming it, the way a spreadsheet keeps them.
   */
  public duplicateSheet(sheetIndex: number): SheetMeta[] {
    const sheet = this.host.book.at(sheetIndex);
    if (!sheet) return this.host.book.all();
    if (this.host.book.length >= MAX_SHEETS) {
      throw new Error(`A workbook can have at most ${MAX_SHEETS} sheets.`);
    }
    const data = this.host.extractMatrix(sheetIndex, true);
    const name = freeSheetName(this.host.book.names(), sheet.name);
    return this.host.recordWorkbook(() => {
      const added = this.hf.addSheet(name);
      const id = this.hf.getSheetId(added) ?? 0;
      for (let r = 0; r < data.length; r++) {
        for (let c = 0; c < data[r].length; c++) {
          const value = data[r][c];
          if (value === null || value === undefined) continue;
          this.hf.setCellContents({ sheet: id, row: r, col: c }, [[value]]);
        }
      }
      this.host.book.add({
        ...copyMeta(sheet),
        id: `sheet-${Date.now()}-${this.host.book.length + 1}`,
        name: added,
        charts: sheet.charts?.map((chart) => ({ ...chart, id: `${chart.id}-copy` })),
      });
    });
  }

  /** Moves a sheet to another place among the tabs. */
  public moveSheet(sheetIndex: number, targetIndex: number): SheetMeta[] {
    const sheets = this.host.book.live();
    if (sheetIndex < 0 || sheetIndex >= sheets.length) return this.host.book.all();
    const target = Math.max(0, Math.min(targetIndex, sheets.length - 1));
    if (target === sheetIndex) return this.host.book.all();
    return this.host.recordWorkbook(() => {
      const [moved] = sheets.splice(sheetIndex, 1);
      sheets.splice(target, 0, moved);
    });
  }

  /** Takes a sheet away. A locked sheet stays: taking it away would take every locked cell with it. */
  public deleteSheet(sheetIndex: number): SheetMeta[] {
    const sheet = this.host.book.at(sheetIndex);
    if (this.host.book.length <= 1 || !sheet) return this.host.book.all();
    if (isProtected(sheet)) throw new ProtectedSheetError();
    return this.host.recordWorkbook(() => {
      this.hf.removeSheet(this.host.sheetId(sheetIndex));
      this.host.book.removeAt(sheetIndex);
    });
  }

  /** Inserts rows at the given index; formulas that refer to them follow, like in Excel. */
  public insertRows(sheetIndex: number, atRow: number, count = 1): SheetMeta[] {
    return this.runStructureOp(sheetIndex, 'row', 'insert', atRow, count);
  }

  public deleteRows(sheetIndex: number, atRow: number, count = 1): SheetMeta[] {
    return this.runStructureOp(sheetIndex, 'row', 'delete', atRow, count);
  }

  public insertColumns(sheetIndex: number, atCol: number, count = 1): SheetMeta[] {
    return this.runStructureOp(sheetIndex, 'col', 'insert', atCol, count);
  }

  public deleteColumns(sheetIndex: number, atCol: number, count = 1): SheetMeta[] {
    return this.runStructureOp(sheetIndex, 'col', 'delete', atCol, count);
  }

  private runStructureOp(
    sheetIndex: number,
    axis: StructureAxis,
    op: StructureOp,
    at: number,
    count: number
  ): SheetMeta[] {
    const sheet = this.host.book.at(sheetIndex);
    if (!sheet) return this.host.book.all();
    // A locked sheet keeps its rows and columns: inserting or taking away one moves every cell.
    if (isProtected(sheet)) throw new ProtectedSheetError();
    // A structural step moves every cell of the sheet, so the whole sheet is measured.
    return this.host.recordSheet(sheetIndex, () => {
      applyStructureOp(this.hf, this.host.sheetId(sheetIndex), sheet, axis, op, at, count);
    });
  }
}

/** A name no sheet of the workbook has yet: the copy of a sheet gets its own. */
function freeSheetName(taken: string[], wanted: string): string {
  const used = new Set(taken.map((name) => name.toLowerCase()));
  let number = 1;
  let candidate = `${wanted} (${number})`;
  while (used.has(candidate.toLowerCase())) {
    number += 1;
    candidate = `${wanted} (${number})`;
  }
  return candidate;
}
