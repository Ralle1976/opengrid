import { beforeEach, describe, expect, it } from 'vitest';
import { fireEvent, render, screen, within } from '@testing-library/react';
import { App } from './App';

function switchRibbonTab(tabId: 'home' | 'insert' | 'formulas' | 'data' | 'view'): void {
  const tab = document.querySelector(`[data-ribbon-tab="${tabId}"]`) as HTMLElement;
  fireEvent.click(tab);
}

describe('the lock of a sheet in the workbench', () => {
  beforeEach(() => {
    window.localStorage.clear();
  });

  it('keeps a protected sheet when its tab is asked to delete it, and says why', () => {
    render(<App />);
    fireEvent.click(document.querySelector('button[aria-label="Add sheet"]') as HTMLElement);
    switchRibbonTab('data');
    fireEvent.click(screen.getByRole('button', { name: 'Protect' }));
    fireEvent.click(within(screen.getByRole('dialog')).getByRole('button', { name: 'Protect Sheet' }));
    const lockedTab = document.querySelector('.og-sheet-lock')?.closest('.og-sheet-tab') as HTMLElement;
    expect(lockedTab).toBeTruthy();

    fireEvent.click(lockedTab.querySelector('.og-sheet-close') as HTMLElement);

    expect(screen.getByRole('alert').textContent).toContain('This sheet is protected');
    expect(document.querySelectorAll('.og-sheet-tab')).toHaveLength(2);
    expect(document.querySelector('.og-sheet-lock')).not.toBeNull();
  });
});
