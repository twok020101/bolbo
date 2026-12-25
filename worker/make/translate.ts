import type { TranslatedSection } from '../../shared/api.ts';
import type { Language } from '../../shared/languages.ts';
import { countWords } from '../../shared/sentences.ts';
import type { Bindings } from '../env.ts';
import { readForAll, saveForAll } from '../files.ts';
import { hashed } from '../hash.ts';
import { PRICE } from '../paid/index.ts';
import { type BookLine, howToSayIt, type InTurn } from '../prompts.ts';
import { Refused } from '../refused.ts';
import { cueOf } from '../stories.ts';
import { askInTurn } from './ask.ts';
import type { SectionText } from './section.ts';

/**
 * A section in another language. It goes to 105B in pieces, and each piece is paid for and saved by itself, for everyone.
 * What 105B mixed up is a smaller piece of its own the next time, so asking again repeats only what failed.
 */

/** With more in one request, 105B begins to leave lines out. */
const MOST_WORDS = 350;
const MOST_BLOCKS = 12;
/** A Worker can wait for six replies at a time. In the queue a seventh would use up its time, so one place stays free. */
const AT_ONCE = 5;

/** What stands on one line of a sentence, without the spaces around it. Only in a verse there are several. */
const LINE = /\S(?:.*\S)?/g;
/** The others, such as a row of stars, are the same in every language. */
const hasWords = (line: string) => /\p{L}/u.test(line);

const linesOf = (blocks: string[][]): BookLine[] =>
  blocks.flatMap((sentences, block) =>
    sentences.flatMap((sentence) =>
      (sentence.match(LINE) ?? []).filter(hasWords).map((text) => ({ text, block })),
    ),
  );

function piecesOf(lines: BookLine[]): BookLine[][] {
  const pieces: BookLine[][] = [];
  let words = 0;
  for (const line of lines) {
    const count = countWords(line.text);
    const first = pieces.at(-1)?.[0];
    if (!first || words + count > MOST_WORDS || line.block - first.block >= MOST_BLOCKS) {
      pieces.push([]);
      words = 0;
    }
    pieces.at(-1)?.push(line);
    words += count;
  }
  return pieces;
}

/** Refuses only when nothing at all could be translated. Otherwise what is missing stays as the writer wrote it. */
export async function translateSection(
  env: Bindings,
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
        const answers = await translatePiece(env, section, lang, lines, rest);
        for (const [i, line] of rest.entries()) if (answers[i]) said.set(line, answers[i]);
        rest = rest.filter((line) => !said.has(line));
      }
    } catch (error) {
      if (!(error instanceof Refused)) throw error;
      refusals.push(error);
    }
  });
  const refusal = refusals.find(({ why }) => why === 'full') ?? refusals[0];
  if (refusal && said.size === 0) throw refusal;

  const inOrder = lines.values();
  const put = (text: string) => {
    const line = hasWords(text) && inOrder.next().value;
    return (line && said.get(line)) || text;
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
  env: Bindings,
  { book, n }: SectionText,
  lang: Language,
  lines: BookLine[],
  piece: BookLine[],
): Promise<InTurn> {
  const start = piece[0] ? lines.indexOf(piece[0]) : 0;
  const before = lines
    .slice(Math.max(0, start - 2), start)
    .map(({ text }) => text)
    .join(' ');
  const question = howToSayIt(piece, lang, {
    title: book.title.en,
    before,
    names: cueOf(book.id, n)?.names,
  });
  const name = `page-${lang}-${await hashed(piece.map(({ text }) => text).join('\n'))}` as const;
  return askInTurn(
    { env, book: book.id, pot: 'translation' },
    name,
    question,
    () => readForAll(env.MEDIA, book.id, name),
    (answer) => saveForAll(env.MEDIA, book.id, name, answer),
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
