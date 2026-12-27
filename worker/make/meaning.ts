import type { AskWord } from '../../shared/api.ts';
import { readBookFile, saveBookFile } from '../files.ts';
import { hashed } from '../hash.ts';
import { type BookWork, PRICE } from '../paid/index.ts';
import { meaningIn, whatItMeans } from '../prompts.ts';
import { Refused } from '../refused.ts';
import { askInTurn } from './ask.ts';
import { bare, trimmed } from './keywords.ts';
import { inOwnLetters } from './letters.ts';
import { withQuotes } from './quotes.ts';
import { type SectionText, sentenceAt } from './section.ts';

/** Raised when the question changes, so that a word is asked about again. */
const EDITION = 3;
/** A sentence that is longer than this is cut around the word. In letters. */
const MOST_LETTERS = 1000;

function around(text: string, word: string): string {
  if (text.length <= MOST_LETTERS) return text;
  const at = Math.max(0, text.toLowerCase().indexOf(word.toLowerCase()) - MOST_LETTERS / 2);
  return text.slice(at, at + MOST_LETTERS);
}

/** What one word means in its sentence, in a few words. Saved for everyone who taps the same word there. */
export async function meaningOf(
  work: BookWork,
  section: SectionText,
  { block, sentence, word, lang, page }: AskWord,
): Promise<string> {
  const text = sentenceAt(section, [block, sentence])?.trim() ?? '';
  const asked = bare(word);
  // Otherwise anyone could have anything explained, with our money.
  if (!asked || !` ${bare(text)} `.includes(` ${asked} `)) throw new Refused('bad');

  const { MEDIA } = work.env;
  const { id, title, author, lang: own } = section.book;
  const tapped = trimmed(word);
  const name = `word-${lang}-${EDITION}-${await hashed(`${text}\n${asked}`)}` as const;
  const meaning = await askInTurn(
    work,
    name,
    whatItMeans(
      {
        word: tapped,
        sentence: around(text, tapped),
        book: `${title.en}, by ${author.en}`,
        of: page ?? own ?? 'hi',
      },
      lang,
    ),
    () => readBookFile(MEDIA, id, name),
    (answer) => {
      const meaning = (answer[meaningIn(lang)] ?? '').replace(/\s+/g, ' ').trim();
      return saveBookFile(MEDIA, id, name, inOwnLetters(lang, meaning));
    },
    PRICE.explain,
  );
  return withQuotes(meaning);
}
