import type { TranslatedSection } from '../../shared/api.ts';
import type { Language } from '../../shared/languages.ts';
import { countWords } from '../../shared/sentences.ts';
import type { Bindings } from '../env.ts';
import { readForAll, saveForAll } from '../files.ts';
import { hashed } from '../hash.ts';
import { PRICE } from '../paid/index.ts';
import { howToSayIt, lineIn } from '../prompts.ts';
import { Refused } from '../refused.ts';
import { cueOf } from '../stories.ts';
import { askInTurn } from './ask.ts';
import type { SectionText } from './section.ts';

/**
 * A section in another language. It goes to 105B in pieces, and each piece is paid for and saved by itself, for everyone.
 * So asking again repeats only what failed.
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

type Line = { text: string; block: number };

const linesOf = (blocks: string[][]): Line[] =>
  blocks.flatMap((sentences, block) =>
    sentences.flatMap((sentence) =>
      (sentence.match(LINE) ?? []).filter(hasWords).map((text) => ({ text, block })),
    ),
  );

function piecesOf(lines: Line[]): Line[][] {
  const pieces: Line[][] = [];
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
  const pieces = piecesOf(lines);
  const refusals: Refused[] = [];
  const left = new Set<number>();
  const translated = await eachOf(pieces, async (piece) => {
    try {
      return await translatePiece(env, section, lang, lines, piece);
    } catch (error) {
      if (!(error instanceof Refused)) throw error;
      refusals.push(error);
      for (const { block } of piece) left.add(section.from[0] + block);
      return piece.map(({ text }) => text);
    }
  });
  const refusal = refusals.find(({ why }) => why === 'full') ?? refusals[0];
  if (refusal && refusals.length === pieces.length) throw refusal;

  const said = translated.flat().values();
  const blocks = section.blocks.map((sentences) =>
    sentences.map((sentence) =>
      sentence.replace(LINE, (line) => (hasWords(line) ? (said.next().value ?? line) : line)),
    ),
  );
  return { from: section.from, blocks, left: [...left].sort((a, b) => a - b), why: refusal?.why };
}

async function translatePiece(
  env: Bindings,
  { book, n }: SectionText,
  lang: Language,
  lines: Line[],
  piece: Line[],
): Promise<string[]> {
  const texts = piece.map(({ text }) => text);
  const start = piece[0] ? lines.indexOf(piece[0]) : 0;
  const before = lines
    .slice(Math.max(0, start - 2), start)
    .map(({ text }) => text)
    .join(' ');
  const question = howToSayIt(texts, lang, {
    title: book.title.en,
    before,
    names: cueOf(book.id, n)?.names,
  });
  const name = `page-${lang}-${await hashed(texts.join('\n'))}` as const;
  return askInTurn(
    { env, book: book.id, pot: 'translation' },
    name,
    question,
    () => readForAll(env.MEDIA, book.id, name),
    (answer) => {
      const said = texts.map((text, i) => (answer[lineIn(lang, i)] ?? text).replace(/\s+/g, ' ').trim());
      return saveForAll(env.MEDIA, book.id, name, said);
    },
    PRICE.translate,
  );
}

/** Runs through a list, with a few of them at the same time. The results are in the order of the list. */
async function eachOf<T, R>(list: T[], run: (one: T) => Promise<R>): Promise<R[]> {
  const results: R[] = [];
  const queue = list.entries();
  const takeTurns = async () => {
    for (const [i, one] of queue) results[i] = await run(one);
  };
  await Promise.all(Array.from({ length: AT_ONCE }, takeTurns));
  return results;
}
