import { useEffect, type MutableRefObject } from 'react';
import { currentWipeGeneration, isKeepEnabled } from '../core/keepSetting';
import type { LocalSessionStore, WorkbookSnapshot } from '../core/sessionStore';
import type { WorkbookEngine } from '../engine/workbookEngine';
import { restoreSaid, type FileTexts } from './fileMessages';
import { refusalReason } from './useNotice';
import { restoreSnapshot, type WorkbookStart, type WorkbookView } from './sessionRestore';
import { useWorkbookSession } from './useWorkbookSession';

interface UseWorkbookRestoreOptions {
  engine: WorkbookEngine;
  sessionStore: LocalSessionStore<WorkbookSnapshot>;
  start: WorkbookStart;
  /** Whether the user has changed the workbook; their work is never read over. */
  hasUserMutated: MutableRefObject<boolean>;
  /** What the workbook holds right now, as a snapshot. */
  getSnapshot: () => { title: string; workbook: WorkbookSnapshot };
  /** What a change of the workbook means for the saved copy. */
  current: unknown[];
  /** Takes over the sheets a restored workbook holds. */
  showView: (view: WorkbookView) => void;
  /** Takes the title a restored workbook carries. */
  setTitle: (title: string) => void;
  /** Says why a stored copy could not be opened. */
  report: (error: unknown) => void;
  /** Takes the notice of the start off the screen. */
  dismissNotice: () => void;
  /** Says what the copy that was opened held as formulas that reach out of the workbook. */
  showNotice: (text: string) => void;
  t: FileTexts;
}

/**
 * The saved copy of the workbook: it is written after every change and read again at
 * the next start.
 *
 * IndexedDB may hold a newer copy than localStorage, which was read at the start; the
 * newer one wins, unless the user has already changed the workbook in the meantime.
 */
export function useWorkbookRestore(options: UseWorkbookRestoreOptions) {
  const { engine, sessionStore, start, hasUserMutated, getSnapshot, current } = options;

  const { forgetSaved, afterPending, saveNow } = useWorkbookSession(
    sessionStore,
    hasUserMutated,
    getSnapshot,
    current
  );

  useEffect(() => {
    let cancelled = false;
    const generation = currentWipeGeneration();
    void sessionStore.load().then((loaded) => {
      if (cancelled || !loaded || hasUserMutated.current) return;
      // A copy that was thrown away while this read was on its way stays thrown away.
      if (generation !== currentWipeGeneration()) return;
      if (!isKeepEnabled()) return;
      if (start.savedSession && loaded.updatedAt <= start.savedSession.updatedAt) return;
      try {
        options.setTitle(loaded.title);
        const view = restoreSnapshot(engine, loaded.payload);
        options.showView(view);
        options.dismissNotice();
        // What was said spoke of the workbook that was open; a formula the copy held and the load kept
        // as text is said of the one that is open now.
        const said = restoreSaid(view.keptCells, options.t);
        if (said) options.showNotice(said);
      } catch (error) {
        options.report(
          `A newer saved copy of the workbook could not be opened: ${refusalReason(error)} The workbook that is open now stays as it is.`
        );
      }
    });
    return () => {
      cancelled = true;
    };
  }, [engine, sessionStore, start.savedSession]);

  return { forgetSaved, afterPending, saveNow };
}
