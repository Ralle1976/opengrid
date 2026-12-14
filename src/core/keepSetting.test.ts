import { beforeEach, describe, expect, it } from 'vitest';
import { KEEP_SETTING_KEY, isKeepEnabled, setKeepEnabled, removeSuiteLocalKeys } from './keepSetting';

describe('keepSetting', () => {
  beforeEach(() => {
    window.localStorage.clear();
  });

  it('is off by default', () => {
    expect(isKeepEnabled()).toBe(false);
    expect(window.localStorage.getItem(KEEP_SETTING_KEY)).toBeNull();
  });

  it('turns on and off, and the choice survives a fresh read', () => {
    setKeepEnabled(true);
    expect(isKeepEnabled()).toBe(true);
    expect(window.localStorage.getItem(KEEP_SETTING_KEY)).toBe('1');

    setKeepEnabled(false);
    expect(isKeepEnabled()).toBe(false);
    expect(window.localStorage.getItem(KEEP_SETTING_KEY)).toBeNull();
  });

  it('removes only the keys of the workbench, not the keys of another app', () => {
    window.localStorage.setItem('opengrid:locale', 'de');
    window.localStorage.setItem('other-app:key', 'x');

    removeSuiteLocalKeys();

    expect(window.localStorage.getItem('opengrid:locale')).toBeNull();
    expect(window.localStorage.getItem('other-app:key')).toBe('x');
  });
});
