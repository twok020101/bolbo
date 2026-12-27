import { LANGUAGES, type Language } from '../../shared/languages.ts';

/**
 * 105B sometimes writes a word, or half of one, in the letters of another Indian language: एलिस on a page in Telugu. The
 * alphabets of India stand in Unicode one after the other, all in the same order, so each letter has a twin in the others.
 */

const FIRST = 0x0900;
/** Places for each alphabet. */
const PLACES = 0x80;
const ALPHABETS = 'Devanagari Bengali Gurmukhi Gujarati Oriya Tamil Telugu Kannada Malayalam'.split(' ');
/** All of them, without । and ॥, which they share. */
const INDIAN = /[\u0900-\u0963\u0966-\u0d7f]/g;

/** What sounds most like a letter that an alphabet doesn't have. Both in Devanagari. */
const NEAREST = new Map(
  [
    'खक',
    'गक',
    'घक',
    'छच',
    'झज',
    'ठट',
    'डट',
    'ढट',
    'थत',
    'दत',
    'धत',
    'फप',
    'बप',
    'भप',
    'षश',
    'शस',
    'ळल',
    'वब',
    'ऑओ',
    'ॉो',
    'ऍए',
    'ॅे',
    'ँं',
  ].map(([letter = '', nearest = '']) => [letter, nearest]),
);

/** The south has these two in Unicode, but hardly any typeface has them. */
const NOT_IN_THE_SOUTH = ['़', 'ँ'];

const placeOf = (letter: string) => (letter.charCodeAt(0) - FIRST) % PLACES;

/** Puts every letter of another Indian alphabet into the one of this language. */
export function inOwnLetters(lang: Language, text: string): string {
  const { script } = LANGUAGES[lang];
  const at = ALPHABETS.indexOf(script);
  // The full stop of Hindi, copied into English.
  if (at < 0) return text.replace(/\s*।/g, '.');
  const isOwn = new RegExp(`\\p{Script=${script}}`, 'u');
  const twinOf = (letter: string) => String.fromCharCode(FIRST + at * PLACES + placeOf(letter));
  const isSouth = at >= ALPHABETS.indexOf('Tamil');
  const inOwn = (letter: string): string => {
    if (isOwn.test(letter)) return letter;
    const twin = twinOf(letter);
    const inDevanagari = String.fromCharCode(FIRST + placeOf(letter));
    if (isOwn.test(twin) && !(isSouth && NOT_IN_THE_SOUTH.includes(inDevanagari))) return twin;
    const nearest = NEAREST.get(inDevanagari);
    return nearest ? inOwn(nearest) : '';
  };
  if (![...text.matchAll(INDIAN)].some(([letter]) => !isOwn.test(letter))) return text;
  // क़ is क and a dot below. Half a word in other letters can leave a silent sign before a vowel.
  const silent = twinOf('्');
  const vowels = `[${twinOf('ा')}-${twinOf('ौ')}]`;
  return text
    .normalize('NFD')
    .replace(INDIAN, inOwn)
    .replace(new RegExp(`${silent}(?=${vowels})`, 'gu'), '')
    .normalize('NFC');
}
