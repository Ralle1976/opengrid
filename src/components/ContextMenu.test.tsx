import { describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen } from '@testing-library/react';
import { ContextMenu } from './ContextMenu';

const entries = [
  { id: 'cut', label: 'Cut' },
  { id: 'copy', label: 'Copy', onSelect: () => undefined },
  { id: 'paste', label: 'Paste', disabled: true },
  { id: 'sep', label: '', separator: true },
  { id: 'del', label: 'Delete' },
];

const items = () => [...document.querySelectorAll<HTMLButtonElement>('.og-context-item')];

describe('the menu of a right click', () => {
  it('takes the focus when it opens, on its first entry that can be chosen', () => {
    render(<ContextMenu anchor={{ left: 10, top: 10 }} entries={entries} ariaLabel="Cell menu" onClose={vi.fn()} />);
    expect(document.activeElement).toBe(items()[0]);
  });

  it('walks its entries with the arrows and the home and end keys, stepping over the ones that are off', () => {
    render(<ContextMenu anchor={{ left: 10, top: 10 }} entries={entries} ariaLabel="Cell menu" onClose={vi.fn()} />);
    const menu = screen.getByRole('menu');
    fireEvent.keyDown(menu, { key: 'ArrowDown' });
    expect(document.activeElement).toBe(items()[1]);
    // The entry that is off is stepped over, and the end wraps around to the first.
    fireEvent.keyDown(menu, { key: 'ArrowDown' });
    expect(document.activeElement).toBe(items()[3]);
    fireEvent.keyDown(menu, { key: 'ArrowDown' });
    expect(document.activeElement).toBe(items()[0]);
    fireEvent.keyDown(menu, { key: 'End' });
    expect(document.activeElement).toBe(items()[3]);
    fireEvent.keyDown(menu, { key: 'Home' });
    expect(document.activeElement).toBe(items()[0]);
    fireEvent.keyDown(menu, { key: 'ArrowUp' });
    expect(document.activeElement).toBe(items()[3]);
  });

  it('hands the focus back to the element that had it when a command was chosen', () => {
    const before = document.createElement('button');
    document.body.appendChild(before);
    before.focus();
    const onSelect = vi.fn();
    render(
      <ContextMenu
        anchor={{ left: 10, top: 10 }}
        entries={[{ id: 'copy', label: 'Copy', onSelect }]}
        ariaLabel="Cell menu"
        onClose={vi.fn()}
      />
    );
    fireEvent.click(screen.getByRole('menuitem', { name: 'Copy' }));
    expect(onSelect).toHaveBeenCalled();
    expect(document.activeElement).toBe(before);
  });
});
