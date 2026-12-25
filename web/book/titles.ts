/** The names of chapters. The app shows the number of a chapter itself, so a name is only a name. */

const DIGITS = '\\d{1,3}|[०-९]{1,3}';
const ROMAN = '(?=[ivxlc])c{0,3}(?:xc|xl|l?x{0,3})(?:ix|iv|v?i{0,3})';
const WORDS =
  'one|two|three|four|five|six|seven|eight|nine|ten|eleven|twelve|\\p{L}{3,5}teen|(?:twenty|thirty|forty)(?:[- ]\\p{L}+)?';
const NUMBER = `(?:${DIGITS}|${ROMAN}|${WORDS})(?![\\p{L}\\p{M}\\p{N}])`;
/** "CHAPTER I.", "Chapter Two:", "अध्याय ३". Without the word "chapter" there has to be a mark after it: "IV.", "12 -" */
const NUMBERED = new RegExp(
  `^(?:(?:chapter|अध्याय|परिच्छेद)\\s+${NUMBER}|(?:${DIGITS}|${ROMAN})(?=\\s*(?:$|[.:)\\]—–-])))[\\s.:)\\]—–-]*`,
  'iu',
);
/** A number in a paragraph of its own: "( २ )", "II.", "3" */
const ONLY_NUMBER = new RegExp(`^[[(]?\\s*(${DIGITS}|[IVXLC]+)\\s*[\\])]?[.।]?$`, 'u');
/** These have chapters inside them: "PART I", "Book Two: The Return", "पहला भाग" */
const PART = new RegExp(
  `^(?:part|book|volume)\\s+(?:the\\s|${NUMBER})|^(?:\\S+\\s+)?(?:भाग|खंड|खण्ड)(?:\\s+\\S+)?$`,
  'iu',
);

/** Pages that are about the book, not in it. */
const ABOUT_THE_BOOK = [
  /^(table of |detailed )?contents( of .*)?\W*$/i,
  /^(list of )?(illustrations|colou?r plates)\W*$/i,
  /^(cover|title[ -]?page|copyright( page)?|colophon|imprint|index)\W*$/i,
  /^about( (this|the) (digital edition|edition|e-?book|author|publisher))?\W*$/i,
  /^(also|other (books|works|titles)) by |^by the same author/i,
  /^transcriber[’']?s?[’']? notes?/i,
  /project gutenberg/i,
  /^(विषय[- ]?सूची|अनुक्रम|इस डिजिटल|সূচিপত্র|সম্পর্কে|এই ডিজিটাল)/,
];
/** Small words in the middle of an English title. */
const SMALL = /^(a|an|and|as|at|but|by|for|from|in|into|nor|of|on|or|the|to|with)$/i;

export const isPart = (title: string): boolean => PART.test(title);
export const isAboutTheBook = (title: string): boolean => ABOUT_THE_BOOK.some((page) => page.test(title));

/** Without its number: "CHAPTER I. Down the Rabbit-Hole" is "Down the Rabbit-Hole", and "Chapter 5" is ''. */
export const nameIn = (title: string): string => title.replace(NUMBERED, '').trim();

/** What is left of a title when only its letters and numbers count. */
export const bare = (text: string): string => text.toLowerCase().replace(/[^\p{L}\p{M}\p{N}]/gu, '');

/** The number that this text is, if it is nothing else. */
export function numberIn(text: string): number | undefined {
  const [, number] = text.match(ONLY_NUMBER) ?? [];
  if (!number) return;
  if (/[IVXLC]/.test(number)) return fromRoman(number);
  return Number(number.replace(/[०-९]/g, (digit) => String(digit.charCodeAt(0) - 0x966)));
}

function fromRoman(roman: string): number {
  const values = [...roman].map((letter) => ({ I: 1, V: 5, X: 10, L: 50, C: 100 })[letter] ?? 0);
  return values.reduce((sum, value, i) => sum + (value < (values[i + 1] ?? 0) ? -value : value), 0);
}

/** "THE MAN WITH THE TWISTED LIP" is shouting: "The Man with the Twisted Lip". */
export function calm(title: string): string {
  if (/\p{Ll}/u.test(title)) return title;
  const words = title.split(' ');
  return words
    .map((word, i) => {
      if (/^[IVX]+\W*$/.test(word)) return word;
      const small = word.toLowerCase();
      if (i > 0 && i < words.length - 1 && SMALL.test(word)) return small;
      return small.replace(/(?<![\p{L}\p{N}’'])\p{L}/gu, (letter) => letter.toUpperCase());
    })
    .join(' ');
}
