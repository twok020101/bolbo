/** The languages Bulbul reads, by their letters. Marathi shares its letters with Hindi. */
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
