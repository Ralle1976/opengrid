import React, { useRef } from 'react';
import { describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen } from '@testing-library/react';
import { TopBarMenu, TopBarMenuItem } from './TopBarMenu';

// Where the list of the top bar hangs. It leaves its button downward for as long as that keeps
// it inside the window; where it would run past the lower edge, it hangs upward from the button
// where there is more room, as on a phone in landscape, whose charts rail stands under the grid.
// Where neither side holds it whole, the list takes the room of the taller one and scrolls in it.

const Harness: React.FC = () => {
  const gridRef = useRef<HTMLDivElement>(null);
  return (
    <>
      <div tabIndex={0} data-testid="grid" ref={gridRef} />
      <TopBarMenu
        name="File"
        title="File, printer and page"
        icon={null}
        menu="file"
        align="center"
        returnFocusRef={gridRef}
      >
        <TopBarMenuItem onSelect={vi.fn()}>Print…</TopBarMenuItem>
        <TopBarMenuItem onSelect={vi.fn()}>Page setup…</TopBarMenuItem>
      </TopBarMenu>
    </>
  );
};

/** The box of an element on the page, as the browser would measure it. */
const rect = (x: number, y: number, width: number, height: number): DOMRect =>
  ({ x, y, width, height, top: y, right: x + width, bottom: y + height, left: x, toJSON: () => ({}) }) as DOMRect;

/**
 * Makes the window as high as given and lets the list and its button report the boxes given,
 * whatever the page would measure. Returns what puts the measures of the browser back.
 */
const layOut = (windowHeight: number, boxes: { list: DOMRect; button: DOMRect }) => {
  const height = window.innerHeight;
  Object.defineProperty(window, 'innerHeight', { configurable: true, value: windowHeight });
  const measure = vi.spyOn(HTMLElement.prototype, 'getBoundingClientRect').mockImplementation(function (
    this: HTMLElement
  ) {
    return this.getAttribute('role') === 'menu' ? boxes.list : boxes.button;
  });
  return () => {
    measure.mockRestore();
    Object.defineProperty(window, 'innerHeight', { configurable: true, value: height });
  };
};

const openList = () => fireEvent.click(screen.getByRole('button', { name: 'File' }));

describe('TopBarMenu', () => {
  it('hangs upward where its list would leave the window at the lower edge', () => {
    const restore = layOut(600, { list: rect(400, 532, 172, 248), button: rect(400, 500, 57, 28) });
    try {
      render(<Harness />);
      openList();

      expect(screen.getByRole('menu').className).toContain('og-menu--up');
    } finally {
      restore();
    }
  });

  it('hangs downward from a button that has the room under it', () => {
    const restore = layOut(600, { list: rect(400, 44, 172, 76), button: rect(400, 12, 57, 28) });
    try {
      render(<Harness />);
      openList();

      expect(screen.getByRole('menu').className).not.toContain('og-menu--up');
      // A list that fits is left the height its entries give it.
      expect(screen.getByRole('menu').style.maxHeight).toBe('');
    } finally {
      restore();
    }
  });

  it('hangs downward again where its list is opened from a button that has the room', () => {
    const boxes = { list: rect(400, 532, 172, 248), button: rect(400, 500, 57, 28) };
    const restore = layOut(600, boxes);
    try {
      render(<Harness />);
      openList();
      fireEvent.keyDown(screen.getByRole('menu'), { key: 'Escape' });

      boxes.list = rect(400, 44, 172, 248);
      boxes.button = rect(400, 12, 57, 28);
      openList();

      expect(screen.getByRole('menu').className).not.toContain('og-menu--up');
    } finally {
      restore();
    }
  });

  it('takes the room under its button and scrolls in it where neither side holds it whole', () => {
    // A window 390 high, with the list of the eight kinds of chart under the head of the rail.
    const restore = layOut(390, { list: rect(1100, 150, 172, 252), button: rect(1200, 118, 57, 28) });
    try {
      render(<Harness />);
      openList();

      expect(screen.getByRole('menu').className).not.toContain('og-menu--up');
      // The window under the button, less the gap of the list and the rim of the window.
      expect(screen.getByRole('menu').style.maxHeight).toBe('232px');
    } finally {
      restore();
    }
  });

  it('hangs upward and still scrolls where the room over the button is the taller one but too short', () => {
    // A phone 640 by 360: the rail lies under the grid, so its head stands low.
    const restore = layOut(360, { list: rect(400, 244, 172, 252), button: rect(400, 212, 57, 28) });
    try {
      render(<Harness />);
      openList();

      expect(screen.getByRole('menu').className).toContain('og-menu--up');
      expect(screen.getByRole('menu').style.maxHeight).toBe('200px');
    } finally {
      restore();
    }
  });
});
