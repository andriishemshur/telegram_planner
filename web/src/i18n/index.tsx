import { createContext, useContext, useMemo, type ReactNode } from 'react';
import {
  DEFAULT_LOCALE,
  LOCALE_NAMES,
  localeFromLanguageCode,
  type Locale,
} from '@shared/i18n';
import { useMe } from '../api/hooks';
import { tg } from '../lib/telegram';
import { en } from './en';
import { ru } from './ru';
import { uk } from './uk';
import type { Strings } from './types';

const CATALOG: Record<Locale, Strings> = { en, ru, uk };

/** Direct catalogue access, for code that can't use the `useT()` hook. */
export function stringsFor(locale: Locale): Strings {
  return CATALOG[locale];
}

/**
 * Best guess before `/api/me` has resolved (and for the pre-auth screens):
 * the Telegram client language, falling back to the browser's.
 */
export function guessLocale(): Locale {
  const fromTg = tg?.initDataUnsafe?.user?.language_code;
  return localeFromLanguageCode(fromTg ?? (typeof navigator !== 'undefined' ? navigator.language : null));
}

type Ctx = { locale: Locale; t: Strings };
const I18nContext = createContext<Ctx>({ locale: DEFAULT_LOCALE, t: CATALOG[DEFAULT_LOCALE] });

/**
 * Locale comes from the server's `resolvedLocale` (explicit override, else the
 * Telegram language) once `/api/me` is in cache; until then, and if it fails,
 * `guessLocale()`. Switching language in Settings refetches `me`, which
 * re-renders the whole tree in the new language.
 */
export function I18nProvider({ children }: { children: ReactNode }) {
  const me = useMe();
  const locale = me.data?.user.resolvedLocale ?? guessLocale();
  const value = useMemo<Ctx>(() => ({ locale, t: CATALOG[locale] }), [locale]);
  return <I18nContext.Provider value={value}>{children}</I18nContext.Provider>;
}

export function useT(): Strings {
  return useContext(I18nContext).t;
}

export function useLocale(): Locale {
  return useContext(I18nContext).locale;
}

/** Native language name, for the "Automatic — X" hint in Settings. */
export function localeName(locale: Locale): string {
  return LOCALE_NAMES[locale];
}

/** Locale-aware fallback for dates older than a week (see components/Chips). */
export function formatShortDate(iso: string, locale: Locale): string {
  return new Date(iso).toLocaleDateString(locale, { day: 'numeric', month: 'short' });
}
