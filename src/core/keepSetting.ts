// Whether the workbook may be kept in this browser after the page closes.
// The setting itself is the only thing written while it is off: a workbook
// copy is written only after the user has asked for one.

export const KEEP_SETTING_KEY = 'opengrid:keepLocalCopy';

/** Every key the workbench writes to localStorage carries this prefix, so a wipe can find them all. */
export const SUITE_STORAGE_PREFIX = 'opengrid:';

/** Keeping a local copy is off until the user turns it on; nothing else counts as on. */
export function isKeepEnabled(): boolean {
  try {
    if (typeof window === 'undefined') return false;
    return window.localStorage.getItem(KEEP_SETTING_KEY) === '1';
  } catch {
    return false;
  }
}

/** Check whether keeping is currently enabled. Used by discard paths to avoid
  * removing sort lists if the user has turned the switch back on while a wipe
  * was pending. */
export function keepIsEnabled(): boolean {
  return isKeepEnabled();
}

export function setKeepEnabled(on: boolean): void {
  try {
    if (on) window.localStorage.setItem(KEEP_SETTING_KEY, '1');
    else window.localStorage.removeItem(KEEP_SETTING_KEY);
  } catch {
    // A blocked localStorage cannot hold the choice; the workbook simply stays unkept.
  }
  // Another tab hears the change of the choice.
  window.dispatchEvent(new StorageEvent('storage', { key: KEEP_SETTING_KEY, newValue: on ? '1' : null }));
}

/**
 * How often the user has thrown the stored copy away in this tab. A read that
 * was on its way when the copy was thrown away must not bring it back.
 */
let wipeGeneration = 0;

export function currentWipeGeneration(): number {
  return wipeGeneration;
}

/** Counts a wipe; the reads that are on their way from before it do not apply any more. */
export function countWipe(): void {
  wipeGeneration += 1;
}

/** Removes the keys of the workbench from localStorage; other origins' keys are not touched. */
export function removeSuiteLocalKeys(): void {
  try {
    const doomed: string[] = [];
    for (let i = 0; i < window.localStorage.length; i += 1) {
      const key = window.localStorage.key(i);
      if (key?.startsWith(SUITE_STORAGE_PREFIX)) doomed.push(key);
    }
    for (const key of doomed) window.localStorage.removeItem(key);
  } catch {
    // Storage access blocked; nothing of ours can be there to remove.
  }
}
