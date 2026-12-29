import { HyperFormula } from 'hyperformula';
import type {
  ParsedDefinedName,
  ParsedSheetData,
  RawCellValue,
  SheetMeta,
} from '../types/grid';
import { styleKey } from './address';
import { toCanonicalFormula } from './formulaLocale';
import { registerFormulaParity } from './formulaParity';
import { inspectFormula } from './io/formulaSafety';
import { sanitizeFilter } from './autofilter';
import { sanitizeConditionalRules } from './conditionalFormat';
import { sanitizeCharts } from './chartFormat';
import { sanitizeComments } from './comments';
import { COLUMN_BUFFER, DEFAULT_COLS, DEFAULT_ROWS, ROW_BUFFER } from './gridDefaults';
import { clampFreeze } from './freezePanes';
import { sanitizeHidden } from './hidden';
import { sanitizeHyperlinks } from './hyperlinks';
import { MAX_COLUMNS, MAX_ROWS, MAX_SHEETS, sheetSizeProblem } from './limits';
import { sanitizeMerges } from './merges';
import { sanitizeRowHeights } from './rowHeights';
import { sanitizePageSetup } from './pageSetup';
import { sanitizeProtection } from './protection';
import { loadNames } from './names';
import { sanitizePivot } from './pivot/pivotDefinition';
import { rewriteSheetReferences, uniqueSheetNames } from './sheetNames';
import { renameRuleSheets, sanitizeRules } from './validation';
import { metadataExtent, sanitizeColWidths, sanitizeStyles } from './workbookSanitize';

export { sanitizeColWidths, sanitizeStyles };

/** What loading leaves behind: an engine that holds the sheets and the names, the names it could not take, and the cells it kept as text. */
export interface LoadedEngine {
  hf: HyperFormula;
  sheets: SheetMeta[];
  refusedNames: string[];
  /** How many cells that were formulas until now are kept as text, because the formula reaches out of the workbook. */
  keptCells: number;
}

const MAX_GRID = { rows: MAX_ROWS, cols: MAX_COLUMNS };

/**
 * Builds a fresh engine that holds the given sheets and names. When a sheet is refused,
 * nothing comes back: the engine is dropped and with it every trace of the failed load.
 */
export function buildWorkbook(source: ParsedSheetData[], definedNames: ParsedDefinedName[]): LoadedEngine {
  registerFormulaParity();
  const hf = HyperFormula.buildEmpty({ licenseKey: 'gpl-v3', precisionRounding: 14 });
  try {
    const { renames } = planSheetNames(source);
    const { sheets, keptCells } = fillWorkbook(hf, source);
    const refusedNames = loadNames(hf, sheets, definedNames, renames);
    // Loading is the first entry of the new history; undoing it would empty every sheet.
    hf.clearUndoStack();
    return { hf, sheets, refusedNames, keptCells };
  } catch (error) {
    // Only half filled, so the engine is dropped.
    hf.destroy();
    const reason = error instanceof Error ? error.message : String(error);
    throw new Error(`${reason} The open workbook was not changed.`);
  }
}

function loadCellContent(
  cell: RawCellValue,
  renames: Map<string, string>,
  keepAsText: boolean
): RawCellValue {
  if (typeof cell !== 'string') return cell;
  if (keepAsText && cell !== '') return `'${cell}`;
  if (cell.startsWith('=')) {
    const canonical = toCanonicalFormula(cell);
    return `=${rewriteSheetReferences(canonical.slice(1), renames)}`;
  }
  return cell;
}

function planSheetNames(source: ParsedSheetData[]): { names: string[]; renames: Map<string, string> } {
  const names = uniqueSheetNames(
    source.map((sheet, index) =>
      typeof sheet?.name === 'string' && sheet.name.trim() ? sheet.name : `Sheet${index + 1}`
    )
  );
  const renames = new Map<string, string>();
  source.forEach((sheet, index) => {
    if (typeof sheet?.name === 'string' && names[index] !== sheet.name) {
      renames.set(sheet.name, names[index]);
    }
  });
  return { names, renames };
}

/** Fills a fresh formula engine from the given sheets; throws before returning anything unusable. */
export function fillWorkbook(
  hf: HyperFormula,
  source: ParsedSheetData[]
): Pick<LoadedEngine, 'sheets' | 'keptCells'> {
  let keptCells = 0;
  if (source.length > MAX_SHEETS) {
    throw new Error(
      `The workbook has ${source.length} sheets, which is more than the ${MAX_SHEETS} sheets supported.`
    );
  }
  // Names are fixed first: a formula may point at a sheet whose name changes on the way.
  const { names, renames } = planSheetNames(source);
  const stamp = Date.now();

  const sheets = source.map((sheetData, index) => {
    const name = names[index];
    if (!sheetData || !Array.isArray(sheetData.data) || sheetData.data.some((row) => !Array.isArray(row))) {
      throw new Error(`Sheet "${name}" is not a table of rows and columns.`);
    }
    const cols = sheetData.data.reduce((widest, row) => Math.max(widest, row.length), 0);
    const problem = sheetSizeProblem(`Sheet "${name}"`, sheetData.data.length, cols);
    if (problem) throw new Error(problem);

    const added = hf.addSheet(name);
    const sheetId = hf.getSheetId(added);
    if (sheetId === undefined) throw new Error(`Sheet "${name}" could not be created.`);
    const textCellSet = new Set(
      Array.isArray(sheetData.textCells)
        ? sheetData.textCells.filter((key): key is string => typeof key === 'string')
        : []
    );
    const unsafeCellSet = new Set(
      Array.isArray(sheetData.unsafeCells)
        ? sheetData.unsafeCells
            .filter((cell) => cell && Number.isInteger(cell.row) && Number.isInteger(cell.col))
            .map((cell) => styleKey(cell.row, cell.col))
        : []
    );
    if (sheetData.data.length > 0) {
      hf.setSheetContent(
        sheetId,
        sheetData.data.map((row, r) =>
          row.map((cell, c) => {
            const key = styleKey(r, c);
            const reachesOut =
              typeof cell === 'string' && cell.startsWith('=') && !inspectFormula(cell).safe;
            const isUnsafe = unsafeCellSet.has(key) || reachesOut;
            // A formula that was one until now is text from here on, and the start says so; a cell a file
            // brought as text was said of when the file opened.
            if (reachesOut && !unsafeCellSet.has(key) && !textCellSet.has(key)) keptCells += 1;
            const keepText =
              !isUnsafe &&
              (textCellSet.has(key) || sheetData.styles?.[key]?.formatCode === '@');
            const safeCell =
              isUnsafe && typeof cell === 'string' && cell.startsWith('=') ? `'${cell}` : cell;
            return loadCellContent(safeCell, renames, keepText);
          })
        )
      );
    }
    const colWidths = sanitizeColWidths(sheetData.colWidths, MAX_COLUMNS);
    const rowHeights = sanitizeRowHeights(sheetData.rowHeights, MAX_ROWS);
    const styles = sanitizeStyles(sheetData.styles, MAX_GRID);
    const comments = sanitizeComments(sheetData.comments, MAX_GRID);
    const hyperlinks = sanitizeHyperlinks(sheetData.hyperlinks, MAX_GRID, renames);
    // Whole-column rules (up to MAX_ROWS) must survive load even on sparse sheets.
    const validations = sanitizeRules(renameRuleSheets(sheetData.validations, renames), MAX_GRID);
    const metaBounds = metadataExtent(sheetData, {
      styles,
      colWidths,
      rowHeights,
      comments,
      hyperlinks,
      validations,
    });
    const rows = Math.min(
      MAX_ROWS,
      Math.max(DEFAULT_ROWS, Math.max(sheetData.data.length, metaBounds.rows) + ROW_BUFFER)
    );
    const columns = Math.min(
      MAX_COLUMNS,
      Math.max(DEFAULT_COLS, Math.max(cols, metaBounds.cols) + COLUMN_BUFFER)
    );
    const hiddenRows = sanitizeHidden(sheetData.hiddenRows, rows);
    const hiddenCols = sanitizeHidden(sheetData.hiddenCols, columns);
    // A saved band belongs to the sheet it was saved from; the grid may have grown or shrunk since.
    const freeze = clampFreeze(sheetData.frozenRows, sheetData.frozenCols, { rows, cols: columns });
    const sheet = {
      id: `sheet-${index + 1}-${stamp}`,
      name: added,
      rows,
      cols: columns,
      colWidths,
      rowHeights,
      styles,
      frozenRows: freeze.rows,
      frozenCols: freeze.cols,
      merges: sanitizeMerges(sheetData.merges, { rows, cols: columns, frozenRows: freeze.rows, frozenCols: freeze.cols }),
    };
    const charts = sanitizeCharts(sheetData.charts, sheet);
    const redirectedRules =
      renames.size > 0 && sheetData.conditionalFormats
        ? sheetData.conditionalFormats.map((rule) => ({
            ...rule,
            value: rule.value.startsWith('=')
              ? `=${rewriteSheetReferences(rule.value.slice(1), renames)}`
              : rule.value,
            ...(rule.value2?.startsWith('=')
              ? { value2: `=${rewriteSheetReferences(rule.value2.slice(1), renames)}` }
              : {}),
          }))
        : sheetData.conditionalFormats;
    return {
      ...sheet,
      // A filter, its rules and the charts come from a file or a saved session, so they are cut to the sheet.
      filter: sanitizeFilter(sheetData.filter, sheet),
      hiddenRows,
      hiddenCols,
      conditionalFormats: sanitizeConditionalRules(redirectedRules, sheet),
      validations: validations.length > 0 ? validations : undefined,
      // A note and a link stay with the cells of the sheet; what lies beyond it is left out.
      comments,
      hyperlinks,
      protection: sanitizeProtection(sheetData.protection),
      charts: charts.length > 0 ? charts : undefined,
      pageSetup: sanitizePageSetup(sheetData.pageSetup, sheet),
      // A source sheet that got another name on the way in is found under that name again.
      pivot: sanitizePivot(sheetData.pivot, renames),
      ...(sheetData.hidden ? { hidden: sheetData.hidden } : {}),
    };
  });
  return { sheets, keptCells };
}
