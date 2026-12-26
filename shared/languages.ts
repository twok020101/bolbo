/**
 * The languages that Sarvam 105B translates into and Sarvam's voices speak. Adding one is one line. Each key is
 * Sarvam's own code, so Odia is `od`.
 */
export const LANGUAGES = {
  hi: { name: 'Hindi', own: 'हिन्दी', script: 'Devanagari' },
  en: { name: 'English', own: 'English', script: 'Latin' },
  bn: { name: 'Bengali', own: 'বাংলা', script: 'Bengali' },
  mr: { name: 'Marathi', own: 'मराठी', script: 'Devanagari' },
  te: { name: 'Telugu', own: 'తెలుగు', script: 'Telugu' },
  ta: { name: 'Tamil', own: 'தமிழ்', script: 'Tamil' },
  gu: { name: 'Gujarati', own: 'ગુજરાતી', script: 'Gujarati' },
  kn: { name: 'Kannada', own: 'ಕನ್ನಡ', script: 'Kannada' },
  ml: { name: 'Malayalam', own: 'മലയാളം', script: 'Malayalam' },
  pa: { name: 'Punjabi', own: 'ਪੰਜਾਬੀ', script: 'Gurmukhi' },
  od: { name: 'Odia', own: 'ଓଡ଼ିଆ', script: 'Oriya' },
} as const;

export type Language = keyof typeof LANGUAGES;

export const isLanguage = (lang: string): lang is Language => Object.hasOwn(LANGUAGES, lang);

/** Those that the page of a book is offered in. */
export const PAGE_LANGUAGES: Language[] = ['hi', 'en', 'ta'];
