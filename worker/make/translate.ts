import type { TranslatedSection } from '../../shared/api.ts';
import type { Language } from '../../shared/languages.ts';
import { readBookFile, saveBookFile } from '../files.ts';
import { hashed } from '../hash.ts';
import { type BookWork, PRICE } from '../paid/index.ts';
import { type BookLine, howToFinish, howToSayIt, type InTurn, leftInEnglish } from '../prompts.ts';
import { orNull, Refused } from '../refused.ts';
import { cueOf } from '../stories.ts';
import { askInTurn } from './ask.ts';
import { hasWords, LINE, linesBefore, linesOf, piecesOf } from './lines.ts';
import { withQuotes } from './quotes.ts';
import type { SectionText } from './section.ts';

/**
 * A section in another language. It goes to 105B in pieces, and each piece is paid for and saved by itself, for everyone.
 * What 105B mixed up is a smaller piece of its own the next time, so asking again repeats only what failed.
 */

/** Raised when the question changes, so that a page is translated again. */
const EDITION = 5;
/** A Worker can wait for six replies at a time. In the queue a seventh would use up its time, so one place stays free. */
const AT_ONCE = 5;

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
    if (lang !== 'en') await finish(work, piece, said, lang);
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
  const question = howToSayIt(piece, lang, {
    title: book.title.en,
    before: linesBefore(lines, piece),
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

/** Asks once more about the lines that still hold English words. A page is good without this, so it may fail. */
async function finish(
  work: BookWork,
  piece: BookLine[],
  said: Map<BookLine, string>,
  lang: Language,
): Promise<void> {
  const { MEDIA } = work.env;
  const rest = piece.filter((line) => leftInEnglish(line.text, said.get(line) ?? '').length > 0);
  if (rest.length === 0) return;
  const question = howToFinish(
    rest.map((line) => said.get(line) ?? ''),
    lang,
  );
  const name = `rest-${lang}-${await hashed(question.system + question.said)}` as const;
  const better = await askInTurn(
    work,
    name,
    question,
    () => readBookFile(MEDIA, work.book, name),
    (answer) => saveBookFile(MEDIA, work.book, name, answer),
    PRICE.translate,
  ).catch(orNull);
  for (const [i, line] of rest.entries()) if (better?.[i]) said.set(line, better[i]);
}

/** Runs through a list, with a few of them at the same time. */
async function eachOf<T>(list: T[], run: (one: T) => Promise<void>): Promise<void> {
  const queue = list.values();
  const takeTurns = async () => {
    for (const one of queue) await run(one);
  };
  await Promise.all(Array.from({ length: AT_ONCE }, takeTurns));
}
