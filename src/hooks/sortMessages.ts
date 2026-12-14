import { colIndexToLabel, formatRangeRef } from '../engine/address';
import { SortProblem, SortRefusal, type SortOrientation, type SortRequest, type SortSummary } from '../engine/sort';
import { listLabel } from '../core/sortLists';
import type { Messages } from '../i18n/messages';
import type { CellRange } from '../types/grid';
import { refusalReason } from './useNotice';

/** The words of the interface, as the sort asks for them. */
export type SortTexts = (key: keyof Messages, vars?: Record<string, string | number>) => string;

/**
 * The words a sort speaks in, by the way its lines run: a sort from top to bottom moves
 * rows and reads a column, a sort from left to right moves columns and reads a row.
 */
const WORDS = {
  topToBottom: {
    lines: 'sort.word.rows',
    line: 'sort.word.row',
    header: 'sort.word.headerRow',
    total: 'sort.word.totalRow',
    footLine: 'sort.word.belowData',
    many: 'sort.word.atTheTop',
    foot: 'sort.word.below',
    beside: 'sort.word.belowThem',
    unnamed: 'sort.columnLetter',
  },
  leftToRight: {
    lines: 'sort.word.columns',
    line: 'sort.word.column',
    header: 'sort.word.headerColumn',
    total: 'sort.word.totalColumn',
    footLine: 'sort.word.rightOfData',
    many: 'sort.word.atTheLeft',
    foot: 'sort.word.rightOf',
    beside: 'sort.word.rightOfThem',
    unnamed: 'sort.rowNumber',
  },
} as const;

/**
 * The sentence a refused sort leaves in the interface: in its own language where the
 * reason is one the interface words, the words of the engine where it is not.
 * `filterRef` is the range of the filter of the sheet, as the grid spells it.
 */
export function sortRefusalText(
  error: unknown,
  range: CellRange,
  filterRef: string,
  t: SortTexts,
  orientation: SortOrientation = 'topToBottom'
): string {
  const w = WORDS[orientation];
  if (error instanceof SortRefusal) {
    return t('sort.brokenFormula', { cell: error.cell, formula: error.formula, line: t(w.line) });
  }
  if (error instanceof SortProblem) {
    const label = formatRangeRef(range);
    if (error.code === 'need-data') {
      return t('sort.needData', { range: label, lines: t(w.lines), header: t(w.header), total: t(w.total) });
    }
    if (error.code === 'need-range') return t('sort.needRange', { lines: t(w.lines) });
    if (error.code === 'merged') return t('sort.merged', { range: label, place: t(w.beside) });
    if (error.code === 'no-key') return t('sort.noKey', { key: t(w.line) });
    if (error.code === 'filter-range') return t('sort.filterRange', { range: filterRef });
    if (error.code === 'filter-across') return t('sort.filterAcross', { range: filterRef });
  }
  return refusalReason(error);
}

/**
 * The sentence after a sort: what was sorted, by which column or row, what stayed where
 * it was, and whether a carried formula reads other lines than before.
 */
export function sortDoneMessage(
  summary: SortSummary,
  request: SortRequest,
  /** The text of a cell as the grid shows it, for the line of headers. */
  textAt: (row: number, col: number) => string,
  t: SortTexts
): string {
  const across = request.orientation === 'leftToRight';
  const w = WORDS[across ? 'leftToRight' : 'topToBottom'];
  const first = request.keys[0];
  const top = Math.min(request.range.start.row, request.range.end.row);
  const left = Math.min(request.range.start.col, request.range.end.col);
  const heading = summary.headerLines > 0
    ? (across ? textAt(first.by, left + summary.headerLines - 1) : textAt(top + summary.headerLines - 1, first.by))
        .trim()
    : '';
  const key =
    heading && heading.length <= 40
      ? heading
      : t(w.unnamed, { name: across ? String(first.by + 1) : colIndexToLabel(first.by) });
  const direction = first.list
    ? t('sort.byList', { list: listLabel(first.list) })
    : t(first.direction === 'asc' ? 'sort.direction.asc' : 'sort.direction.desc');
  const words = { n: summary.sortedLines, lines: t(w.lines), key, direction };
  // Lines that did not move have no header or total worth mentioning.
  if (summary.movedLines === 0) return t('sort.unchanged', words);
  let text = t('sort.done', words);
  if (summary.headerLines === 1) text += t('sort.doneHeader', { header: t(w.header) });
  else if (summary.headerLines > 1) {
    text += t('sort.doneHeaderMany', { n: summary.headerLines, lines: t(w.lines), place: t(w.many) });
  }
  if (summary.footerLines === 1) text += t('sort.doneFooterOne', { total: t(w.footLine) });
  else if (summary.footerLines > 1) {
    text += t('sort.doneFooter', { n: summary.footerLines, lines: t(w.lines), place: t(w.foot) });
  }
  if (summary.changedReads === 1) text += t('sort.doneOtherLinesOne', { lines: t(w.lines) });
  else if (summary.changedReads > 1) text += t('sort.doneOtherLines', { n: summary.changedReads, lines: t(w.lines) });
  return text;
}
