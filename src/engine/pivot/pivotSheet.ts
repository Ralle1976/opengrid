import type { CellValue, HyperFormula } from 'hyperformula';
import type { CellBounds, RawCellValue, SheetMeta } from '../../types/grid';
import type { PivotDefinition, PivotRefusal, PivotTexts } from '../../types/pivot';
import type { SheetHost } from '../engineSheets';
import { COLUMN_BUFFER, DEFAULT_COLS, DEFAULT_ROWS, ROW_BUFFER } from '../gridDefaults';
import { MAX_COLUMNS, MAX_ROWS, MAX_SHEETS } from '../limits';
import { PIVOT_TEXTS } from './buildPivot';
import { pivotEngineOf } from './createPivotEngine';
import { copyPivot } from './pivotDefinition';
import { isProtected, ProtectedSheetError } from '../protection';
import { layoutPivot, type PivotLayout } from './pivotLayout';
import {
  PivotRefusalError,
  fieldNamesOf,
  pivotRefusal,
  sourceMissing,
  sourceSizeRefusal,
  targetRefusal,
  workbookFullRefusal,
} from './pivotRules';

/** What the pivot sheets need from the engine that hosts them. */
export type PivotHost = Pick<
  SheetHost,
  'book' | 'hf' | 'sheetId' | 'recordSheet' | 'recordWorkbook'
>;

/** A pivot that is built and laid out, with the definition its sheet keeps. */
interface Plan {
  layout: PivotLayout;
  stored: PivotDefinition;
}

/** The value a cell holds the way a pivot reads it: nothing, a number, a flag or a text. */
function valueOf(cell: CellValue | undefined): RawCellValue {
  if (cell === null || cell === undefined) return null;
  return typeof cell === 'object' ? cell.value : cell;
}

/**
 * The pivot sheets of a workbook. The definition of a pivot stands on the sheet it
 * writes into, so making that sheet and rebuilding it both start from here, and each
 * is one step of the undo history. Everything that could stop a pivot is decided
 * before the first cell is written.
 */
export class PivotSheets {
  constructor(private host: PivotHost) {}

  private get hf(): HyperFormula {
    return this.host.hf();
  }

  /** The cells inside the bounds of the sheet of that name, or null when the workbook has none. */
  public read(sheetName: string, bounds: CellBounds): RawCellValue[][] | null {
    const sheetIndex = this.host.book.names().indexOf(sheetName);
    if (sheetIndex === -1) return null;
    const sheetId = this.host.sheetId(sheetIndex);
    const matrix: RawCellValue[][] = [];
    for (let row = bounds.minRow; row <= bounds.maxRow; row++) {
      const line: RawCellValue[] = [];
      for (let col = bounds.minCol; col <= bounds.maxCol; col++) {
        line.push(valueOf(this.hf.getCellValue({ sheet: sheetId, row, col })));
      }
      matrix.push(line);
    }
    return matrix;
  }

  /**
   * Builds the pivot and checks everything that could stop it. `target` is the name of
   * the new sheet, or null when the sheet the pivot already stands on is rebuilt.
   */
  private plan(
    target: string | null,
    definition: PivotDefinition,
    texts: PivotTexts
  ): Plan | PivotRefusal {
    const { sheetName, bounds, hasHeader } = definition.source;
    const tooLarge = sourceSizeRefusal(definition);
    if (tooLarge) return tooLarge;
    const cells = this.read(sheetName, bounds);
    if (!cells) return sourceMissing(sheetName);
    const refusal =
      (target !== null && this.host.book.length >= MAX_SHEETS ? workbookFullRefusal() : null) ??
      pivotRefusal(cells, definition) ??
      (target === null ? null : targetRefusal(target, this.host.book.names()));
    if (refusal) return refusal;

    const table = pivotEngineOf((name, range) => this.read(name, range)).build(sheetName, bounds, {
      rows: definition.rows,
      columns: definition.columns,
      values: definition.values,
      hasHeader,
      totals: definition.totals,
      texts,
    });
    // The names the header reads now are what the sheet keeps: the header row of the
    // table names the row fields by them, and a refresh holds the source to them.
    const stored = copyPivot({ ...definition, fieldNames: fieldNamesOf(cells, definition) });
    const layout = layoutPivot(table, stored, texts);
    return layout.refusal ?? { layout, stored };
  }

  /** Why no pivot can be made into a new sheet of this name, or null when one can. Nothing is written. */
  public refusal(target: string, definition: PivotDefinition): PivotRefusal | null {
    const plan = this.plan(target.trim(), definition, PIVOT_TEXTS);
    return 'code' in plan ? plan : null;
  }

  /**
   * Makes the sheet a pivot writes into, as one step of the undo history: the sheet,
   * its cells and the definition a refresh reads. Throws the first reason the pivot
   * cannot be built, and then nothing is written.
   */
  public insert(
    target: string,
    definition: PivotDefinition,
    texts: PivotTexts = PIVOT_TEXTS
  ): SheetMeta[] {
    const plan = this.plan(target.trim(), definition, texts);
    if ('code' in plan) throw new PivotRefusalError(plan);
    const { rows, cols, cells, styles } = plan.layout;
    return this.host.recordWorkbook(() => {
      const added = this.hf.addSheet(target.trim());
      const sheetId = this.hf.getSheetId(added) ?? 0;
      this.hf.setSheetContent(sheetId, cells);
      this.host.book.add({
        id: `sheet-${Date.now()}-${this.host.book.length + 1}`,
        name: added,
        rows: Math.min(MAX_ROWS, Math.max(DEFAULT_ROWS, rows + ROW_BUFFER)),
        cols: Math.min(MAX_COLUMNS, Math.max(DEFAULT_COLS, cols + COLUMN_BUFFER)),
        colWidths: {},
        styles,
        frozenRows: 0,
        frozenCols: 0,
        merges: [],
        pivot: plan.stored,
      });
    });
  }

  /**
   * Builds the pivot of a sheet again from its source and overwrites the sheet whole,
   * a smaller table included, as one step of the undo history. The definition stays.
   * Throws the first reason the pivot cannot be built, and then nothing is written; a locked
   * sheet refuses the refresh the way it refuses every other write.
   */
  public refresh(sheetIndex: number, texts: PivotTexts = PIVOT_TEXTS): SheetMeta[] {
    const sheet = this.host.book.at(sheetIndex);
    if (!sheet?.pivot) throw new Error(`Sheet ${sheetIndex + 1} is not the target of a pivot.`);
    if (isProtected(sheet)) throw new ProtectedSheetError();
    const plan = this.plan(null, sheet.pivot, texts);
    if ('code' in plan) throw new PivotRefusalError(plan);
    const { rows, cols, cells, styles } = plan.layout;
    return this.host.recordSheet(sheetIndex, () => {
      this.hf.setSheetContent(this.host.sheetId(sheetIndex), cells);
      sheet.styles = styles;
      // The cells are written whole, so what stood on the old ones goes with them: a merged
      // block would cover a value of the new table, and a note, a link or a rule at a place the
      // new table no longer has would speak of a cell that is gone.
      sheet.merges = [];
      sheet.comments = undefined;
      sheet.hyperlinks = undefined;
      sheet.filter = undefined;
      sheet.validations = undefined;
      sheet.conditionalFormats = undefined;
      sheet.rows = Math.max(sheet.rows, Math.min(MAX_ROWS, rows + ROW_BUFFER));
      sheet.cols = Math.max(sheet.cols, Math.min(MAX_COLUMNS, cols + COLUMN_BUFFER));
    });
  }
}
