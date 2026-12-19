import { DetailedCellError, ErrorType, type HyperFormula, type SimpleCellAddress, type SimpleCellRange } from 'hyperformula';
import type {
  AuditNodeRef, AuditOverlayRole, AuditRangeRef, FormulaErrorCode,
  FormulaErrorDiagnostic, FormulaTraceResult, WorkbookAuditSummary,
} from '../types/formulaAudit';
import type { SheetMeta } from '../types/grid';
import { formatCellRef, formatEvaluatedValue, styleKey } from './address';
import type { FormulaLocale } from './formulaLocale';
import { sheetPrefix } from './sheetNames';
import { displayInputOf, rawInputOf, sheetIdOf } from './workbookRead';

const MAX_RANGE_EXPAND = 256;
const MAX_AUDIT_NODES = 500;

interface SheetEntry {
  sheetIndex: number;
  sheet: SheetMeta;
}

interface TraverseContext {
  hf: HyperFormula;
  sheets: SheetMeta[];
  sheetById: Map<number, SheetEntry>;
  exprToName: Map<string, string>;
  originAddr: SimpleCellAddress;
  originSheetIndex: number;
  locale: FormulaLocale;
  maxDepth: number;
}

const ERROR_META: Record<FormulaErrorCode, { reasonKey: string; hintKey: string }> = {
  '#REF!': { reasonKey: 'formulaAudit.error.ref.reason', hintKey: 'formulaAudit.error.ref.hint' },
  '#DIV/0!': { reasonKey: 'formulaAudit.error.divZero.reason', hintKey: 'formulaAudit.error.divZero.hint' },
  '#VALUE!': { reasonKey: 'formulaAudit.error.value.reason', hintKey: 'formulaAudit.error.value.hint' },
  '#NAME?': { reasonKey: 'formulaAudit.error.name.reason', hintKey: 'formulaAudit.error.name.hint' },
  '#CYCLE!': { reasonKey: 'formulaAudit.error.cycle.reason', hintKey: 'formulaAudit.error.cycle.hint' },
  '#N/A': { reasonKey: 'formulaAudit.error.na.reason', hintKey: 'formulaAudit.error.na.hint' },
  '#NUM!': { reasonKey: 'formulaAudit.error.num.reason', hintKey: 'formulaAudit.error.num.hint' },
  '#NULL!': { reasonKey: 'formulaAudit.error.null.reason', hintKey: 'formulaAudit.error.null.hint' },
};

const HF_ERROR_MAP: Partial<Record<ErrorType, FormulaErrorCode>> = {
  [ErrorType.REF]: '#REF!',
  [ErrorType.DIV_BY_ZERO]: '#DIV/0!',
  [ErrorType.VALUE]: '#VALUE!',
  [ErrorType.NAME]: '#NAME?',
  [ErrorType.CYCLE]: '#CYCLE!',
  [ErrorType.NA]: '#N/A',
  [ErrorType.NUM]: '#NUM!',
  [ErrorType.SPILL]: '#REF!',
};

const LITERAL_ERRORS = new Set<string>(Object.keys(ERROR_META));

function buildSheetIdMap(hf: HyperFormula, sheets: SheetMeta[]): Map<number, SheetEntry> {
  const map = new Map<number, SheetEntry>();
  for (let i = 0; i < sheets.length; i++) {
    const id = hf.getSheetId(sheets[i].name);
    if (id !== undefined) map.set(id, { sheetIndex: i, sheet: sheets[i] });
  }
  return map;
}

function buildNameLookup(hf: HyperFormula): Map<string, string> {
  const exprToName = new Map<string, string>();
  const counts = new Map<string, number>();
  for (const entry of hf.getAllNamedExpressionsSerialized()) {
    const key = String(entry.expression);
    counts.set(key, (counts.get(key) ?? 0) + 1);
    exprToName.set(key, entry.name);
  }
  for (const [expr, count] of counts) {
    if (count > 1) exprToName.delete(expr);
  }
  return exprToName;
}

const isRangeRef = (item: SimpleCellAddress | SimpleCellRange): item is SimpleCellRange =>
  'start' in item && 'end' in item;

const hfItemKey = (item: SimpleCellAddress | SimpleCellRange): string =>
  isRangeRef(item)
    ? `R:${item.start.sheet}:${item.start.row}:${item.start.col}:${item.end.row}:${item.end.col}`
    : `C:${item.sheet}:${item.row}:${item.col}`;

export const auditCellKey = (sheetIndex: number, row: number, col: number): string =>
  `${sheetIndex}:${row}:${col}`;

function safeNeighbors(
  fn: (target: SimpleCellAddress | SimpleCellRange) => (SimpleCellAddress | SimpleCellRange)[],
  target: SimpleCellAddress | SimpleCellRange
): (SimpleCellAddress | SimpleCellRange)[] {
  try {
    return fn(target);
  } catch {
    return [];
  }
}

function resolveNamedVia(hf: HyperFormula, exprToName: Map<string, string>, addr: SimpleCellAddress, fallback?: string): string | undefined {
  const expr = hf.getCellFormula(addr);
  return (expr !== undefined ? exprToName.get(expr) : undefined) ?? fallback;
}

function buildNodeRef(ctx: TraverseContext, entry: SheetEntry, row: number, col: number, depth: number, viaName?: string): AuditNodeRef {
  const { hf, sheets, originSheetIndex, locale } = ctx;
  const sheetId = sheetIdOf(hf, sheets, entry.sheetIndex);
  const style = entry.sheet.styles[styleKey(row, col)];
  const address = formatCellRef(row, col);
  const qualifiedAddress = `${sheetPrefix(entry.sheet.name)}${address}`;
  const isCrossSheet = entry.sheetIndex !== originSheetIndex;
  const { display } = formatEvaluatedValue(
    hf.getCellValue({ sheet: sheetId, row, col }),
    style?.numFmt,
    locale,
    style?.currencyCode,
    style?.decimals
  );
  const hasFormula = hf.getCellFormula({ sheet: sheetId, row, col }) !== undefined;
  return {
    sheetIndex: entry.sheetIndex,
    sheetName: entry.sheet.name,
    row,
    col,
    address,
    qualifiedAddress,
    label: isCrossSheet ? qualifiedAddress : address,
    depth,
    displayValue: display,
    formula: hasFormula ? displayInputOf(hf, sheets, entry.sheetIndex, row, col, locale) : undefined,
    viaName,
    isCrossSheet,
    crossSheet: isCrossSheet,
  };
}

function buildRangeRef(
  entry: SheetEntry,
  bounds: { minRow: number; maxRow: number; minCol: number; maxCol: number },
  originSheetIndex: number,
  depth: number,
  viaName?: string
): AuditRangeRef {
  const { minRow, maxRow, minCol, maxCol } = bounds;
  const start = formatCellRef(minRow, minCol);
  const rangeRef = minRow === maxRow && minCol === maxCol ? start : `${start}:${formatCellRef(maxRow, maxCol)}`;
  const qualifiedRange = `${sheetPrefix(entry.sheet.name)}${rangeRef}`;
  const isCrossSheet = entry.sheetIndex !== originSheetIndex;
  return {
    sheetIndex: entry.sheetIndex, sheetName: entry.sheet.name, minRow, maxRow, minCol, maxCol,
    rangeRef, qualifiedRange, label: isCrossSheet ? qualifiedRange : rangeRef, depth, viaName, isCrossSheet, crossSheet: isCrossSheet,
  };
}

function traverseGraph(
  ctx: TraverseContext,
  direction: 'precedents' | 'dependents'
): { nodes: AuditNodeRef[]; ranges: AuditRangeRef[]; hasCycle: boolean; truncated: boolean } {
  const { hf, sheetById, exprToName, originAddr, originSheetIndex, maxDepth } = ctx;
  const readNeighbors = (t: SimpleCellAddress | SimpleCellRange) =>
    safeNeighbors((arg) => (direction === 'precedents' ? hf.getCellPrecedents(arg) : hf.getCellDependents(arg)), t);
  const nodeMap = new Map<string, AuditNodeRef>();
  const ranges: AuditRangeRef[] = [];
  const expanded = new Set<string>();
  const queue: Array<{ item: SimpleCellAddress | SimpleCellRange; depth: number; viaName?: string }> = [{ item: originAddr, depth: 0 }];
  let hasCycle = false;
  let truncated = false;

  const recordCell = (entry: SheetEntry, sheetId: number, row: number, col: number, depth: number, viaName?: string) => {
    if (entry.sheetIndex === originSheetIndex && row === originAddr.row && col === originAddr.col) {
      hasCycle = true;
      return;
    }
    if (nodeMap.size >= MAX_AUDIT_NODES) {
      truncated = true;
      return;
    }
    const key = auditCellKey(entry.sheetIndex, row, col);
    if (!nodeMap.has(key)) {
      nodeMap.set(key, buildNodeRef(ctx, entry, row, col, depth, viaName));
      if (depth < maxDepth) queue.push({ item: { sheet: sheetId, row, col }, depth });
    }
  };

  while (queue.length > 0) {
    const { item, depth, viaName } = queue.shift()!;
    const expKey = `${hfItemKey(item)}:${viaName ?? ''}`;
    if (expanded.has(expKey)) continue;
    expanded.add(expKey);

    for (const next of readNeighbors(item)) {
      if (isRangeRef(next)) {
        if (direction === 'dependents') {
          queue.push({ item: next, depth, viaName });
          continue;
        }
        if (next.start.sheet !== next.end.sheet) continue;
        const entry = sheetById.get(next.start.sheet);
        if (!entry) continue;
        const minRow = Math.max(0, Math.min(next.start.row, next.end.row));
        const maxRow = Math.max(minRow, Math.max(next.start.row, next.end.row));
        const minCol = Math.max(0, Math.min(next.start.col, next.end.col));
        const maxCol = Math.max(minCol, Math.max(next.start.col, next.end.col));
        ranges.push(buildRangeRef(entry, { minRow, maxRow, minCol, maxCol }, originSheetIndex, depth + 1, viaName));
        if ((maxRow - minRow + 1) * (maxCol - minCol + 1) > MAX_RANGE_EXPAND) {
          truncated = true;
          continue;
        }
        for (let r = minRow; r <= maxRow; r++) {
          for (let c = minCol; c <= maxCol; c++) recordCell(entry, next.start.sheet, r, c, depth + 1, viaName);
        }
        continue;
      }
      if (next.sheet === -1) {
        queue.push({ item: next, depth, viaName: resolveNamedVia(hf, exprToName, next, viaName) });
        continue;
      }
      if (next.row < 0 || next.col < 0) continue;
      const entry = sheetById.get(next.sheet);
      if (entry) recordCell(entry, next.sheet, next.row, next.col, depth + 1, viaName);
    }
  }

  return { nodes: [...nodeMap.values()], ranges, hasCycle, truncated };
}

/** Resolves a HyperFormula cell value to a canonical spreadsheet error code, or null. */
export function resolveErrorCode(val: unknown): FormulaErrorCode | null {
  if (val instanceof DetailedCellError || (typeof val === 'object' && val !== null && 'type' in val && 'value' in val)) {
    const err = val as { type?: ErrorType; value?: unknown };
    if (err.type && err.type in HF_ERROR_MAP) return HF_ERROR_MAP[err.type] ?? null;
    if (typeof err.value === 'string' && LITERAL_ERRORS.has(err.value.toUpperCase())) {
      return err.value.toUpperCase() as FormulaErrorCode;
    }
    if (err.type === ErrorType.ERROR) return '#VALUE!';
    return null;
  }
  if (typeof val === 'string' && LITERAL_ERRORS.has(val.toUpperCase())) {
    return val.toUpperCase() as FormulaErrorCode;
  }
  return null;
}

/** Traces precedents, dependents, ranges, and cycle status for a single cell across sheets. */
export function traceFormulaCell(
  hf: HyperFormula,
  sheets: SheetMeta[],
  locale: FormulaLocale,
  sheetIndex: number,
  row: number,
  col: number,
  maxDepth = 8
): FormulaTraceResult {
  const originSheetId = sheetIdOf(hf, sheets, sheetIndex);
  const sheetById = buildSheetIdMap(hf, sheets);
  const exprToName = buildNameLookup(hf);
  const originAddr: SimpleCellAddress = { sheet: originSheetId, row, col };
  const originEntry = sheetById.get(originSheetId) ?? { sheetIndex, sheet: sheets[sheetIndex] };
  const ctx: TraverseContext = {
    hf, sheets, sheetById, exprToName, originAddr, originSheetIndex: sheetIndex, locale, maxDepth: Math.max(1, maxDepth),
  };
  const origin = buildNodeRef(ctx, originEntry, row, col, 0);
  const hasFormula = hf.getCellFormula(originAddr) !== undefined;
  const errorCode = resolveErrorCode(hf.getCellValue(originAddr));
  const prec = traverseGraph(ctx, 'precedents');
  const dep = traverseGraph(ctx, 'dependents');

  return {
    origin,
    canonicalFormula: hasFormula ? rawInputOf(hf, sheets, sheetIndex, row, col) : undefined,
    localizedFormula: hasFormula ? origin.formula : undefined,
    evaluatedDisplay: origin.displayValue,
    errorCode,
    precedents: prec.nodes,
    dependents: dep.nodes,
    precedentRanges: prec.ranges,
    dependentRanges: dep.ranges,
    hasCycle: errorCode === '#CYCLE!' || prec.hasCycle || dep.hasCycle,
    truncated: prec.truncated || dep.truncated,
  };
}

/** Scans every live sheet for formula errors with diagnostic reason and hint keys. */
export function auditWorkbookErrors(hf: HyperFormula, sheets: SheetMeta[], locale: FormulaLocale = 'en'): WorkbookAuditSummary {
  const errors: FormulaErrorDiagnostic[] = [];
  const countsByCode: Partial<Record<FormulaErrorCode, number>> = {};
  const sheetsWithErrorsSet = new Set<number>();

  for (let sheetIndex = 0; sheetIndex < sheets.length; sheetIndex++) {
    const sheet = sheets[sheetIndex];
    const sheetId = sheetIdOf(hf, sheets, sheetIndex);
    const { height, width } = hf.getSheetDimensions(sheetId);
    for (let r = 0; r < height; r++) {
      for (let c = 0; c < width; c++) {
        const val = hf.getCellValue({ sheet: sheetId, row: r, col: c });
        const code = resolveErrorCode(val);
        if (!code) continue;
        const address = formatCellRef(r, c);
        const qualifiedAddress = `${sheetPrefix(sheet.name)}${address}`;
        const rawMessage =
          typeof val === 'object' && val !== null && 'message' in val && typeof val.message === 'string' && val.message
            ? val.message : undefined;
        errors.push({
          sheetIndex, sheetName: sheet.name, row: r, col: c, address, qualifiedAddress, label: qualifiedAddress,
          code, formula: displayInputOf(hf, sheets, sheetIndex, r, c, locale), rawMessage, ...ERROR_META[code],
        });
        countsByCode[code] = (countsByCode[code] ?? 0) + 1;
        sheetsWithErrorsSet.add(sheetIndex);
      }
    }
  }
  return { errors, countsByCode, totalErrors: errors.length, sheetsWithErrors: sheetsWithErrorsSet.size };
}

const matchesRole = (nodes: readonly AuditNodeRef[], ranges: readonly AuditRangeRef[], sheetIndex: number, row: number, col: number): boolean =>
  nodes.some((n) => n.sheetIndex === sheetIndex && n.row === row && n.col === col) ||
  ranges.some((rg) => rg.sheetIndex === sheetIndex && row >= rg.minRow && row <= rg.maxRow && col >= rg.minCol && col <= rg.maxCol);

/** Looks up the visual overlay role for a grid cell given an active trace and optional error index. */
export function cellAuditRoleOf(
  trace: FormulaTraceResult | null | undefined,
  sheetIndex: number,
  row: number,
  col: number,
  errorSource?: ReadonlySet<string> | readonly FormulaErrorDiagnostic[]
): AuditOverlayRole | undefined {
  if (trace) {
    if (trace.origin.sheetIndex === sheetIndex && trace.origin.row === row && trace.origin.col === col) return 'origin';
    const isPrec = matchesRole(trace.precedents, trace.precedentRanges, sheetIndex, row, col);
    const isDep = matchesRole(trace.dependents, trace.dependentRanges, sheetIndex, row, col);
    if (isPrec && isDep) return 'both';
    if (isPrec) return 'precedent';
    if (isDep) return 'dependent';
  }
  if (errorSource instanceof Set && errorSource.has(auditCellKey(sheetIndex, row, col))) return 'error';
  if (Array.isArray(errorSource) && errorSource.some((e) => e.sheetIndex === sheetIndex && e.row === row && e.col === col)) return 'error';
  return undefined;
}
