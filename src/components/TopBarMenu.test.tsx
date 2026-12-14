import React, { useRef } from 'react';
import { describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen } from '@testing-library/react';
import { TopBarMenu, TopBarMenuItem } from './TopBarMenu';

// A list of the top bar. Closed it is out of the way; open it holds the keys; and a choice
// gives the focus to where the choice was made from: the sheet for the mouse, the button for
// the keys.

const Harness: React.FC<{ children: React.ReactNode }> = ({ children }) => {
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
        {children}
      </TopBarMenu>
      <button type="button">Outside</button>
    </>
  );
};

const items = (
  <>
    <TopBarMenuItem onSelect={vi.fn()}>Print…</TopBarMenuItem>
    <TopBarMenuItem onSelect={vi.fn()}>Page setup…</TopBarMenuItem>
  </>
);

const openList = () => {
  const button = screen.getByRole('button', { name: 'File' });
  fireEvent.click(button);
  return button;
};

describe('TopBarMenu', () => {
  it('is out of the way until its button is pressed, and then holds the keys', () => {
    render(<Harness>{items}</Harness>);
    const button = screen.getByRole('button', { name: 'File' });
    expect(button.getAttribute('aria-expanded')).toBe('false');
    expect(screen.queryByRole('menu')).toBeNull();

    fireEvent.click(button);
    expect(button.getAttribute('aria-expanded')).toBe('true');
    const list = screen.getByRole('menu', { name: 'File' });
    expect(list.id).toBe(button.getAttribute('aria-controls'));
    // However the list was opened, the keys sit on its first item.
    expect(document.activeElement).toBe(screen.getByRole('menuitem', { name: 'Print…' }));
  });

  it('closes on Escape and puts the focus back on its button', () => {
    render(<Harness>{items}</Harness>);
    const button = openList();

    fireEvent.keyDown(screen.getByRole('menu'), { key: 'Escape' });

    expect(screen.queryByRole('menu')).toBeNull();
    expect(button.getAttribute('aria-expanded')).toBe('false');
    expect(document.activeElement).toBe(button);
  });

  it('hands the focus to the grid after a choice made with the mouse', () => {
    const onPrint = vi.fn();
    render(
      <Harness>
        <TopBarMenuItem onSelect={onPrint}>Print…</TopBarMenuItem>
      </Harness>
    );
    openList();
    const item = screen.getByRole('menuitem', { name: 'Print…' });
    fireEvent.pointerDown(item);
    fireEvent.click(item);

    expect(onPrint).toHaveBeenCalledTimes(1);
    expect(screen.queryByRole('menu')).toBeNull();
    expect(document.activeElement).toBe(screen.getByTestId('grid'));
  });

  it('puts the focus back on its button after a choice made with the keys', () => {
    const onPrint = vi.fn();
    render(
      <Harness>
        <TopBarMenuItem onSelect={onPrint}>Print…</TopBarMenuItem>
      </Harness>
    );
    const button = openList();

    fireEvent.click(screen.getByRole('menuitem', { name: 'Print…' }));

    expect(onPrint).toHaveBeenCalledTimes(1);
    expect(screen.queryByRole('menu')).toBeNull();
    expect(document.activeElement).toBe(button);
  });

  it('leaves the focus where a dialog of the command puts it', () => {
    const openPageSetup = () => document.getElementById('dialog-field')?.focus();
    render(
      <>
        <input id="dialog-field" aria-label="Dialog field" />
        <Harness>
          <TopBarMenuItem onSelect={openPageSetup} keepsFocus>
            Page setup…
          </TopBarMenuItem>
        </Harness>
      </>
    );
    openList();
    const item = screen.getByRole('menuitem', { name: 'Page setup…' });
    fireEvent.pointerDown(item);
    fireEvent.click(item);

    expect(screen.queryByRole('menu')).toBeNull();
    expect(document.activeElement).toBe(screen.getByLabelText('Dialog field'));
  });

  it('steps through its items with the arrow keys, and round again at both ends', () => {
    render(<Harness>{items}</Harness>);
    openList();
    const first = screen.getByRole('menuitem', { name: 'Print…' });
    const last = screen.getByRole('menuitem', { name: 'Page setup…' });

    fireEvent.keyDown(first, { key: 'ArrowDown' });
    expect(document.activeElement).toBe(last);
    fireEvent.keyDown(last, { key: 'ArrowDown' });
    expect(document.activeElement).toBe(first);
    fireEvent.keyDown(first, { key: 'ArrowUp' });
    expect(document.activeElement).toBe(last);
  });

  it('opens from its button with the arrow keys, and closes on a press of that button', () => {
    render(<Harness>{items}</Harness>);
    const button = screen.getByRole('button', { name: 'File' });

    fireEvent.keyDown(button, { key: 'ArrowDown' });
    expect(screen.getByRole('menu')).toBeTruthy();

    fireEvent.click(button);
    expect(screen.queryByRole('menu')).toBeNull();
  });

  it('closes on a press anywhere else, and lets Tab leave it', () => {
    render(<Harness>{items}</Harness>);
    const button = openList();

    fireEvent.pointerDown(screen.getByRole('button', { name: 'Outside' }));
    expect(screen.queryByRole('menu')).toBeNull();

    fireEvent.click(button);
    fireEvent.keyDown(screen.getByRole('menu'), { key: 'Tab' });
    expect(screen.queryByRole('menu')).toBeNull();
  });

  it('shows which of a group holds, and only that one', () => {
    render(
      <Harness>
        <TopBarMenuItem checked onSelect={vi.fn()}>
          Deutsch
        </TopBarMenuItem>
        <TopBarMenuItem checked={false} onSelect={vi.fn()}>
          English
        </TopBarMenuItem>
      </Harness>
    );
    openList();

    const german = screen.getByRole('menuitemradio', { name: 'Deutsch' });
    const english = screen.getByRole('menuitemradio', { name: 'English' });
    expect(german.getAttribute('aria-checked')).toBe('true');
    expect(english.getAttribute('aria-checked')).toBe('false');
    // The tick belongs to the language that is set; the other keeps the room for its text.
    expect(german.querySelector('svg')).toBeTruthy();
    expect(english.querySelector('svg')).toBeNull();
    expect(english.querySelector('.og-menu-check')).toBeTruthy();
  });
});
