import { createContext, useContext, useEffect, useState, type ReactNode } from 'react';
import { de } from './de';
import { en } from './en';
import { es } from './es';
import { fr } from './fr';
import { it } from './it';
import { nl } from './nl';
import { pl } from './pl';
import { pt } from './pt';
import type { Translations } from './translations';

/** Names as shown in the language selector, each in its own language. */
export const LANGUAGES = {
  en: 'English',
  de: 'Deutsch',
  es: 'Español',
  fr: 'Français',
  it: 'Italiano',
  nl: 'Nederlands',
  pl: 'Polski',
  pt: 'Português',
} as const;

export type Locale = keyof typeof LANGUAGES;

const LOCALE_STORAGE_KEY = 'dms-locale';

const locales: Record<Locale, Translations> = { en, de, es, fr, it, nl, pl, pt };

function detectLocale(): Locale {
  const saved = localStorage.getItem(LOCALE_STORAGE_KEY) as Locale | null;
  if (saved && saved in locales) return saved;
  for (const tag of navigator.languages) {
    const lang = tag.split('-')[0].toLowerCase();
    if (lang in locales) return lang as Locale;
  }
  return 'en';
}

type I18nContextType = {
  t: Translations;
  locale: Locale;
  setLocale: (locale: Locale) => void;
};

const I18nContext = createContext<I18nContextType>({
  t: en,
  locale: 'en',
  setLocale: () => undefined,
});

export function I18nProvider({ children }: { children: ReactNode }) {
  const [locale, setLocaleState] = useState<Locale>(detectLocale);

  useEffect(() => {
    document.documentElement.lang = locale;
  }, [locale]);

  const setLocale = (newLocale: Locale) => {
    setLocaleState(newLocale);
    localStorage.setItem(LOCALE_STORAGE_KEY, newLocale);
  };

  return (
    <I18nContext.Provider value={{ t: locales[locale], locale, setLocale }}>
      {children}
    </I18nContext.Provider>
  );
}

export function useTranslation() {
  return useContext(I18nContext);
}
