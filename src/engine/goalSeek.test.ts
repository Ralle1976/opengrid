import { describe, expect, it } from 'vitest';
import { goalSeek } from './goalSeek';

describe('the goal seek', () => {
  it('finds the value of a straight line without many steps', () => {
    const outcome = goalSeek((x) => 2 * x + 1, { target: 5, start: 0 });
    expect(outcome.ok).toBe(true);
    expect(outcome).toMatchObject({ ok: true });
    if (!outcome.ok) return;
    expect(Math.abs(outcome.value - 2)).toBeLessThan(1e-9);
    expect(outcome.steps).toBeLessThanOrEqual(16);
  });

  it('finds the root on the side the changing cell points at', () => {
    const positive = goalSeek((x) => x * x, { target: 4, start: 1, tolerance: 1e-9 });
    const negative = goalSeek((x) => x * x, { target: 4, start: -1, tolerance: 1e-9 });
    expect(positive.ok && Math.abs(positive.value - 2)).toBeLessThan(1e-6);
    expect(negative.ok && Math.abs(negative.value + 2)).toBeLessThan(1e-6);
  });

  it('comes within the default tolerance of a spreadsheet, which is a thousandth', () => {
    const outcome = goalSeek((x) => x * x, { target: 4, start: 1 });
    expect(outcome.ok && Math.abs(outcome.residual)).toBeLessThanOrEqual(0.001);
    const curve = goalSeek((x) => Math.log(x), { target: 0, start: 2 });
    expect(curve.ok && Math.abs(curve.value - 1)).toBeLessThanOrEqual(0.0011);
  });

  it('sees that the cell is at its goal already', () => {
    expect(goalSeek((x) => x, { target: 3, start: 3 })).toEqual({ ok: true, value: 3, residual: 0, steps: 1 });
  });

  it('says when the set cell shows no number', () => {
    const outcome = goalSeek(() => NaN, { target: 1, start: 0 });
    expect(outcome).toEqual({ ok: false, reason: 'notNumber', steps: 1 });
    expect(goalSeek(() => Number.POSITIVE_INFINITY, { target: 1, start: 0 }).ok).toBe(false);
  });

  it('says when the set cell does not change with the changing cell', () => {
    const outcome = goalSeek(() => 7, { target: 5, start: 0 });
    expect(outcome).toMatchObject({ ok: false, reason: 'flat' });
  });

  it('says when no value reaches the goal, and keeps its budget', () => {
    const outcome = goalSeek((x) => x * x + 1, { target: 0, start: 0, maxIterations: 40 });
    expect(outcome).toMatchObject({ ok: false, reason: 'noSolution' });
    expect(outcome.steps).toBeLessThanOrEqual(81 + 40);
  });

  it('ends at a pole without a value', () => {
    const outcome = goalSeek((x) => 1 / (x - 1), { target: 0, start: 0 });
    expect(outcome).toMatchObject({ ok: false, reason: 'noSolution' });
  });

  it('comes as close as the tolerance asks', () => {
    const loose = goalSeek((x) => x * x, { target: 2, start: 1, tolerance: 0.5 });
    const tight = goalSeek((x) => x * x, { target: 2, start: 1, tolerance: 1e-9 });
    expect(loose.ok && Math.abs(loose.residual)).toBeLessThanOrEqual(0.5);
    expect(tight.ok && Math.abs(tight.residual)).toBeLessThanOrEqual(1e-9);
    expect(tight.ok && tight.steps >= (loose.ok ? loose.steps : 0)).toBe(true);
  });

  it('reaches a goal far from the start', () => {
    const outcome = goalSeek((x) => x - 1_000_000, { target: 0, start: 0 });
    expect(outcome.ok && Math.abs(outcome.value - 1_000_000)).toBeLessThan(1e-6);
  });

  it('walks down to a goal that lies past a region without numbers', () => {
    const outcome = goalSeek((x) => Math.log(x), { target: -5, start: 1, maxIterations: 100 });
    expect(outcome.ok && Math.abs(outcome.value - Math.exp(-5))).toBeLessThan(1e-5);
  });

  it('reads a start that is no number as zero, and a budget of nothing as one step', () => {
    const outcome = goalSeek((x) => x, { target: 0, start: Number.NaN });
    expect(outcome).toEqual({ ok: true, value: 0, residual: 0, steps: 1 });
    const one = goalSeek((x) => x * x * x - 8, { target: 0, start: 1, maxIterations: 0, tolerance: 1e-15 });
    expect(one.steps).toBeLessThanOrEqual(83);
  });
});
