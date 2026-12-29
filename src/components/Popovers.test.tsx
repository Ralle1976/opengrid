import { describe, expect, it, vi } from 'vitest';
import { render } from '@testing-library/react';
import { I18nProvider } from '../i18n/I18nContext';
import { CommentPopover } from './CommentPopover';
import { ValidationDropdownList } from './ValidationDropdownList';

describe('a note beside a cell at the edge of the window', () => {
  it('is held inside the window instead of being pushed out of sight', () => {
    const { container, unmount } = render(
      <CommentPopover
        comment={{ text: 'Long note' }}
        cellRef="C3"
        anchor={{ left: window.innerWidth + 300, top: window.innerHeight + 200 }}
        onClose={vi.fn()}
        onEdit={vi.fn()}
        onDelete={vi.fn()}
        t={(key) => key}
      />
    );
    const note = container.querySelector<HTMLElement>('.og-comment-popover')!;
    expect(note.style.left).toBe(`${window.innerWidth - 8}px`);
    expect(note.style.top).toBe(`${window.innerHeight - 8}px`);
    unmount();
  });
});

describe('a validation list under a cell near the bottom of the window', () => {
  const items = ['One', 'Two', 'Three', 'Four', 'Five', 'Six', 'Seven', 'Eight'];

  it('opens above the cell when it would reach past the bottom, and never wider than the window', () => {
    const { unmount } = render(
      <I18nProvider>
        <ValidationDropdownList
          cell={{ row: 5, col: 1 }}
          items={items}
          anchor={{ left: window.innerWidth + 50, top: window.innerHeight + 10, minWidth: 80, above: 230 }}
          onPick={vi.fn()}
          onClose={vi.fn()}
        />
      </I18nProvider>
    );
    const list = document.querySelector<HTMLElement>('.og-validation-dropdown')!;
    // A jsdom element has no size, so the list lands right above the cell's top edge, and the
    // left is held inside the window.
    expect(list.style.top).toBe('228px');
    expect(list.style.left).toBe(`${Math.max(8, window.innerWidth - 8)}px`);
    expect(list.style.maxHeight).toBe(`${window.innerHeight - 16}px`);
    unmount();
  });

  it('stays where the cell is when there is room, and inside the window when the cell is not', () => {
    const { unmount } = render(
      <I18nProvider>
        <ValidationDropdownList
          cell={{ row: 1, col: 1 }}
          items={items}
          anchor={{ left: 12, top: 40, minWidth: 80, above: 20 }}
          onPick={vi.fn()}
          onClose={vi.fn()}
        />
      </I18nProvider>
    );
    const list = document.querySelector<HTMLElement>('.og-validation-dropdown')!;
    expect(list.style.top).toBe('40px');
    expect(list.style.left).toBe('12px');
    unmount();
  });
});
