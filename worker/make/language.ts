import { LANGUAGES, type Language } from '../../shared/languages.ts';

/** Whether most of its letters are the ones that this language is written in. Never true without any letters. */
export function isWrittenIn(lang: Language, text: string): boolean {
  const own = text.match(new RegExp(`\\p{Script=${LANGUAGES[lang].script}}`, 'gu'))?.length ?? 0;
  const all = text.match(/[\p{L}\p{M}]/gu)?.length ?? 0;
  return own * 2 > all;
}

/** Hindi words that are in nearly every sentence, as they are typed on a phone. None of them is an English word. */
const TYPED_HINDI =
  /^(hai|hain|hoon|hota|mein|nahi|nahin|kya|kyun|aur|ka|ki|ke|ko|se|bhi|tha|thi|raha|rahi|toh|yeh|woh|mera|meri|apna|jo|ek|kuch|phir|sab|abhi|kar|karo|gaya|bola)$/i;
const TOO_MUCH_HINDI = 0.1;

/** It has the letters of English, but it is Hindi: a rapper's lines came back like this from 105B. */
export function isTypedHindi(text: string): boolean {
  const words = text.match(/\p{L}+/gu) ?? [];
  return words.filter((word) => TYPED_HINDI.test(word)).length > words.length * TOO_MUCH_HINDI;
}

/** The languages Bulbul reads, by their letters. Marathi shares its letters with Hindi, so it is never guessed. */
const SCRIPTS: [language: string, letters: RegExp][] = [
  ['hi-IN', /\p{Script=Devanagari}/gu],
  ['bn-IN', /\p{Script=Bengali}/gu],
  ['pa-IN', /\p{Script=Gurmukhi}/gu],
  ['gu-IN', /\p{Script=Gujarati}/gu],
  ['od-IN', /\p{Script=Oriya}/gu],
  ['ta-IN', /\p{Script=Tamil}/gu],
  ['te-IN', /\p{Script=Telugu}/gu],
  ['kn-IN', /\p{Script=Kannada}/gu],
  ['ml-IN', /\p{Script=Malayalam}/gu],
];

/** What to call it when it should be in `lang`: a sentence that has no translation is still in another language. */
export const languageIn = (lang: Language, text: string): string =>
  isWrittenIn(lang, text) ? `${lang}-IN` : languageOf(text);

/** By the Indian letters it has most of. English words inside such a text don't count. */
export function languageOf(text: string): string {
  let language = 'en-IN';
  let most = 0;
  for (const [candidate, letters] of SCRIPTS) {
    const count = text.match(letters)?.length ?? 0;
    if (count > most) [language, most] = [candidate, count];
  }
  return language;
}
