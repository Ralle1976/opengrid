// Who speaks which language: the provider resolves the locale once (a stored
// choice wins, then the build's VITE_DEFAULT_LOCALE, then the browser) and
// hands out `t`, which fills "{var}" slots in the dictionary texts.

import React, { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import { de } from './de';
import { en } from './en';
import type { Locale, Messages } from './messages';

const STORAGE_KEY = 'opengrid:locale';

const DICTIONARIES: Record<Locale, Messages> = { de, en };

function readStoredLocale(): Locale | null {
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    return raw === 'de' || raw === 'en' ? raw : null;
  } catch {
    // Storage the browser refuses to open (a sandboxed frame, a strict mode): the app still starts.
    return null;
  }
}

/** The build's fixed choice, unless it says "auto" or is missing. */
function envDefaultLocale(): Locale | null {
  const raw = import.meta.env.VITE_DEFAULT_LOCALE;
  return raw === 'de' || raw === 'en' ? raw : null;
}

function detectLocale(): Locale {
  const stored = readStoredLocale();
  if (stored) return stored;
  const forced = envDefaultLocale();
  if (forced) return forced;
  if (typeof navigator !== 'undefined' && navigator.language?.toLowerCase().startsWith('de')) {
    return 'de';
  }
  return 'en';
}

interface I18nContextValue {
  locale: Locale;
  setLocale: (locale: Locale) => void;
  t: (key: string, vars?: Record<string, string | number>) => string;
}

const I18nContext = createContext<I18nContextValue | null>(null);

export const I18nProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [locale, setLocaleState] = useState<Locale>(detectLocale);

  useEffect(() => {
    document.documentElement.lang = locale;
    if (
      !document.title ||
      document.title === DICTIONARIES.en['app.title'] ||
      document.title === DICTIONARIES.de['app.title']
    ) {
      document.title = DICTIONARIES[locale]['app.title'];
    }
  }, [locale]);

  const setLocale = useCallback((next: Locale) => {
    setLocaleState(next);
    try {
      window.localStorage.setItem(STORAGE_KEY, next);
    } catch {
      // Storage disabled (private mode): the choice lives for this session only.
    }
  }, []);

  const t = useCallback<I18nContextValue['t']>(
    (key: string, vars) => {
      let text = (DICTIONARIES[locale] as Record<string, string>)[key] ?? (DICTIONARIES.en as Record<string, string>)[key] ?? key;
      if (vars) {
        for (const [name, value] of Object.entries(vars)) {
          text = text.replaceAll(`{${name}}`, String(value));
        }
      }
      return text;
    },
    [locale]
  );

  const value = useMemo(() => ({ locale, setLocale, t }), [locale, setLocale, t]);
  return <I18nContext.Provider value={value}>{children}</I18nContext.Provider>;
};

export function useI18n(): I18nContextValue {
  const value = useContext(I18nContext);
  if (!value) throw new Error('useI18n must be used inside I18nProvider');
  return value;
}
