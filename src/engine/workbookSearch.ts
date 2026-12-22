import { formatCellRef, formatEvaluatedValue, formatRangeRef, normalizeRange, styleKey } from './address';
import { toLocalizedFormula, type FormulaLocale } from './formulaLocale';
import { sheetPrefix } from './sheetNames';
import type { WorkbookEngine } from './workbookEngine';

export type SearchScope = 'sheet' | 'workbook';
export type SearchMatchKind = 'value' | 'formula' | 'name';

export interface WorkbookSearchMatch {
  kind: SearchMatchKind;
  sheetIndex: number;
  sheetName: string;
  row: number;
  col: number;
  endRow?: number;
  endCol?: number;
  locationLabel: string;
  preview: string;
  name?: string;
}

export interface WorkbookSearchOptions {
  scope?: SearchScope;
  activeSheetIndex?: number;
  matchCase?: boolean;
  searchInFormulas?: boolean;
  searchInNames?: boolean;
  locale?: FormulaLocale;
  maxMatches?: number;
}

export interface WorkbookSearchResult {
  matches: WorkbookSearchMatch[];
  truncated: boolean;
}

const DEFAULT_MAX_MATCHES = 1000;
const ASYNC_CHUNK_CELLS = 2500;

interface SearchContext {
  engine: WorkbookEngine;
  needle: string;
  matchCase: boolean;
  searchInFormulas: boolean;
  searchInNames: boolean;
  locale: FormulaLocale;
  maxMatches: number;
  scope: SearchScope;
  activeSheetIndex: number;
}

function buildContext(engine: WorkbookEngine, query: string, options: WorkbookSearchOptions): SearchContext {
  const matchCase = options.matchCase ?? false;
  return {
    engine,
    needle: matchCase ? query : query.toLowerCase(),
    matchCase,
    searchInFormulas: options.searchInFormulas ?? true,
    searchInNames: options.searchInNames ?? true,
    locale: options.locale ?? 'en',
    maxMatches: options.maxMatches ?? DEFAULT_MAX_MATCHES,
    scope: options.scope ?? 'sheet',
    activeSheetIndex: options.activeSheetIndex ?? 0,
  };
}

function targetSheetIndices(engine: WorkbookEngine, scope: SearchScope, activeSheetIndex: number): number[] {
  const sheets = engine.getSheets();
  if (scope === 'sheet') {
    return sheets[activeSheetIndex] ? [activeSheetIndex] : [];
  }
  return sheets.map((_, index) => index);
}

function fold(text: string, matchCase: boolean): string {
  return matchCase ? text : text.toLowerCase();
}

function formatLocation(sheetName: string, row: number, col: number, crossSheet: boolean): string {
  const addr = formatCellRef(row, col);
  return crossSheet ? `${sheetPrefix(sheetName)}${addr}` : addr;
}

function scanCell(
  ctx: SearchContext,
  sheetIndex: number,
  sheetName: string,
  row: number,
  col: number
): WorkbookSearchMatch | null {
  const { engine, needle, matchCase, searchInFormulas, locale, activeSheetIndex } = ctx;
  const raw = engine.getRawInput(sheetIndex, row, col);
  if (raw === '') return null;

  const sheet = engine.getSheets()[sheetIndex];
  const style = sheet?.styles[styleKey(row, col)];
  const { display } = formatEvaluatedValue(
    engine.getEvaluatedValue(sheetIndex, row, col),
    style?.numFmt,
    locale,
    style?.currencyCode,
    style?.decimals,
    style?.formatCode
  );
  const crossSheet = sheetIndex !== activeSheetIndex;
  const isFormula = raw.startsWith('=');

  if (fold(display, matchCase).includes(needle) || (!isFormula && fold(raw, matchCase).includes(needle))) {
    return {
      kind: 'value',
      sheetIndex,
      sheetName,
      row,
      col,
      locationLabel: formatLocation(sheetName, row, col, crossSheet),
      preview: display || raw,
    };
  }

  if (isFormula && searchInFormulas) {
    const localized = locale === 'de' ? toLocalizedFormula(raw, 'de') : raw;
    if (fold(raw, matchCase).includes(needle) || fold(localized, matchCase).includes(needle)) {
      return {
        kind: 'formula',
        sheetIndex,
        sheetName,
        row,
        col,
        locationLabel: formatLocation(sheetName, row, col, crossSheet),
        preview: localized,
      };
    }
  }

  return null;
}

function collectNameMatches(
  ctx: SearchContext,
  hiddenBySheet: Map<number, ReadonlySet<number>>,
  matches: WorkbookSearchMatch[]
): boolean {
  if (!ctx.searchInNames) return false;
  const sheets = ctx.engine.getSheets();
  for (const entry of ctx.engine.names.list()) {
    if (matches.length >= ctx.maxMatches) return true;
    const ref = entry.refersTo;
    if (!ref || !sheets[ref.sheetIndex]) continue;
    if (ctx.scope === 'sheet' && ref.sheetIndex !== ctx.activeSheetIndex) continue;

    const bounds = normalizeRange(ref.range);
    const hidden = hiddenBySheet.get(ref.sheetIndex) ?? ctx.engine.effectiveHiddenRows(ref.sheetIndex);
    hiddenBySheet.set(ref.sheetIndex, hidden);
    let anyVisibleRow = false;
    for (let r = bounds.minRow; r <= bounds.maxRow; r++) {
      if (!hidden.has(r)) {
        anyVisibleRow = true;
        break;
      }
    }
    if (!anyVisibleRow) continue;

    const localizedExpr = ctx.locale === 'de' ? toLocalizedFormula(entry.expression, 'de') : entry.expression;
    const nameHit = fold(entry.name, ctx.matchCase).includes(ctx.needle);
    const exprHit =
      ctx.searchInFormulas &&
      (fold(entry.expression, ctx.matchCase).includes(ctx.needle) ||
        fold(localizedExpr, ctx.matchCase).includes(ctx.needle));
    if (!nameHit && !exprHit) continue;

    const targetSheet = sheets[ref.sheetIndex];
    const refLabel = formatRangeRef(ref.range);
    matches.push({
      kind: 'name',
      sheetIndex: ref.sheetIndex,
      sheetName: targetSheet.name,
      row: bounds.minRow,
      col: bounds.minCol,
      endRow: bounds.maxRow,
      endCol: bounds.maxCol,
      locationLabel: `${sheetPrefix(targetSheet.name)}${refLabel}`,
      preview: `${entry.name} (${refLabel})`,
      name: entry.name,
    });
  }
  return false;
}

/** Rough populated cell count across target sheets, used to decide async chunking. */
export function estimateSearchCellCount(
  engine: WorkbookEngine,
  scope: SearchScope = 'sheet',
  activeSheetIndex = 0
): number {
  let total = 0;
  for (const sIdx of targetSheetIndices(engine, scope, activeSheetIndex)) {
    const { rows, cols } = engine.contentSize(sIdx);
    total += rows * cols;
  }
  return total;
}

/** Searches values, formulas (canonical and localized), and defined names across one or all sheets. */
export function searchWorkbook(
  engine: WorkbookEngine,
  query: string,
  options: WorkbookSearchOptions = {}
): WorkbookSearchResult {
  if (!query) return { matches: [], truncated: false };
  const ctx = buildContext(engine, query, options);
  const sheets = engine.getSheets();
  const indices = targetSheetIndices(engine, ctx.scope, ctx.activeSheetIndex);
  const hiddenBySheet = new Map<number, ReadonlySet<number>>();
  const matches: WorkbookSearchMatch[] = [];

  for (const sIdx of indices) {
    const sheet = sheets[sIdx];
    if (!sheet) continue;
    const hidden = engine.effectiveHiddenRows(sIdx);
    hiddenBySheet.set(sIdx, hidden);
    const { rows, cols } = engine.contentSize(sIdx);
    for (let r = 0; r < rows; r++) {
      if (hidden.has(r)) continue;
      for (let c = 0; c < cols; c++) {
        if (matches.length >= ctx.maxMatches) {
          return { matches, truncated: true };
        }
        const hit = scanCell(ctx, sIdx, sheet.name, r, c);
        if (hit) matches.push(hit);
      }
    }
  }

  const truncated = collectNameMatches(ctx, hiddenBySheet, matches);
  return { matches, truncated };
}

/** Chunked workbook search that yields between row batches so huge grids never block the UI thread. */
export async function searchWorkbookAsync(
  engine: WorkbookEngine,
  query: string,
  options: WorkbookSearchOptions = {},
  shouldCancel?: () => boolean
): Promise<WorkbookSearchResult> {
  if (!query) return { matches: [], truncated: false };
  const ctx = buildContext(engine, query, options);
  const sheets = engine.getSheets();
  const indices = targetSheetIndices(engine, ctx.scope, ctx.activeSheetIndex);
  const hiddenBySheet = new Map<number, ReadonlySet<number>>();
  const matches: WorkbookSearchMatch[] = [];
  let budget = ASYNC_CHUNK_CELLS;

  for (const sIdx of indices) {
    const sheet = sheets[sIdx];
    if (!sheet) continue;
    const hidden = engine.effectiveHiddenRows(sIdx);
    hiddenBySheet.set(sIdx, hidden);
    const { rows, cols } = engine.contentSize(sIdx);
    for (let r = 0; r < rows; r++) {
      if (shouldCancel?.()) return { matches: [], truncated: false };
      if (hidden.has(r)) continue;
      for (let c = 0; c < cols; c++) {
        if (matches.length >= ctx.maxMatches) {
          return { matches, truncated: true };
        }
        const hit = scanCell(ctx, sIdx, sheet.name, r, c);
        if (hit) matches.push(hit);
      }
      budget -= Math.max(1, cols);
      if (budget <= 0) {
        budget = ASYNC_CHUNK_CELLS;
        await new Promise<void>((resolve) => setTimeout(resolve, 0));
        if (shouldCancel?.()) return { matches: [], truncated: false };
      }
    }
  }

  const truncated = collectNameMatches(ctx, hiddenBySheet, matches);
  return { matches, truncated };
}
