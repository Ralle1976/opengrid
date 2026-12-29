import { describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen } from '@testing-library/react';
import { I18nProvider } from '../i18n/I18nContext';
import { FunctionCatalog } from './FunctionCatalog';

describe('the function guide', () => {
  it('lets the pointer reach its search field, and keeps the focus on the grid for the rest of the guide', () => {
    const grid = document.createElement('div');
    document.body.appendChild(grid);
    grid.focus();
    render(
      <I18nProvider>
        <FunctionCatalog onClose={vi.fn()} onInsert={vi.fn()} />
      </I18nProvider>
    );
    const search = screen.getByPlaceholderText('Search functions');
    // A press on the guide outside the field is not allowed to move the focus.
    const onGuide = createPointerDown(screen.getByRole('button', { name: 'All' }));
    expect(onGuide.defaultPrevented).toBe(true);
    // A press on the field is: the caret goes where the pointer put it.
    const onField = createPointerDown(search);
    expect(onField.defaultPrevented).toBe(false);
  });
});

function createPointerDown(target: Element) {
  const event = new MouseEvent('mousedown', { bubbles: true, cancelable: true });
  fireEvent(target, event);
  return event;
}
