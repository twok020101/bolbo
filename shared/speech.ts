/** Where someone talks in a book, so that each of them can have a voice of their own when it is read aloud. */

/** From one letter of a block up to another. */
export type Piece = [from: number, to: number];

/** Quotation marks. Speech that goes on in the next paragraph has none at its end. */
const QUOTED = /[“"][^”"]*(?:[”"]|$)/g;
/** An older Hindi print has single ones. In English they would be apostrophes. */
const QUOTED_IN_HINDI = /'[^']*'/g;
/** In a play: "मीर—", "मिर्जा ने कहा—". */
const NAMED = /^(?:\S+ ){0,3}[^\s—]+\s?—\s?/;
/** Hindi of a century ago: "लौंडी से कहा-जाकर". Without such a verb, a hyphen only joins two words. */
const SAID = /(?:कहा|कहते|कहतीं|बोल[ाेी]|पूछा|लग[ाेी]|थीं?|थे|दिया|मिलता|आता|पड़े|लूँ|दूँगा)\s?[-—](?=[^\s'])/;
const HINDI = /\p{Script=Devanagari}/u;

/** Every piece of speech in a block. What follows a dash can be over any time, so each sentence of it is one piece. */
export function speechIn(sentences: string[]): Piece[] {
  const text = sentences.join('');
  const quoted = marked(text, QUOTED);
  if (quoted.length > 0) return quoted;
  const isHindi = HINDI.test(text);
  const said: Piece[] = [];
  let end = 0;
  for (const [i, sentence] of sentences.entries()) {
    const dash = (i === 0 && sentence.match(NAMED)) || (isHindi && sentence.match(SAID));
    if (dash) said.push([end + (dash.index ?? 0) + dash[0].length, end + sentence.length]);
    else if (said.length > 0 && /\p{L}/u.test(sentence)) said.push([end, end + sentence.length]);
    end += sentence.length;
  }
  return said.length > 0 || !isHindi ? said : marked(text, QUOTED_IN_HINDI);
}

const marked = (text: string, marks: RegExp): Piece[] =>
  [...text.matchAll(marks)].map(({ 0: { length }, index }) => [index, index + length]);
