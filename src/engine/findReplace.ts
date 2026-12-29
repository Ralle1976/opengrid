import type { CellAddress } from '../types/grid';
import { formatEvaluatedValue, styleKey } from './address';
import type { WorkbookEngine } from './workbookEngine';

function replaceSubstring(source: string, query: string, replacement: string, matchCase: boolean): string {
  if (!query) return source;
  if (matchCase) {
    return source.split(query).join(replacement);
  }
  const escaped = query.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  return source.replace(new RegExp(escaped, 'gi'), () => replacement);
}

function cellMatches(
  engine: WorkbookEngine,
  sheetIndex: number,
  row: number,
  col: number,
  needle: string,
  matchCase: boolean
): boolean {
  const raw = engine.getRawInput(sheetIndex, row, col);
  if (raw === '') return false;
  const { display } = formatEvaluatedValue(
    engine.getEvaluatedValue(sheetIndex, row, col),
    engine.getSheets()[sheetIndex].styles[styleKey(row, col)]?.numFmt
  );
  const hayRaw = matchCase ? raw : raw.toLowerCase();
  const hayDisplay = matchCase ? display : display.toLowerCase();
  return hayRaw.includes(needle) || hayDisplay.includes(needle);
}

/**
 * The cells of a sheet that hold the query. The rows the auto-filter hides are not
 * searched: they are not on the sheet for the user, the way a spreadsheet finds its way
 * through a filtered table.
 */
export function findCells(
  engine: WorkbookEngine,
  sheetIndex: number,
  query: string,
  matchCase = false,
  hiddenRows: ReadonlySet<number> = new Set()
): CellAddress[] {
  if (!engine.getSheets()[sheetIndex] || !query) return [];
  const needle = matchCase ? query : query.toLowerCase();
  const { rows, cols } = engine.contentSize(sheetIndex);
  const matches: CellAddress[] = [];

  for (let r = 0; r < rows; r++) {
    if (hiddenRows.has(r)) continue;
    for (let c = 0; c < cols; c++) {
      if (cellMatches(engine, sheetIndex, r, c, needle, matchCase)) matches.push({ row: r, col: c });
    }
  }
  return matches;
}

export function replaceCellMatch(
  engine: WorkbookEngine,
  sheetIndex: number,
  addr: CellAddress,
  query: string,
  replacement: string,
  matchCase = false
): boolean {
  if (!query) return false;
  // A text literal reaches the replacement with its apostrophe, so writing it back keeps it text.
  const raw = engine.getLiteralInput(sheetIndex, addr.row, addr.col);
  if (raw === '') return false;
  const next = replaceSubstring(raw, query, replacement, matchCase);
  if (next === raw) return false;
  engine.setCellInput(sheetIndex, addr.row, addr.col, next);
  return true;
}

/**
 * Replaces the query in every cell of a sheet that is shown, as one entry on the undo
 * stack. A row the auto-filter hides keeps its cells: a replacement touches what the
 * user sees.
 */
export function replaceAllInSheet(
  engine: WorkbookEngine,
  sheetIndex: number,
  query: string,
  replacement: string,
  matchCase = false,
  hiddenRows: ReadonlySet<number> = new Set()
): number {
  if (!engine.getSheets()[sheetIndex] || !query) return 0;
  const { rows, cols } = engine.contentSize(sheetIndex);
  const updates: Array<{ row: number; col: number; raw: string }> = [];

  for (let r = 0; r < rows; r++) {
    if (hiddenRows.has(r)) continue;
    for (let c = 0; c < cols; c++) {
      const raw = engine.getLiteralInput(sheetIndex, r, c);
      if (raw === '') continue;
      const next = replaceSubstring(raw, query, replacement, matchCase);
      if (next !== raw) updates.push({ row: r, col: c, raw: next });
    }
  }
  if (updates.length === 0) return 0;

  // One entry on the undo stack for the whole replacement.
  engine.setCells(sheetIndex, updates);
  return updates.length;
}
