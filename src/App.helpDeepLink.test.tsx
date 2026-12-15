import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { fireEvent, render, screen, within } from '@testing-library/react';
import { App } from './App';

const HELP = 'OpenGrid Help Center';

const address = (): string => `${window.location.pathname}${window.location.search}${window.location.hash}`;

describe('the help in the address', () => {
  beforeEach(() => {
    window.localStorage.clear();
    window.history.replaceState(null, '', '/');
  });
  afterEach(() => {
    window.history.replaceState(null, '', '/');
  });

  it('?help=1#videos opens the help on its videos page', () => {
    window.history.replaceState(null, '', '/?help=1#videos');
    render(<App />);

    const dialog = screen.getByRole('dialog', { name: HELP });
    expect(screen.getByRole('tab', { name: 'Videos' }).getAttribute('aria-selected')).toBe('true');
    expect(within(dialog).getByRole('tabpanel', { name: 'Videos' })).toBeTruthy();
    // The app does not take the address away from the one who linked here.
    expect(address()).toBe('/?help=1#videos');
  });

  it('follows the page shown, and takes the help out of the address when it closes', () => {
    window.history.replaceState(null, '', '/?help=1#videos');
    render(<App />);
    expect(address()).toBe('/?help=1#videos');

    fireEvent.click(screen.getByRole('tab', { name: 'Glossary & FAQ' }));
    expect(address()).toBe('/?help=1#glossary');

    fireEvent.keyDown(window, { key: 'Escape' });
    expect(screen.queryByRole('dialog', { name: HELP })).toBeNull();
    expect(address()).toBe('/');
  });

  it('opens the first page for ?help=1 alone and for a page it does not know', () => {
    window.history.replaceState(null, '', '/?help=1');
    const view = render(<App />);
    expect(screen.getByRole('tab', { name: 'Shortcuts' }).getAttribute('aria-selected')).toBe('true');
    view.unmount();

    window.history.replaceState(null, '', '/?help=1#printer');
    render(<App />);
    expect(screen.getByRole('tab', { name: 'Shortcuts' }).getAttribute('aria-selected')).toBe('true');
    expect(address()).toBe('/?help=1#shortcuts');
  });

  it('keeps whatever else the address names', () => {
    window.history.replaceState(null, '', '/sheet?help=1&theme=dark#formulas');
    render(<App />);
    expect(address()).toBe('/sheet?help=1&theme=dark#formulas');

    fireEvent.click(screen.getByRole('button', { name: 'Close guide' }));
    expect(address()).toBe('/sheet?theme=dark');
  });

  it('leaves the address alone when a button opens the help', () => {
    render(<App />);
    fireEvent.click(screen.getByRole('button', { name: /Keyboard shortcuts and formulas/i }));
    fireEvent.click(screen.getByRole('tab', { name: 'Formulas & functions' }));
    expect(address()).toBe('/');

    fireEvent.keyDown(window, { key: 'Escape' });
    expect(address()).toBe('/');
  });
});
