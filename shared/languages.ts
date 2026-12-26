/** The languages that a book can be read in. Adding one is one line. */
export const LANGUAGES = {
  hi: { name: 'Hindi', script: 'Devanagari' },
  en: { name: 'English', script: 'Latin' },
  ta: { name: 'Tamil', script: 'Tamil' },
} as const;

export type Language = keyof typeof LANGUAGES;

export const isLanguage = (lang: string): lang is Language => Object.hasOwn(LANGUAGES, lang);
