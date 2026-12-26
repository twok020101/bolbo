import { expect, it } from 'vitest';
import { LANGUAGES, type Language } from '../../shared/languages.ts';
import { isWrittenIn, languageIn } from '../../worker/make/language.ts';

it.each(Object.entries(LANGUAGES))('knows the letters of %s by its own name', (lang, { own }) => {
  expect(isWrittenIn(lang as Language, own)).toBe(true);
  expect(languageIn(lang as Language, own)).toBe(`${lang}-IN`);
});

it('tells the voice which language a sentence without a translation is in', () => {
  expect(languageIn('mr', 'दोन भाऊ होते.')).toBe('mr-IN');
  expect(languageIn('ta', 'दो भाई थे।')).toBe('hi-IN');
  expect(languageIn('ta', 'Two brothers.')).toBe('en-IN');
});
