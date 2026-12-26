// Finds English that was only spelled in Indian letters, such as “फाइव अटेम्प्ट्स हैव बीन मेड” for “Five attempts have been
// made”. The letters are right, so no other check sees it. It compares the consonants, by their sound.

/** From क to ह: in all these alphabets a letter stands at the same place of its block. */
const INDIAN = 'kkkknssssnttttnttttnnppppmyrrlllvsssh';
const FIRST = 0x15;
const NASAL = 0x02;
const ENGLISH: Record<string, string> = Object.fromEntries(
  [...'bcdfgjkpqtvwxzsmnrlyh'].map((letter, i) => [letter, 'pktpkskpktvvkssmnrlyh'[i] ?? '']),
);

/** Shorter lines may sound alike by chance. */
const ENOUGH = 9;
const ALIKE = 0.7;

const once = (sounds: string) => sounds.replace(/(.)\1+/g, '$1');

const soundsOfIndian = (text: string) =>
  once(
    [...text.matchAll(/[\u0900-\u0d7f]/g)]
      .map(([letter]) => letter.charCodeAt(0) % 0x80)
      .map((at) => (at === NASAL ? 'n' : (INDIAN[at - FIRST] ?? '')))
      .join(''),
  );

const soundsOfEnglish = (text: string) =>
  once(
    text
      .toLowerCase()
      .replace(/([sctpg])h/g, (_, letter: string) => (letter === 'c' ? 's' : letter === 'g' ? 'k' : letter))
      .replace(/[a-z]/g, (letter) => ENGLISH[letter] ?? '')
      .replace(/[^a-z]/g, ''),
  );

/** How many letters both have in the same order. */
function inBoth(a: string, b: string): number {
  let row = new Array<number>(b.length + 1).fill(0);
  for (const letter of a) {
    const next = [0];
    for (let i = 0; i < b.length; i++)
      next.push(letter === b[i] ? (row[i] ?? 0) + 1 : Math.max(row[i + 1] ?? 0, next[i] ?? 0));
    row = next;
  }
  return row.at(-1) ?? 0;
}

/** A line that is mostly names looks the same, so read what this finds. */
export function isSpelledOut(english: string, said: string): boolean {
  const [a, b] = [soundsOfEnglish(english), soundsOfIndian(said)];
  return a.length >= ENOUGH && (2 * inBoth(a, b)) / (a.length + b.length) > ALIKE;
}
