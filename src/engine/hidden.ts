import type { CellBounds } from '../types/grid';

/**
 * The rows and columns a user hides by hand, apart from the ones the filter hides:
 * the filter's are worked out from the filter itself, these are stored on the sheet.
 */

/** One stretch of consecutive hidden indices; `before` is the visible index in front of it, -1 when the run starts at the first row or column. */
export interface HiddenRun {
  before: number;
  from: number;
  to: number;
}

/**
 * The indices a file or a saved session brought along, cut to the sheet: only whole
 * numbers inside the grid stay, duplicates vanish and the rest comes back sorted.
 * An empty or missing list means the sheet hides nothing by hand.
 */
export function sanitizeHidden(list: unknown, limit: number): number[] | undefined {
  if (!Array.isArray(list)) return undefined;
  const clean = list.filter(
    (index) => typeof index === 'number' && Number.isInteger(index) && index >= 0 && index < limit
  );
  const kept = [...new Set(clean)].sort((a, b) => a - b);
  return kept.length > 0 ? kept : undefined;
}

/**
 * The list after the given indices were hidden or shown again. Hiding the last visible
 * one is refused — the sheet keeps at least one visible row and column. A list that
 * ends up empty comes back as undefined, the way an unused field is stored.
 */
export function setHiddenIndices(
  list: number[] | undefined,
  indices: number[],
  hidden: boolean,
  limit: number,
  kind: 'row' | 'column'
): number[] | undefined {
  const next = new Set(list ?? []);
  for (const index of indices) {
    if (index < 0 || index >= limit) continue;
    if (hidden) next.add(index);
    else next.delete(index);
  }
  if (hidden && next.size >= limit) {
    throw new Error(`The last visible ${kind} stays. Unhide a ${kind} first.`);
  }
  const kept = [...next].sort((a, b) => a - b);
  return kept.length > 0 ? kept : undefined;
}

/**
 * The list after rows or columns were inserted or deleted at `at`: an insert moves
 * every index from there on behind the new ones, a delete takes the ones inside the
 * removed span away and pulls the ones behind it up.
 */
export function shiftHidden(
  list: number[] | undefined,
  at: number,
  count: number,
  op: 'insert' | 'delete'
): number[] | undefined {
  if (!list || list.length === 0) return undefined;
  const moved: number[] = [];
  for (const index of list) {
    if (op === 'delete' && index >= at && index < at + count) continue;
    const shifted =
      op === 'insert' && index >= at
        ? index + count
        : op === 'delete' && index >= at + count
          ? index - count
          : index;
    moved.push(shifted);
  }
  return moved.length > 0 ? moved : undefined;
}

/** How many of the bounds' indices are still shown, walking the bounds' first to last. */
export function visibleCountOf(bounds: CellBounds, hidden: ReadonlySet<number>): number {
  let count = 0;
  for (let index = bounds.minRow; index <= bounds.maxRow; index++) {
    if (!hidden.has(index)) count += 1;
  }
  return count;
}

/** The stretches of consecutive hidden indices up to `last`, each with the visible index in front of it. */
export function hiddenRunsAfter(hidden: ReadonlySet<number>, last: number): HiddenRun[] {
  const runs: HiddenRun[] = [];
  let from = -1;
  for (let index = 0; index <= last; index++) {
    if (hidden.has(index)) {
      if (from < 0) from = index;
    } else if (from >= 0) {
      runs.push({ before: from - 1, from, to: index - 1 });
      from = -1;
    }
  }
  if (from >= 0) runs.push({ before: from - 1, from, to: last });
  return runs;
}

/**
 * The hidden indices that touch a head: the run that ends right in front of it and the
 * run that begins right behind it. A head with no hidden neighbour answers nothing, and
 * so does a head that is hidden itself.
 */
export function hiddenBeside(list: number[] | undefined, index: number): number[] {
  if (!list || list.length === 0) return [];
  const hidden = new Set(list);
  if (hidden.has(index)) return [];
  const found: number[] = [];
  for (const step of [-1, 1]) {
    let at = index + step;
    while (hidden.has(at)) {
      found.push(at);
      at += step;
    }
  }
  return found.sort((a, b) => a - b);
}

/**
 * Whether the hidden set leaves nothing shown outside the span: true only when every
 * index the sheet holds is either hidden or inside the span itself. An empty sheet
 * hides nothing.
 */
export function hidesEverything(
  span: { from: number; to: number },
  hidden: ReadonlySet<number>,
  limit: number
): boolean {
  if (limit === 0) return false;
  for (let index = 0; index < limit; index++) {
    if (!hidden.has(index) && (index < span.from || index > span.to)) return false;
  }
  return true;
}
