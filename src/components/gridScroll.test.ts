import { describe, expect, it } from 'vitest';
import { revealDelta } from './gridScroll';

// A 300x200 viewport whose sticky gutter and header row cover the top-left 40x26.
const view = { left: 1000, top: 500, right: 1300, bottom: 700 };
const sticky = { left: 40, top: 26 };

describe('revealDelta', () => {
  it('leaves the scroll position alone while the cell is inside the viewport', () => {
    expect(revealDelta({ left: 1040, top: 526, right: 1160, bottom: 552 }, view, sticky)).toEqual({ dx: 0, dy: 0 });
    // Touching the edges counts as visible.
    expect(revealDelta({ left: 1040, top: 526, right: 1300, bottom: 700 }, view, sticky)).toEqual({ dx: 0, dy: 0 });
  });

  it('scrolls back when the cell sits under the sticky gutter or header', () => {
    expect(revealDelta({ left: 1020, top: 540, right: 1140, bottom: 566 }, view, sticky)).toEqual({ dx: -20, dy: 0 });
    expect(revealDelta({ left: 1100, top: 510, right: 1220, bottom: 536 }, view, sticky)).toEqual({ dx: 0, dy: -16 });
    expect(revealDelta({ left: 960, top: 480, right: 1080, bottom: 506 }, view, sticky)).toEqual({ dx: -80, dy: -46 });
  });

  it('scrolls forward when the cell has left the viewport on the right or bottom', () => {
    expect(revealDelta({ left: 1250, top: 600, right: 1370, bottom: 626 }, view, sticky)).toEqual({ dx: 70, dy: 0 });
    expect(revealDelta({ left: 1100, top: 680, right: 1220, bottom: 706 }, view, sticky)).toEqual({ dx: 0, dy: 6 });
    expect(revealDelta({ left: 1290, top: 690, right: 1410, bottom: 716 }, view, sticky)).toEqual({ dx: 110, dy: 16 });
  });

  it('aligns a cell that is wider than the viewport on its left edge', () => {
    expect(revealDelta({ left: 1020, top: 526, right: 1400, bottom: 552 }, view, sticky).dx).toBe(-20);
    expect(revealDelta({ left: 1040, top: 526, right: 1400, bottom: 552 }, view, sticky).dx).toBe(100);
  });
});
