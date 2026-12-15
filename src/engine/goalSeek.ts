// The search for the value a cell must hold so that another cell shows a number: the
// way a spreadsheet's goal seek works. The search asks `f` for the set cell's value
// once the changing cell holds a value; the workbook is written by the caller.

/** What the search is asked for. */
export interface GoalSeekRequest {
  /** The number the set cell should show. */
  target: number;
  /** The value the changing cell holds now; the search starts around it. */
  start: number;
  /** How close the set cell has to come; 0.001 unless said otherwise, the way a spreadsheet counts it. */
  tolerance?: number;
  /** How many steps the search may take after it has looked where the goal lies; 100 unless said otherwise. */
  maxIterations?: number;
}

/** Why the search ended without a value. */
export type GoalSeekFailure = 'notNumber' | 'flat' | 'noSolution';

export type GoalSeekOutcome =
  | { ok: true; value: number; residual: number; steps: number }
  | { ok: false; reason: GoalSeekFailure; steps: number };

interface Point {
  x: number;
  y: number;
}

const DEFAULT_TOLERANCE = 0.001;
const DEFAULT_ITERATIONS = 100;
/** How often the search steps out from the start on each side while it looks where the goal lies. */
const LOOK_STEPS = 40;
/** No cell holds a number this big; the search does not step beyond it. */
const REACH = 1e15;

/**
 * Finds the value the changing cell must hold. The search first looks for two points
 * whose set cell lies on either side of the goal and closes in on them; when no such
 * pair is in reach it walks from the point nearest the goal instead.
 *
 * `f` returns the set cell's value, or something that is no finite number when the
 * cell shows none. Every call is a step, and `steps` in the outcome counts them all.
 */
export function goalSeek(f: (x: number) => number, request: GoalSeekRequest): GoalSeekOutcome {
  const asked = request.tolerance;
  const tolerance = asked !== undefined && asked > 0 ? asked : DEFAULT_TOLERANCE;
  const budget = Math.max(1, Math.floor(request.maxIterations ?? DEFAULT_ITERATIONS));
  const target = request.target;
  let steps = 0;
  const probe = (x: number): number => {
    steps += 1;
    const y = f(x);
    return Number.isFinite(y) ? y - target : Number.NaN;
  };
  const found = (point: Point): GoalSeekOutcome => ({ ok: true, value: point.x, residual: point.y, steps });
  const failed = (reason: GoalSeekFailure): GoalSeekOutcome => ({ ok: false, reason, steps });
  const atGoal = (point: Point): boolean => Math.abs(point.y) <= tolerance;

  const start = Number.isFinite(request.start) ? request.start : 0;
  const first: Point = { x: start, y: probe(start) };
  if (Number.isNaN(first.y)) return failed('notNumber');
  if (atGoal(first)) return found(first);

  // The search steps out from the start, away from zero first: the root a user means is
  // the one behind the value the changing cell holds.
  const span = Math.max(Math.abs(start), 1);
  const outward = start < 0 ? -1 : 1;
  const last: Point[] = [first, first];
  let bracket: [Point, Point] | null = null;
  let flat = true;
  let best = first;
  let second: Point | null = null;
  for (let k = 0; k < LOOK_STEPS && !bracket; k += 1) {
    const step = span * 0.1 * 2 ** k;
    for (let side = 0; side < 2 && !bracket; side += 1) {
      const x = start + (side === 0 ? outward : -outward) * step;
      if (!Number.isFinite(x) || Math.abs(x) > REACH) continue;
      const y = probe(x);
      if (Number.isNaN(y)) continue;
      if (y !== first.y) flat = false;
      const point: Point = { x, y };
      if (atGoal(point)) return found(point);
      if (Math.abs(y) < Math.abs(best.y)) {
        second = best;
        best = point;
      } else if (!second || Math.abs(y) < Math.abs(second.y)) {
        second = point;
      }
      const before = last[side];
      last[side] = point;
      if (before.y * y < 0) bracket = before.x < x ? [before, point] : [point, before];
    }
  }

  const limit = steps + budget;
  if (bracket) return closeIn(bracket[0], bracket[1]) ?? failed('noSolution');
  if (flat || !second) return failed('flat');
  return walkFrom(best, second);

  /** Closes in on two points on either side of the goal: a line through both, and the middle when the line misleads. */
  function closeIn(lo: Point, hi: Point): GoalSeekOutcome | null {
    let a = lo;
    let b = hi;
    // The end that stayed twice in a row lends half its value, so the line turns toward the middle.
    let kept = 0;
    while (steps < limit) {
      let x = a.y !== b.y ? (a.x * b.y - b.x * a.y) / (b.y - a.y) : Number.NaN;
      if (!Number.isFinite(x) || x <= Math.min(a.x, b.x) || x >= Math.max(a.x, b.x)) x = (a.x + b.x) / 2;
      const y = probe(x);
      if (Number.isNaN(y)) {
        // No number here, most likely a pole: the goal, if it is near, lies on the side nearer to it.
        if (Math.abs(a.y) <= Math.abs(b.y)) b = { x, y: b.y };
        else a = { x, y: a.y };
      } else if (atGoal({ x, y })) {
        return found({ x, y });
      } else if (y * a.y < 0) {
        b = { x, y };
        if (kept === -1) a = { x: a.x, y: a.y / 2 };
        kept = -1;
      } else {
        a = { x, y };
        if (kept === 1) b = { x: b.x, y: b.y / 2 };
        kept = 1;
      }
      if (b.x - a.x <= 1e-15 * Math.max(1, Math.abs(a.x), Math.abs(b.x))) return null;
    }
    return null;
  }

  /** Walks from the point nearest the goal: a step the way the goal came closer, and half of it when neither side gains. */
  function walkFrom(near: Point, before: Point): GoalSeekOutcome {
    const way = near.x < before.x ? -1 : 1;
    const floor = 1e-15 * Math.max(1, Math.abs(near.x));
    let step = Math.max(Math.abs(near.x - before.x), floor * 2);
    while (steps < limit && step > floor) {
      let gained = false;
      for (const sign of [way, -way]) {
        const x = near.x + sign * step;
        if (!Number.isFinite(x) || Math.abs(x) > REACH) continue;
        const y = probe(x);
        if (Number.isNaN(y)) continue;
        if (atGoal({ x, y })) return found({ x, y });
        if (Math.abs(y) < Math.abs(near.y)) {
          near = { x, y };
          gained = true;
          break;
        }
      }
      if (!gained) step /= 2;
    }
    return failed('noSolution');
  }
}
