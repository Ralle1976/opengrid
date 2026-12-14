import { useCallback, useEffect, useRef, type MutableRefObject } from 'react';
import type { LocalSessionStore, WorkbookSnapshot } from '../core/sessionStore';

const AUTOSAVE_DELAY_MS = 100;

/**
 * Saves the workbook shortly after every change and before the page is closed.
 * Nothing is saved before the user changes something, so a stored workbook that could not be
 * opened is never overwritten by merely moving around in the sample one.
 */
export function useWorkbookSession(
  sessionStore: LocalSessionStore<WorkbookSnapshot>,
  hasUserMutated: MutableRefObject<boolean>,
  getSnapshot: () => { title: string; workbook: WorkbookSnapshot },
  changed: unknown[]
) {
  // Saves run one after another, so a slow one cannot outlive a reset and bring back what was forgotten.
  const pendingRef = useRef<Promise<void>>(Promise.resolve());

  const queueSave = useCallback(() => {
    pendingRef.current = pendingRef.current
      .then(() => {
        // A workbook that was reset while this save waited has nothing to keep; the
        // user changes something again before its copy is written anew.
        if (!hasUserMutated.current) return;
        const { title, workbook } = getSnapshot();
        return sessionStore.save(title, workbook);
      })
      .catch(() => undefined);
  }, [getSnapshot, hasUserMutated, sessionStore]);

  useEffect(() => {
    if (!hasUserMutated.current) return;
    const timer = window.setTimeout(queueSave, AUTOSAVE_DELAY_MS);
    return () => window.clearTimeout(timer);
  }, changed);

  useEffect(() => {
    const onBeforeUnload = () => {
      if (hasUserMutated.current) queueSave();
    };
    window.addEventListener('beforeunload', onBeforeUnload);
    return () => window.removeEventListener('beforeunload', onBeforeUnload);
  }, [hasUserMutated, queueSave]);

  const forgetSaved = useCallback(() => {
    pendingRef.current = pendingRef.current
      .then(() => sessionStore.clear())
      .catch(() => undefined);
    return pendingRef.current;
  }, [sessionStore]);

  /**
   * Runs work after the saves that are already on their way. A wipe that ran
   * beside them could be overtaken by a save that was already on its way, and
   * what was wiped would be written back.
   */
  const afterPending = useCallback((work: () => Promise<void>) => {
    pendingRef.current = pendingRef.current.then(work).catch(() => undefined);
    return pendingRef.current;
  }, []);

  /**
   * Writes the workbook out now. The workbook is written even when the user
   * has not changed anything: they asked for a copy of what is open.
   */
  const saveCurrent = useCallback(async () => {
    pendingRef.current = pendingRef.current
      .then(() => {
        const { title, workbook } = getSnapshot();
        return sessionStore.save(title, workbook);
      })
      .catch(() => undefined);
    await pendingRef.current;
  }, [getSnapshot, sessionStore]);

  return { forgetSaved, afterPending, saveNow: saveCurrent };
}
