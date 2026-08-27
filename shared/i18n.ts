/**
 * Locale plumbing shared by the Worker (bot + API) and the Mini App.
 *
 * Three languages ship: English, Russian, Ukrainian. A user's effective locale
 * is their explicit override (`users.locale`, set in Settings) if any, else a
 * best-effort match on the Telegram-supplied `language_code`, else English.
 */

export const LOCALES = ['en', 'ru', 'uk'] as const;
export type Locale = (typeof LOCALES)[number];

export const DEFAULT_LOCALE: Locale = 'en';

/** Human names for the Settings picker — each in its own language. */
export const LOCALE_NAMES: Record<Locale, string> = {
  en: 'English',
  ru: 'Русский',
  uk: 'Українська',
};

export function isLocale(v: unknown): v is Locale {
  return typeof v === 'string' && (LOCALES as readonly string[]).includes(v);
}

/**
 * Map a raw Telegram `language_code` (`"ru"`, `"uk"`, `"en-GB"`, `"be"`, …) to
 * one of our locales. Only the primary subtag matters. Belarusian and Kazakh
 * speakers are far more likely to read Russian than English, so they fall to
 * `ru` rather than the English default.
 */
export function localeFromLanguageCode(code: string | null | undefined): Locale {
  const primary = (code ?? '').toLowerCase().split('-')[0];
  if (primary === 'ru' || primary === 'be' || primary === 'kk') return 'ru';
  if (primary === 'uk') return 'uk';
  return DEFAULT_LOCALE;
}

/** The locale to actually render in: explicit override wins, else auto-detect. */
export function resolveLocale(
  override: string | null | undefined,
  languageCode: string | null | undefined,
): Locale {
  return isLocale(override) ? override : localeFromLanguageCode(languageCode);
}

/**
 * Plural-form picker. English has two forms; Russian and Ukrainian share the
 * same three-way rule (one / few / many). `Intl.PluralRules` knows all of this
 * — we just map its category to a slot in the caller's forms object.
 */
export type PluralForms = {
  one: string;
  few?: string;
  many?: string;
  other: string;
};

export function plural(locale: Locale, n: number, forms: PluralForms): string {
  const cat = new Intl.PluralRules(locale).select(n);
  const pick =
    cat === 'one'
      ? forms.one
      : cat === 'few'
        ? (forms.few ?? forms.other)
        : cat === 'many'
          ? (forms.many ?? forms.other)
          : forms.other;
  return pick.replace('#', String(n));
}
