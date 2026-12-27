import type { PaperLine } from '../../shared/api.ts';
import type { Block } from '../../shared/book.ts';
import { countWords, sentenceStarts } from '../../shared/sentences.ts';
import type { OpenedBook } from './epub.ts';
import { refuse } from './refuse.ts';

/** Makes a book out of what was read on photos of paper pages, one list of lines for each photo. */

/** Where a paragraph can end. Without one of these it goes on, on the next page. */
const ENDS = /[.!?।॥…:;]["'”’»)\]]*$/u;
/** A word that was cut at the end of the page. */
const CUT = /(\p{Ll})[-\u00ad]$/u;
/** Here the hyphen can belong to the word, so it stays. */
const CUT_WITHOUT_SMALL_LETTERS = /\p{Lo}\p{M}*-$/u;
/** In letters. */
const LONGEST_TITLE = 120;

/** `named` is its title when no page has one. */
export function paperBook(pages: PaperLine[][], lang: string, named: string): OpenedBook {
  const lines: PaperLine[] = [];
  for (const all of pages) {
    // The name of the book or the chapter often stands on top of every page.
    const isOnTop = all[0]?.k === 'h2' && lines.some(({ k, t }) => k === 'h2' && t === all[0]?.t);
    const page = isOnTop ? all.slice(1) : all;
    const [first, ...rest] = page;
    const last = lines.at(-1);
    if (first && last && last.k !== 'h2' && last.k === first.k && !ENDS.test(last.t)) {
      const isCut = CUT.test(last.t) && /^\p{Ll}/u.test(first.t);
      lines[lines.length - 1] = {
        k: last.k,
        t: isCut
          ? last.t.slice(0, -1) + first.t
          : `${last.t}${CUT_WITHOUT_SMALL_LETTERS.test(last.t) ? '' : ' '}${first.t}`,
      };
      lines.push(...rest);
    } else lines.push(...page);
  }
  const words = lines.reduce((sum, { t }) => sum + countWords(t), 0);
  if (!words) refuse('no-words');
  const [first] = lines;
  const title = first?.k === 'h2' ? first.t.slice(0, LONGEST_TITLE).trim() : named;
  return { title, author: '', lang, chapters: [{ title: '', words, blocks: lines.map(blockOf(lang)) }] };
}

const blockOf =
  (lang: string) =>
  ({ k, t }: PaperLine): Block => {
    const starts = k === 'h2' ? [] : sentenceStarts(t, lang);
    return { k, t, ...(starts.length > 1 && { s: starts }) };
  };
