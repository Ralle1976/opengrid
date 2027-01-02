import { useCallback, type MutableRefObject } from 'react';
import { countWipe, isKeepEnabled, setKeepEnabled } from '../core/keepSetting';
import { discardStoredWorkbookCopy, wipeAllSuiteLocalState } from '../core/localState';
import type { Messages } from '../i18n/messages';

interface UsePrivacyControlsOptions {
  t: (key: keyof Messages, vars?: Record<string, string | number>) => string;
  keepLocalCopy: boolean;
  setKeepLocalCopy: (on: boolean) => void;
  hasUserMutated: MutableRefObject<boolean>;
  confirm: (text: string) => void;
  handleResetEmpty: () => void;
  /** Forgets the copy the grid holds of the cells of the workbook. */
  forgetCopy: () => void;
  /** Runs the work after the saves that are already on their way. */
  afterPending: (work: () => Promise<void>) => Promise<void>;
  /** Writes the workbook out now, after the saves that are already on their way. */
  saveNow: () => Promise<void>;
}

export function usePrivacyControls(options: UsePrivacyControlsOptions) {
  const { t, keepLocalCopy, setKeepLocalCopy } = options;
  const { hasUserMutated, confirm, handleResetEmpty, forgetCopy, afterPending, saveNow } = options;

  const handleToggleKeepLocal = useCallback(async () => {
    const next = !keepLocalCopy;
    // The switch goes off before anything is wiped: a save that is still on
    // its way reads the switch and writes nothing.
    setKeepEnabled(next);
    setKeepLocalCopy(next);
    if (next) {
      // The workbook that is open now is the one the user asked to keep, unless a
      // wipe or switch-off ran while this save waited behind pending work.
      await saveNow();
      if (isKeepEnabled()) confirm(t('privacy.keptOnDone'));
      return;
    }
    countWipe();
    // The copy of the workbook goes away, and the lists of the user with it: a list
    // can be taken from the cells of a sheet. The language is not the workbook and stays.
    // The wipe waits behind the saves that are on their way, and the switch may be back
    // on by the time it runs: then nothing is taken away, and the notice says nothing.
    await afterPending(async () => {
      if (isKeepEnabled()) return;
      await discardStoredWorkbookCopy();
      confirm(t('privacy.keptOffDone'));
    });
  }, [keepLocalCopy, setKeepLocalCopy, t, confirm, afterPending, saveNow]);

  const handleDeleteEverything = useCallback(async () => {
    // The switch goes off first, so a save that was already on its way cannot
    // write the workbook back after the wipe.
    setKeepEnabled(false);
    setKeepLocalCopy(false);
    countWipe();
    await afterPending(async () => {
      await wipeAllSuiteLocalState();
      // A same-breath click on the keep switch before the wipe ran must not leave
      // the button claiming keep is on after removeSuiteLocalKeys() cleared storage.
      setKeepEnabled(false);
      setKeepLocalCopy(false);
      // The workbook was reset while any later save waited: it has nothing to keep,
      // and the user changes something again before its copy is written anew.
      hasUserMutated.current = false;
      // The copy the grid holds is of the workbook that is gone, and would bring its cells back.
      forgetCopy();
      handleResetEmpty();
      confirm(t('privacy.wipedDone'));
    });
  }, [t, confirm, setKeepLocalCopy, hasUserMutated, handleResetEmpty, forgetCopy, afterPending]);

  return { handleToggleKeepLocal, handleDeleteEverything };
}
