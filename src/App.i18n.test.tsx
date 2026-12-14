import { beforeEach, describe, expect, it } from 'vitest';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { App } from './App';

// The interface speaks the language the user picked: the chrome, the command
// names and the refusals all have to follow the switch.

// The language hangs in a list behind one button of the top bar.
const switchToGerman = () => {
  fireEvent.click(screen.getByRole('button', { name: 'Language: English' }));
  fireEvent.click(screen.getByRole('menuitemradio', { name: 'Deutsch' }));
};

describe('the German interface', () => {
  beforeEach(() => {
    window.localStorage.clear();
  });

  it('follows the switch in the top bar', async () => {
    render(<App />);
    expect(screen.getByRole('button', { name: 'Add sheet' })).toBeTruthy();

    switchToGerman();
    await waitFor(() => {
      expect(screen.getByRole('button', { name: 'Blatt hinzufügen' })).toBeTruthy();
    });
    expect(window.localStorage.getItem('opengrid:locale')).toBe('de');
  });

  it('hangs the languages in a list behind one button of the top bar', async () => {
    render(<App />);
    fireEvent.click(screen.getByRole('button', { name: 'Language: English' }));
    expect(screen.getByRole('menuitemradio', { name: 'English' }).getAttribute('aria-checked')).toBe('true');
    expect(screen.getByRole('menuitemradio', { name: 'Deutsch' }).getAttribute('aria-checked')).toBe('false');

    fireEvent.click(screen.getByRole('menuitemradio', { name: 'Deutsch' }));

    await waitFor(() => {
      expect(screen.getByRole('button', { name: 'Sprache: Deutsch' })).toBeTruthy();
    });
    // The list is gone after the choice, and the bar speaks the new language.
    expect(screen.queryByRole('menu')).toBeNull();
    expect(document.querySelector('[data-examples]')?.textContent).toBe('Beispiele & Demos');
    expect(screen.queryByRole('button', { name: 'Examples & Demos' })).toBeNull();
  });

  it('names the commands in the shortcuts guide', async () => {
    render(<App />);
    switchToGerman();
    await waitFor(() => {
      expect(screen.getByRole('button', { name: 'Blatt hinzufügen' })).toBeTruthy();
    });

    fireEvent.click(screen.getByRole('button', { name: /Tastenkombinationen/ }));
    // The guide lists the commands; in German they carry the German names.
    expect(screen.getByText('Die Diagramme ein- oder ausblenden')).toBeTruthy();
    expect(screen.queryByText('Show or Hide the Charts')).toBeNull();
  });

  it('says a refused sheet name in German', async () => {
    render(<App />);
    switchToGerman();
    await waitFor(() => {
      expect(screen.getByRole('button', { name: 'Blatt hinzufügen' })).toBeTruthy();
    });

    // Add a second sheet and try renaming it to the first sheet's name.
    fireEvent.click(screen.getByRole('button', { name: 'Blatt hinzufügen' }));
    const sheet2Tab = screen.getByRole('tab', { name: /Sheet2/i });
    fireEvent.doubleClick(sheet2Tab);
    const input = screen.getByDisplayValue('Sheet2');
    fireEvent.change(input, { target: { value: 'Sheet1' } });
    fireEvent.blur(input);

    await waitFor(() => {
      expect(screen.getByRole('alert').textContent).toContain('wird bereits verwendet');
    });
  });

  it('groups the function guide by category', async () => {
    render(<App />);
    switchToGerman();
    await waitFor(() => {
      expect(screen.getByRole('button', { name: 'Blatt hinzufügen' })).toBeTruthy();
    });

    fireEvent.click(screen.getByRole('button', { name: 'Formelführer' }));
    // Every category heads its own group of functions.
    for (const heading of ['Mathematik', 'Statistik', 'Logik', 'Text', 'Verweise']) {
      expect(screen.getAllByText(heading).length, `the group "${heading}" is missing`).toBeGreaterThan(0);
    }
  });
});
