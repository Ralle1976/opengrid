import { beforeEach, describe, expect, it } from 'vitest';
import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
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

  it('translates Text to Columns merged-cell and Goal Seek formula refusals in German (#12)', async () => {
    render(<App />);
    switchToGerman();
    await waitFor(() => {
      expect(screen.getByRole('button', { name: 'Blatt hinzufügen' })).toBeTruthy();
    });

    const cellAt = (row: number, col: number) =>
      document.querySelector(`td[data-row="${row}"][data-col="${col}"]`) as HTMLElement;
    const setCell = (row: number, col: number, value: string) => {
      fireEvent.doubleClick(cellAt(row, col));
      const editor = document.querySelector('.og-cell-editor') as HTMLInputElement;
      fireEvent.change(editor, { target: { value } });
      fireEvent.keyDown(editor, { key: 'Enter' });
    };

    // 1) Text to Columns into merged B1:C1
    setCell(0, 0, 'a,b');
    fireEvent.mouseDown(cellAt(0, 1));
    fireEvent.mouseEnter(cellAt(0, 2));
    fireEvent.mouseUp(window);
    fireEvent.click(screen.getByRole('button', { name: 'Zellen verbinden' }));

    fireEvent.mouseDown(cellAt(0, 0));
    fireEvent.click(document.querySelector('[data-ribbon-tab="data"]') as HTMLElement);
    fireEvent.click(screen.getByRole('button', { name: 'Text in Spalten' }));
    let dialog = screen.getByRole('dialog');
    fireEvent.click(within(dialog).getByRole('button', { name: 'Weiter' }));
    fireEvent.click(within(dialog).getByRole('button', { name: 'Fertigstellen' }));

    const ttcAlert = screen.getByRole('alert').textContent ?? '';
    expect(ttcAlert).toContain('verbundene Zelle');
    expect(ttcAlert).not.toContain('Text to Columns would write into a merged cell');

    // 2) Goal Seek where changing cell holds a formula
    setCell(1, 0, '=1+1');
    setCell(1, 1, '=A2*2');
    fireEvent.mouseDown(cellAt(1, 1));
    fireEvent.click(screen.getByRole('button', { name: 'Zielwertsuche' }));
    dialog = screen.getByRole('dialog');
    fireEvent.change(within(dialog).getByLabelText('Zielwert'), { target: { value: '10' } });
    fireEvent.change(within(dialog).getByLabelText('Ändern von Zelle'), { target: { value: 'A2' } });
    fireEvent.click(within(dialog).getByRole('button', { name: 'OK' }));

    const gsAlert = screen.getByRole('alert').textContent ?? '';
    expect(gsAlert).toContain('veränderliche Zelle');
    expect(gsAlert).toContain('keine Formel');
    expect(gsAlert).not.toContain('The changing cell must hold a value');
  });
});
