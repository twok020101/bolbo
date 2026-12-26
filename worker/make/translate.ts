import type { TranslatedSection } from '../../shared/api.ts';
import type { Language } from '../../shared/languages.ts';
import { countWords } from '../../shared/sentences.ts';
import { readBookFile, saveBookFile } from '../files.ts';
import { hashed } from '../hash.ts';
import { type BookWork, PRICE } from '../paid/index.ts';
import { type BookLine, howToSayIt, type InTurn, isForgotten } from '../prompts.ts';
import { orNull, Refused } from '../refused.ts';
import { cueOf } from '../stories.ts';
import { askInTurn } from './ask.ts';
import { withQuotes } from './quotes.ts';
import type { SectionText } from './section.ts';

/**
 * A section in another language. It goes to 105B in pieces, and each piece is paid for and saved by itself, for everyone.
 * What 105B mixed up is a smaller piece of its own the next time, so asking again repeats only what failed.
 */

/** Raised when the question changes, so that a page is translated again. */
const EDITION = 4;
/** With more in one request, 105B begins to leave lines out. */
const MOST_WORDS = 350;
const MOST_BLOCKS = 12;
/** Far more than so many words have. Text without spaces must not cost more than we set aside for it. */
const MOST_LETTERS = 4000;
/** Letters of what comes before a piece, so that 105B knows who "she" is. */
const MOST_BEFORE = 600;
/** A Worker can wait for six replies at a time. In the queue a seventh would use up its time, so one place stays free. */
const AT_ONCE = 5;

/** What stands on one line of a sentence, without the spaces around it. Only in a verse there are several. */
const LINE = /\S(?:.*\S)?/g;
/** The others, such as a row of stars, are the same in every language. So is what no writer would call a sentence. */
const hasWords = (line: string) => /\p{L}/u.test(line) && !NUMBER.test(line) && line.length <= MOST_LETTERS;
/** Of a chapter, such as II. Alone on its line, 105B sometimes leaves it out. */
const NUMBER = /^[IVXLC]+\.?$/;

const linesOf = (blocks: string[][]): BookLine[] =>
  blocks.flatMap((sentences, block) =>
    sentences.flatMap((sentence) =>
      (sentence.match(LINE) ?? []).filter(hasWords).map((text) => ({ text, block })),
    ),
  );

function piecesOf(lines: BookLine[]): BookLine[][] {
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

/** Refuses only when nothing at all could be translated. Otherwise what is missing stays as the writer wrote it. */
export async function translateSection(
  work: BookWork,
  section: SectionText,
  lang: Language,
): Promise<TranslatedSection> {
  const lines = linesOf(section.blocks);
  const said = new Map<BookLine, string>();
  const refusals: Refused[] = [];
  await eachOf(piecesOf(lines), async (piece) => {
    let rest = piece;
    try {
      // Each time around, at least one paragraph is done.
      while (rest.length > 0) {
        const answers = await translatePiece(work, section, lang, lines, rest);
        for (const [i, line] of rest.entries()) if (answers[i]) said.set(line, answers[i]);
        rest = rest.filter((line) => !said.has(line));
      }
    } catch (error) {
      if (!(error instanceof Refused)) throw error;
      refusals.push(error);
    }
    // One more try, with the lines beside it, because alone it would be left out again. After that it stays as it is.
    const wasForgotten = (line?: BookLine) => line && isForgotten(line.text, said.get(line) ?? '', lang);
    const again = piece.filter((_, i) => [i - 1, i, i + 1].some((at) => wasForgotten(piece[at])));
    if (again.length === 0) return;
    const answers = await translatePiece(work, section, lang, lines, again).catch(orNull);
    for (const [i, line] of again.entries())
      if (answers?.[i] && wasForgotten(line)) said.set(line, answers[i]);
  });
  const refusal = refusals.find(({ why }) => why === 'full') ?? refusals[0];
  if (refusal && said.size === 0) throw refusal;

  const inOrder = lines.values();
  const put = (text: string) => {
    const line = hasWords(text) && inOrder.next().value;
    const translated = line && said.get(line);
    return translated ? withQuotes(translated) : text;
  };
  const left = lines.filter((line) => !said.has(line)).map(({ block }) => section.from[0] + block);
  return {
    from: section.from,
    blocks: section.blocks.map((sentences) => sentences.map((sentence) => sentence.replace(LINE, put))),
    left: [...new Set(left)],
    why: refusal?.why,
  };
}

async function translatePiece(
  work: BookWork,
  { book, n }: SectionText,
  lang: Language,
  lines: BookLine[],
  piece: BookLine[],
): Promise<InTurn> {
  const { MEDIA } = work.env;
  const start = piece[0] ? lines.indexOf(piece[0]) : 0;
  const before = lines
    .slice(Math.max(0, start - 2), start)
    .map(({ text }) => text)
    .join(' ')
    .slice(-MOST_BEFORE);
  const question = howToSayIt(piece, lang, {
    title: book.title.en,
    before,
    names: (await cueOf(work.env, book.id, n))?.names,
  });
  const name = `page-${lang}-${EDITION}-${await hashed(piece.map(({ text }) => text).join('\n'))}` as const;
  return askInTurn(
    work,
    name,
    question,
    () => readBookFile(MEDIA, book.id, name),
    (answer) => saveBookFile(MEDIA, book.id, name, answer),
    PRICE.translate,
  );
}

/** Runs through a list, with a few of them at the same time. */
async function eachOf<T>(list: T[], run: (one: T) => Promise<void>): Promise<void> {
  const queue = list.values();
  const takeTurns = async () => {
    for (const one of queue) await run(one);
  };
  await Promise.all(Array.from({ length: AT_ONCE }, takeTurns));
}
