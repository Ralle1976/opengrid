import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { App } from './App';
import * as idbStorage from './core/idbStorage';
import { discardOwnLists } from './core/sortLists';

const SESSION_KEY = 'opengrid:workbook:v1';
const KEEP_KEY = 'opengrid:keepLocalCopy';
const LISTS_KEY = 'opengrid:sortLists';

const storedWorkbook = () => JSON.parse(window.localStorage.getItem(SESSION_KEY) ?? 'null');

/** The keep switch, found by its attribute and not by its title, which speaks the interface language. */
const keepSwitch = (): HTMLElement =>
  document.querySelector('[data-privacy-keep]') as HTMLElement;

describe('privacy of the keep switch', () => {
  beforeEach(() => {
    window.localStorage.clear();
    // A list the browser did not keep lasts as long as the page; a test starts without one.
    discardOwnLists();
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('lets the wipe of the switch off skip when the switch is back on before an in-flight save finishes', async () => {
    let releaseSave: (() => void) | null = null;
    let holdNextSave = false;
    vi.spyOn(idbStorage, 'getIndexedDbFactory').mockReturnValue({} as IDBFactory);
    vi.spyOn(idbStorage, 'idbGet').mockResolvedValue(null);
    vi.spyOn(idbStorage, 'idbDeleteEntry').mockResolvedValue();
    vi.spyOn(idbStorage, 'deleteSessionDb').mockResolvedValue();
    vi.spyOn(idbStorage, 'idbPut').mockImplementation(async () => {
      if (!holdNextSave) return;
      holdNextSave = false;
      await new Promise<void>((resolve) => {
        releaseSave = resolve;
      });
    });

    render(<App />);

    // Kept on purpose: the workbook is written, and with it the lists of the user.
    fireEvent.click(keepSwitch());
    fireEvent.change(screen.getByLabelText('Workbook title'), {
      target: { value: 'Quick Off Then On' },
    });
    await waitFor(() => expect(storedWorkbook()?.title).toBe('Quick Off Then On'));
    window.localStorage.setItem(LISTS_KEY, '[["Payroll Alpha","Payroll Beta","Payroll Gamma"]]');

    // A slow save enters flight on pendingRef, then OFF and ON arrive in separate turns while it waits.
    holdNextSave = true;
    fireEvent.change(screen.getByLabelText('Workbook title'), {
      target: { value: 'Quick Off Then On, Second' },
    });
    await waitFor(() => expect(releaseSave).not.toBeNull());

    fireEvent.click(keepSwitch());
    expect(keepSwitch().getAttribute('aria-pressed')).toBe('false');

    fireEvent.click(keepSwitch());
    expect(keepSwitch().getAttribute('aria-pressed')).toBe('true');

    await act(async () => {
      releaseSave?.();
    });

    // The wipe reads the switch when it is its turn: the switch is on, nothing goes away,
    // and the final status confirms keeping is on rather than deleted.
    await waitFor(() =>
      expect(screen.getByRole('status').textContent).toBe(
        'Keeping a local copy is on: changes are stored in this browser.'
      )
    );
    expect(storedWorkbook()?.title).toBe('Quick Off Then On, Second');
    expect(window.localStorage.getItem(KEEP_KEY)).toBe('1');
    expect(keepSwitch().getAttribute('aria-pressed')).toBe('true');
    expect(JSON.parse(window.localStorage.getItem(LISTS_KEY) ?? 'null')).toEqual([
      ['Payroll Alpha', 'Payroll Beta', 'Payroll Gamma'],
    ]);
  });

  it('names the lists of the user in the notice of the switch off, in both languages', async () => {
    // English: the sentence names the lists beside the stored copy.
    const en = render(<App />);
    fireEvent.click(keepSwitch());
    fireEvent.click(keepSwitch());
    expect((await screen.findByRole('status')).textContent).toBe(
      'Keeping a local copy is off; the stored copy and your custom sort lists were deleted.'
    );
    en.unmount();

    // German: the same sentence, addressed formally, as this catalogue speaks everywhere.
    window.localStorage.clear();
    discardOwnLists();
    window.localStorage.setItem('opengrid:locale', 'de');
    render(<App />);
    fireEvent.click(keepSwitch());
    fireEvent.click(keepSwitch());
    expect((await screen.findByRole('status')).textContent).toBe(
      'Lokales Speichern ist aus; die gespeicherte Kopie und Ihre eigenen Sortierlisten wurden gelöscht.'
    );
  });

  it('deletes everything even when the switch is turned on again in the same breath, keeping button and banner honest', async () => {
    window.localStorage.setItem(KEEP_KEY, '1');
    window.localStorage.setItem(LISTS_KEY, '[["Payroll Alpha","Payroll Beta"]]');
    render(<App />);

    fireEvent.change(screen.getByLabelText('Workbook title'), {
      target: { value: 'Gone Is Gone' },
    });
    await waitFor(() => expect(storedWorkbook()?.title).toBe('Gone Is Gone'));

    fireEvent.click(screen.getByTitle('Delete the open workbook and everything kept in this browser'));
    fireEvent.click(keepSwitch());

    // Delete all has thrown everything away; turning the switch on in the same breath
    // does not write any of it back, nor leave the button or notice claiming keep is on.
    await waitFor(() => expect(screen.getByDisplayValue('Untitled Workbook')).toBeTruthy());
    await waitFor(() =>
      expect(screen.getByRole('status').textContent).toBe(
        'Deleted: the workbook was reset and this browser keeps nothing of it.'
      )
    );
    expect(window.localStorage.getItem(SESSION_KEY)).toBeNull();
    expect(window.localStorage.getItem(KEEP_KEY)).toBeNull();
    expect(window.localStorage.getItem(LISTS_KEY)).toBeNull();
    expect(keepSwitch().getAttribute('aria-pressed')).toBe('false');
  });
});
