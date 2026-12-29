// The start over a saved copy whose sheet held a formula typed into the grid that reaches out of
// the workbook: the copy brings it back as text, and the start says so — from the copy read at
// once and from the newer one the browser held.

import { act, render, renderHook, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { setKeepEnabled } from '../core/keepSetting';
import {
  createWorkbookSessionStore,
  type LocalSessionStore,
  type SuiteSidecar,
  type WorkbookSnapshot,
} from '../core/sessionStore';
import { WorkbookEngine } from '../engine/workbookEngine';
import { de } from '../i18n/de';
import { en } from '../i18n/en';
import { I18nProvider, useI18n } from '../i18n/I18nContext';
import { ORIGIN, openEmptyWorkbook, restoreSnapshot, snapshotOfWorkbook, type WorkbookStart } from './sessionRestore';
import { useWorkbookController } from './useWorkbookController';
import { useWorkbookRestore } from './useWorkbookRestore';

const cursor = {
  activeSheetIndex: 0,
  activeCell: ORIGIN,
  selection: { start: ORIGIN, end: ORIGIN },
};

/** A saved copy of a one-cell sheet; `formula` is typed into A1. */
function savedWith(formula: string): WorkbookSnapshot {
  const engine = new WorkbookEngine('en');
  engine.loadSheets([{ name: 'Links', data: [] }]);
  engine.setCellInput(0, 0, 0, formula);
  const snapshot = snapshotOfWorkbook(engine, cursor);
  engine.destroy();
  return snapshot;
}

/** The words of a catalogue, with what was put into them. */
const speak = (words: Record<string, string>) =>
  (key: string, vars?: Record<string, string | number>): string => {
    let text = words[key];
    for (const [name, value] of Object.entries(vars ?? {})) {
      text = text.replaceAll(`{${name}}`, String(value));
    }
    return text;
  };

const engines: WorkbookEngine[] = [];
const mounted: Array<{ unmount: () => void }> = [];

beforeEach(() => {
  window.localStorage.clear();
  setKeepEnabled(true);
});

afterEach(() => {
  mounted.splice(0).forEach((view) => view.unmount());
  engines.splice(0).forEach((engine) => engine.destroy());
  window.localStorage.clear();
});

describe('the start over a saved copy that held a formula reaching out of the workbook (#94)', () => {
  let ctrl: ReturnType<typeof useWorkbookController> | null = null;
  function Probe() {
    const { locale, t } = useI18n();
    ctrl = useWorkbookController({ locale, t });
    return null;
  }
  const mount = () => {
    window.localStorage.setItem('opengrid:locale', 'de');
    mounted.push(render(<I18nProvider><Probe /></I18nProvider>));
    engines.push(ctrl!.engine);
  };

  it('says at the start how many cells come back as text, in the language of the interface', async () => {
    const store = createWorkbookSessionStore();
    await store.save('Sum', savedWith('=1+1'));
    mount();
    expect(ctrl!.notice).toBeNull();
    expect(ctrl!.engine.getEvaluatedValue(0, 0, 0)).toBe(2);

    await store.save(
      'Links',
      savedWith('=HYPERLINK("https://example.invalid", "x")')
    );
    mount();
    expect(ctrl!.engine.isFormulaCell(0, 0, 0)).toBe(false);
    expect(ctrl!.notice?.text).toBe(de['restore.keptOne']);
  });

  it('says it of the newer copy the browser held as well, after the view of it is shown', async () => {
    const engine = new WorkbookEngine('en');
    engines.push(engine);
    const older: SuiteSidecar<WorkbookSnapshot> = {
      app: 'opengrid',
      schemaVersion: 1,
      title: 'Sum',
      updatedAt: '2026-01-01T00:00:00.000Z',
      payload: savedWith('=1+1'),
    };
    const newer: SuiteSidecar<WorkbookSnapshot> = {
      ...older,
      title: 'Links',
      updatedAt: '2026-01-02T00:00:00.000Z',
      payload: savedWith('=HYPERLINK("https://example.invalid", "x")'),
    };
    const start: WorkbookStart = {
      engine,
      title: older.title,
      view: restoreSnapshot(engine, older.payload),
      savedSession: older,
      notice: null,
    };
    const sessionStore: LocalSessionStore<WorkbookSnapshot> = {
      ...createWorkbookSessionStore(),
      load: () => Promise.resolve(newer),
    };
    const showView = vi.fn();
    const showNotice = vi.fn();
    const dismissNotice = vi.fn();

    mounted.push(
      renderHook(() =>
        useWorkbookRestore({
          engine,
          sessionStore,
          start,
          hasUserMutated: { current: false },
          getSnapshot: () => ({ title: 'Links', workbook: newer.payload }),
          current: [],
          showView,
          setTitle: vi.fn(),
          report: vi.fn(),
          dismissNotice,
          showNotice,
          t: speak(en),
        })
      )
    );

    await waitFor(() => expect(showView).toHaveBeenCalledTimes(1));
    expect(engine.isFormulaCell(0, 0, 0)).toBe(false);
    expect(dismissNotice).toHaveBeenCalledTimes(1);
    expect(showNotice).toHaveBeenCalledWith(en['restore.keptOne']);
  });

  it('says nothing of a newer copy that kept every formula a formula', async () => {
    const engine = new WorkbookEngine('en');
    engines.push(engine);
    const older: SuiteSidecar<WorkbookSnapshot> = {
      app: 'opengrid',
      schemaVersion: 1,
      title: 'Sum',
      updatedAt: '2026-01-01T00:00:00.000Z',
      payload: savedWith('=1+1'),
    };
    const start: WorkbookStart = {
      engine,
      title: older.title,
      view: openEmptyWorkbook(engine),
      savedSession: older,
      notice: null,
    };
    const showNotice = vi.fn();

    mounted.push(
      renderHook(() =>
        useWorkbookRestore({
          engine,
          sessionStore: { ...createWorkbookSessionStore(), load: () => Promise.resolve({ ...older, updatedAt: '2026-01-02T00:00:00.000Z' }) },
          start,
          hasUserMutated: { current: false },
          getSnapshot: () => ({ title: 'Sum', workbook: older.payload }),
          current: [],
          showView: vi.fn(),
          setTitle: vi.fn(),
          report: vi.fn(),
          dismissNotice: vi.fn(),
          showNotice,
          t: speak(en),
        })
      )
    );

    await act(async () => {
      await Promise.resolve();
    });
    expect(engine.getEvaluatedValue(0, 0, 0)).toBe(2);
    expect(showNotice).not.toHaveBeenCalled();
  });
});
