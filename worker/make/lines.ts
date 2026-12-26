import {
  type Book,
  type Chapter,
  chapterOf,
  type Section,
  sectionsIn,
  sentencesOf,
} from '../../shared/book.ts';
import { countWords } from '../../shared/sentences.ts';
import type { BookLine } from '../prompts.ts';

/** How a section becomes the pieces that 105B is asked for. No services and no files, so a script can do the same. */

/** With more in one request, 105B begins to leave lines out. */
const MOST_WORDS = 350;
const MOST_BLOCKS = 12;
/** Far more than so many words have. Text without spaces must not cost more than we set aside for it. */
const MOST_LETTERS = 4000;
/** Letters of what comes before a piece, so that 105B knows who "she" is. */
const MOST_BEFORE = 600;

/** The sentences of each block of a section, the first of which is at `section.from` in its chapter. */
export function textOf(book: Book, section: Section, chapter: Chapter): string[][] {
  const inChapter = sectionsIn(book, chapterOf(section.n));
  const { from } = section;
  const [toBlock, toSentence] = inChapter[inChapter.indexOf(section) + 1]?.from ?? [chapter.blocks.length, 0];
  return chapter.blocks.slice(from[0], toSentence ? toBlock + 1 : toBlock).map((block, i) => {
    const at = from[0] + i;
    return sentencesOf(block).slice(i ? 0 : from[1], at === toBlock ? toSentence : undefined);
  });
}

/** What stands on one line of a sentence, without the spaces around it. Only in a verse there are several. */
export const LINE = /\S(?:.*\S)?/g;
/** The others, such as a row of stars, are the same in every language. So is what no writer would call a sentence. */
export const hasWords = (line: string) =>
  /\p{L}/u.test(line) && !NUMBER.test(line) && line.length <= MOST_LETTERS;
/** Of a chapter, such as II. Alone on its line, 105B sometimes leaves it out. */
const NUMBER = /^[IVXLC]+\.?$/;

export const linesOf = (blocks: string[][]): BookLine[] =>
  blocks.flatMap((sentences, block) =>
    sentences.flatMap((sentence) =>
      (sentence.match(LINE) ?? []).filter(hasWords).map((text) => ({ text, block })),
    ),
  );

export function piecesOf(lines: BookLine[]): BookLine[][] {
  const pieces: BookLine[][] = [];
  let words = 0;
  let letters = 0;
  for (const line of lines) {
    const count = countWords(line.text);
    const first = pieces.at(-1)?.[0];
    const isFull = words + count > MOST_WORDS || letters + line.text.length > MOST_LETTERS;
    if (!first || isFull || line.block - first.block >= MOST_BLOCKS) {
      pieces.push([]);
      words = 0;
      letters = 0;
    }
    pieces.at(-1)?.push(line);
    words += count;
    letters += line.text.length;
  }
  return pieces;
}

/** The two lines before a piece, or only the last one when they are long. */
export function linesBefore(lines: BookLine[], [first]: BookLine[]): string[] {
  const start = first ? lines.indexOf(first) : 0;
  const before = lines.slice(Math.max(0, start - 2), start).map(({ text }) => text);
  while (before.join('').length > MOST_BEFORE) before.shift();
  return before;
}
