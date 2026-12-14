import { describe, expect, it } from 'vitest';
import { hiddenAroundSpan } from './hiddenSpan';

describe('hiddenAroundSpan', () => {
  it('answers nothing when the sheet hides nothing by hand', () => {
    expect(hiddenAroundSpan(undefined, 2, 4)).toEqual([]);
    expect(hiddenAroundSpan([], 2, 4)).toEqual([]);
  });

  it('takes the run that ends in front of the span and the run that begins behind it', () => {
    expect(hiddenAroundSpan([3, 4, 6, 7], 5, 5)).toEqual([3, 4, 6, 7]);
    expect(hiddenAroundSpan([3, 6], 4, 5)).toEqual([3, 6]);
  });

  it('leaves a run alone that stands a shown row away from the span', () => {
    expect(hiddenAroundSpan([1, 2, 7, 8], 4, 5)).toEqual([]);
    expect(hiddenAroundSpan([0, 5], 2, 3)).toEqual([]);
  });

  it('takes the hidden indices inside the span along', () => {
    expect(hiddenAroundSpan([4], 3, 5)).toEqual([4]);
    expect(hiddenAroundSpan([3, 5], 3, 5)).toEqual([3, 5]);
  });

  it('answers a span that lies inside one run with the whole run', () => {
    expect(hiddenAroundSpan([1, 2, 3, 4], 2, 3)).toEqual([1, 2, 3, 4]);
  });

  it('walks to the first and to the last index of the sheet', () => {
    expect(hiddenAroundSpan([0, 1], 0, 0)).toEqual([0, 1]);
    expect(hiddenAroundSpan([4, 5], 3, 3)).toEqual([4, 5]);
  });

  it('takes the span in any order and answers sorted without duplicates', () => {
    expect(hiddenAroundSpan([5, 2], 5, 2)).toEqual([2, 5]);
  });

  it('stops at the first index that is shown', () => {
    // Row 3 is shown, so the run 0..2 does not reach the span 4..5.
    expect(hiddenAroundSpan([0, 1, 2, 5], 4, 5)).toEqual([5]);
  });
});
